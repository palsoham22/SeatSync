import {
  Injectable,
  Inject,
  OnModuleInit,
  Logger,
  BadGatewayException,
  RequestTimeoutException,
} from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { firstValueFrom, timeout, catchError } from 'rxjs';
import {
  INVENTORY_SERVICE_NAME,
  InventoryGrpcServiceClient,
  ValidateHoldRequestProto,
  ValidateHoldResponseProto,
  ConfirmHoldRequestProto,
  ConfirmHoldResponseProto,
  ReleaseHoldRequestProto,
  ReleaseHoldResponseProto,
  GetHoldStatusRequestProto,
  GetHoldStatusResponseProto,
} from '@seatsync/proto';

@Injectable()
export class InventoryGrpcService implements OnModuleInit {
  private readonly logger = new Logger(InventoryGrpcService.name);
  private inventoryService!: InventoryGrpcServiceClient;

  constructor(
    @Inject('INVENTORY_PACKAGE') private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.inventoryService = this.client.getService<InventoryGrpcServiceClient>(
      INVENTORY_SERVICE_NAME,
    );
  }

  /**
   * Validate hold via gRPC with a 5s deadline.
   */
  async validateHold(
    holdId: string,
    userId: string,
  ): Promise<ValidateHoldResponseProto> {
    try {
      const request: ValidateHoldRequestProto = {
        hold_id: holdId,
        user_id: userId,
      };

      return await firstValueFrom(
        this.inventoryService.validateHold(request).pipe(
          timeout(5000),
          catchError((err) => {
            this.logger.error(`gRPC ValidateHold failed: ${err.message}`);
            if (err.name === 'TimeoutError') {
              throw new RequestTimeoutException('Inventory Service timed out validating hold.');
            }
            throw new BadGatewayException(`Inventory Service is unavailable: ${err.message}`);
          }),
        ),
      );
    } catch (err: any) {
      if (err instanceof RequestTimeoutException || err instanceof BadGatewayException) {
        throw err;
      }
      this.logger.error(`Error in gRPC validateHold: ${err.message}`, err.stack);
      throw new BadGatewayException(`Failed to communicate with Inventory Service: ${err.message}`);
    }
  }

  /**
   * Confirm inventory hold via gRPC. Idempotent and deadline-protected (7s).
   */
  async confirmHold(
    holdId: string,
    userId: string,
    bookingId: string,
    idempotencyKey?: string,
  ): Promise<ConfirmHoldResponseProto> {
    try {
      const request: ConfirmHoldRequestProto = {
        hold_id: holdId,
        user_id: userId,
        booking_id: bookingId,
        idempotency_key: idempotencyKey,
      };

      return await firstValueFrom(
        this.inventoryService.confirmHold(request).pipe(
          timeout(7000),
          catchError((err) => {
            this.logger.error(`gRPC ConfirmHold failed: ${err.message}`);
            if (err.name === 'TimeoutError') {
              throw new RequestTimeoutException('Inventory Service timed out confirming hold.');
            }
            throw new BadGatewayException(`Inventory Service is unavailable: ${err.message}`);
          }),
        ),
      );
    } catch (err: any) {
      if (err instanceof RequestTimeoutException || err instanceof BadGatewayException) {
        throw err;
      }
      this.logger.error(`Error in gRPC confirmHold: ${err.message}`, err.stack);
      throw new BadGatewayException(`Failed to communicate with Inventory Service: ${err.message}`);
    }
  }

  /**
   * Release hold inventory via gRPC. Deadline-protected (5s).
   */
  async releaseHold(
    holdId: string,
    userId: string,
    reason?: string,
  ): Promise<ReleaseHoldResponseProto> {
    try {
      const request: ReleaseHoldRequestProto = {
        hold_id: holdId,
        user_id: userId,
        reason,
      };

      return await firstValueFrom(
        this.inventoryService.releaseHold(request).pipe(
          timeout(5000),
          catchError((err) => {
            this.logger.error(`gRPC ReleaseHold failed: ${err.message}`);
            if (err.name === 'TimeoutError') {
              throw new RequestTimeoutException('Inventory Service timed out releasing hold.');
            }
            throw new BadGatewayException('Inventory Service is unavailable.');
          }),
        ),
      );
    } catch (err: any) {
      if (err instanceof RequestTimeoutException || err instanceof BadGatewayException) {
        throw err;
      }
      this.logger.error(`Error in gRPC releaseHold: ${err.message}`, err.stack);
      throw new BadGatewayException('Failed to communicate with Inventory Service.');
    }
  }

  /**
   * Retrieve hold status via gRPC.
   */
  async getHoldStatus(holdId: string): Promise<GetHoldStatusResponseProto> {
    try {
      const request: GetHoldStatusRequestProto = { hold_id: holdId };

      return await firstValueFrom(
        this.inventoryService.getHoldStatus(request).pipe(
          timeout(5000),
          catchError((err) => {
            this.logger.error(`gRPC GetHoldStatus failed: ${err.message}`);
            if (err.name === 'TimeoutError') {
              throw new RequestTimeoutException('Inventory Service timed out getting hold status.');
            }
            throw new BadGatewayException('Inventory Service is unavailable.');
          }),
        ),
      );
    } catch (err: any) {
      if (err instanceof RequestTimeoutException || err instanceof BadGatewayException) {
        throw err;
      }
      this.logger.error(`Error in gRPC getHoldStatus: ${err.message}`, err.stack);
      throw new BadGatewayException('Failed to communicate with Inventory Service.');
    }
  }
}
