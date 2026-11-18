import {
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import {
  PaymentStatus,
  PaymentMethod,
  BookingStatus,
  Prisma,
} from '@seatsync/database';
import { PaymentSimulatorService } from './payment-simulator.service';
import { InitiatePaymentHandler } from '../bookings/handlers/initiate-payment.handler';
import { InitiatePaymentCommand } from '../bookings/commands/initiate-payment.command';

describe('Payment Processing & Simulation Tests', () => {
  let simulator: PaymentSimulatorService;

  beforeEach(() => {
    simulator = new PaymentSimulatorService();
    process.env.NODE_ENV = 'test';
  });

  describe('PaymentSimulatorService', () => {
    it('should simulate successful payment with unique providerTransactionId', async () => {
      const res = await simulator.processPayment(500, PaymentMethod.CARD, 'SUCCESS');
      expect(res.status).toBe(PaymentStatus.SUCCESS);
      expect(res.providerTransactionId).toMatch(/^sim_tx_/);
      expect(res.errorMessage).toBeNull();
      expect(res.isTimeout).toBe(false);
    });

    it('should simulate failed payment with decline reason', async () => {
      const res = await simulator.processPayment(500, PaymentMethod.UPI, 'FAILED');
      expect(res.status).toBe(PaymentStatus.FAILED);
      expect(res.providerTransactionId).toMatch(/^sim_tx_/);
      expect(res.errorMessage).toContain('insufficient funds');
      expect(res.isTimeout).toBe(false);
    });

    it('should simulate pending payment requiring authorization', async () => {
      const res = await simulator.processPayment(500, PaymentMethod.WALLET, 'PENDING');
      expect(res.status).toBe(PaymentStatus.PENDING);
      expect(res.providerTransactionId).toMatch(/^sim_tx_/);
      expect(res.errorMessage).toContain('pending banking authorization');
      expect(res.isTimeout).toBe(false);
    });

    it('should simulate payment gateway timeout without assuming failure', async () => {
      const res = await simulator.processPayment(500, PaymentMethod.CARD, 'TIMEOUT');
      expect(res.status).toBe(PaymentStatus.PENDING);
      expect(res.providerTransactionId).toBeNull();
      expect(res.errorMessage).toContain('timeout');
      expect(res.isTimeout).toBe(true);
    });
  });

  describe('InitiatePaymentHandler Payment Rules', () => {
    let handler: InitiatePaymentHandler;
    let mockPrisma: any;
    let mockInventoryGrpc: any;
    let mockIdempotency: any;

    const mockBooking = {
      id: 'b-101',
      userId: 'user-1',
      showId: 'sh-1',
      holdId: 'hold-1',
      status: BookingStatus.PENDING,
      totalAmount: new Prisma.Decimal(600),
      payments: [] as any[],
    };

    beforeEach(() => {
      mockPrisma = {
        booking: {
          findUnique: jest.fn(),
          update: jest.fn(),
        },
        payment: {
          create: jest.fn().mockImplementation((args) => ({
            id: 'pay-1',
            ...args.data,
            createdAt: new Date(),
            updatedAt: new Date(),
          })),
          update: jest.fn().mockImplementation((args) => ({
            id: args.where.id,
            bookingId: 'b-101',
            amount: 600,
            status: args.data.status || PaymentStatus.SUCCESS,
            method: PaymentMethod.CARD,
            provider: 'SIMULATOR',
            providerTransactionId: args.data.providerTransactionId || 'sim_tx_123',
            errorMessage: args.data.errorMessage || null,
            createdAt: new Date(),
            updatedAt: new Date(),
          })),
        },
        $transaction: jest.fn().mockImplementation((actions) => {
          if (typeof actions === 'function') {
            return actions(mockPrisma);
          }
          return Promise.all(actions);
        }),
      };

      mockInventoryGrpc = {
        confirmHold: jest.fn().mockResolvedValue({
          success: true,
          hold_id: 'hold-1',
          booking_id: 'b-101',
          status: 'CONFIRMED',
          confirmed_seat_count: 2,
          error_message: '',
        }),
        releaseHold: jest.fn().mockResolvedValue({
          success: true,
          hold_id: 'hold-1',
          status: 'RELEASED',
          released_seat_count: 2,
          error_message: '',
        }),
      };

      mockIdempotency = {
        runIdempotent: jest.fn().mockImplementation((key, uid, op, payload, action) =>
          action().then((data: any) => ({ data, isCached: false })),
        ),
      };

      handler = new InitiatePaymentHandler(
        mockPrisma,
        mockInventoryGrpc,
        mockIdempotency,
        simulator,
      );
    });

    it('should derive payment amount strictly from persisted booking totalAmount', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue({
        ...mockBooking,
        totalAmount: new Prisma.Decimal(750),
      });

      const res = await handler.execute(
        new InitiatePaymentCommand('b-101', 'user-1', {
          method: PaymentMethod.CARD,
          simulationScenario: 'SUCCESS',
        }),
      );

      expect(mockPrisma.payment.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            amount: new Prisma.Decimal(750),
            bookingId: 'b-101',
          }),
        }),
      );
      expect(res.amount).toBe(750);
      expect(res.status).toBe(PaymentStatus.SUCCESS);
    });

    it('should reject payment if booking does not exist', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(null);

      await expect(
        handler.execute(
          new InitiatePaymentCommand('non-existent', 'user-1', {
            method: PaymentMethod.CARD,
          }),
        ),
      ).rejects.toThrow(NotFoundException);
    });

    it('should reject payment for another user booking (Forbidden)', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue(mockBooking);

      await expect(
        handler.execute(
          new InitiatePaymentCommand('b-101', 'another-user', {
            method: PaymentMethod.CARD,
          }),
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should prevent multiple successful payments for one booking', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue({
        ...mockBooking,
        payments: [
          {
            id: 'pay-prev',
            bookingId: 'b-101',
            status: PaymentStatus.SUCCESS,
            amount: new Prisma.Decimal(600),
          },
        ],
      });

      await expect(
        handler.execute(
          new InitiatePaymentCommand('b-101', 'user-1', {
            method: PaymentMethod.CARD,
          }),
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should reject payment for already CONFIRMED booking', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue({
        ...mockBooking,
        status: BookingStatus.CONFIRMED,
      });

      await expect(
        handler.execute(
          new InitiatePaymentCommand('b-101', 'user-1', {
            method: PaymentMethod.CARD,
          }),
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('should reject payment for CANCELLED booking', async () => {
      mockPrisma.booking.findUnique.mockResolvedValue({
        ...mockBooking,
        status: BookingStatus.CANCELLED,
      });

      await expect(
        handler.execute(
          new InitiatePaymentCommand('b-101', 'user-1', {
            method: PaymentMethod.CARD,
          }),
        ),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
