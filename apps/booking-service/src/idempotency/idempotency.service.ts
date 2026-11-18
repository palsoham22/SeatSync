import {
  Injectable,
  ConflictException,
  Logger,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService, IdempotencyStatus } from '@seatsync/database';

export interface IdempotentExecutionResult<T> {
  data: T;
  isCached: boolean;
}

@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Compute a deterministic SHA-256 hash of operation name + payload.
   */
  computeRequestHash(operation: string, payload: any): string {
    const serialized = JSON.stringify(payload || {}, Object.keys(payload || {}).sort());
    return crypto
      .createHash('sha256')
      .update(`${operation}:${serialized}`)
      .digest('hex');
  }

  /**
   * Run an operation idempotently backed by the MySQL `idempotency_keys` table.
   * If key is omitted, simply runs action directly.
   */
  async runIdempotent<T>(
    key: string | undefined,
    userId: string,
    operation: string,
    payload: any,
    action: () => Promise<T>,
  ): Promise<IdempotentExecutionResult<T>> {
    if (!key) {
      const data = await action();
      return { data, isCached: false };
    }

    const requestHash = this.computeRequestHash(operation, payload);

    // 1. Check existing key or claim it in PROCESSING status
    const existing = await this.prisma.idempotencyKey.findUnique({
      where: {
        userId_key: {
          userId,
          key,
        },
      },
    });

    if (existing) {
      if (existing.status === IdempotencyStatus.COMPLETED) {
        if (existing.requestHash !== requestHash) {
          throw new ConflictException(
            'Idempotency key has already been used with a different request payload.',
          );
        }
        this.logger.log(
          `[Idempotency] Returning cached response for key "${key}" (user: "${userId}", op: "${operation}")`,
        );
        return { data: existing.response as T, isCached: true };
      }

      if (existing.status === IdempotencyStatus.PROCESSING || existing.status === IdempotencyStatus.STARTED) {
        throw new ConflictException(
          'A request with this idempotency key is currently processing. Please retry shortly.',
        );
      }

      // If FAILED, allow re-execution by transitioning back to PROCESSING
      await this.prisma.idempotencyKey.update({
        where: { id: existing.id },
        data: {
          requestHash,
          status: IdempotencyStatus.PROCESSING,
        },
      });
    } else {
      // Create new idempotency key with PROCESSING status
      try {
        await this.prisma.idempotencyKey.create({
          data: {
            userId,
            key,
            requestHash,
            status: IdempotencyStatus.PROCESSING,
          },
        });
      } catch (err: any) {
        // Unique constraint violation race condition
        if (err.code === 'P2002') {
          throw new ConflictException(
            'A concurrent request with this idempotency key was just created. Please retry.',
          );
        }
        throw err;
      }
    }

    // 2. Execute the action
    try {
      const result = await action();

      // 3. Persist success result and mark COMPLETED
      await this.prisma.idempotencyKey.update({
        where: {
          userId_key: {
            userId,
            key,
          },
        },
        data: {
          status: IdempotencyStatus.COMPLETED,
          response: result as any,
        },
      });

      return { data: result, isCached: false };
    } catch (err) {
      // 4. Mark FAILED so subsequent retries are allowed
      try {
        await this.prisma.idempotencyKey.update({
          where: {
            userId_key: {
              userId,
              key,
            },
          },
          data: {
            status: IdempotencyStatus.FAILED,
          },
        });
      } catch (updateErr: any) {
        this.logger.error(
          `Failed to update idempotency key to FAILED: ${updateErr.message}`,
        );
      }
      throw err;
    }
  }
}
