import {
  BookingStatus,
  PaymentStatus,
  PaymentMethod,
  Prisma,
} from '@seatsync/database';
import { InitiatePaymentHandler } from './handlers/initiate-payment.handler';
import { InitiatePaymentCommand } from './commands/initiate-payment.command';
import { ReconciliationService } from './reconciliation.service';

describe('Saga Payment Orchestration & Background Reconciliation Tests', () => {
  let mockPrisma: any;
  let mockInventoryGrpc: any;
  let mockIdempotency: any;
  let mockPaymentSimulator: any;
  let handler: InitiatePaymentHandler;
  let reconciliationService: ReconciliationService;

  const mockBooking = {
    id: 'b-saga-1',
    userId: 'u-saga-1',
    showId: 'sh-1',
    holdId: 'hold-saga-1',
    status: BookingStatus.PENDING,
    totalAmount: new Prisma.Decimal(450),
    payments: [] as any[],
  };

  beforeEach(() => {
    mockPrisma = {
      booking: {
        findUnique: jest.fn().mockResolvedValue(mockBooking),
        update: jest.fn().mockResolvedValue(mockBooking),
      },
      payment: {
        findMany: jest.fn(),
        create: jest.fn().mockImplementation((args) => ({
          id: 'pay-saga-1',
          ...args.data,
          createdAt: new Date(),
          updatedAt: new Date(),
        })),
        update: jest.fn().mockImplementation((args) => ({
          id: args.where.id,
          bookingId: 'b-saga-1',
          amount: 450,
          status: args.data.status || PaymentStatus.PENDING,
          method: PaymentMethod.CARD,
          provider: 'SIMULATOR',
          providerTransactionId: args.data.providerTransactionId || 'sim_tx_saga',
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
      confirmHold: jest.fn(),
      releaseHold: jest.fn(),
      getHoldStatus: jest.fn(),
    };

    mockIdempotency = {
      runIdempotent: jest.fn().mockImplementation((key, uid, op, payload, action) =>
        action().then((data: any) => ({ data, isCached: false })),
      ),
    };

    mockPaymentSimulator = {
      processPayment: jest.fn(),
    };

    handler = new InitiatePaymentHandler(
      mockPrisma,
      mockInventoryGrpc,
      mockIdempotency,
      mockPaymentSimulator,
    );

    reconciliationService = new ReconciliationService(
      mockPrisma,
      mockInventoryGrpc,
    );
  });

  describe('Saga Payment Orchestration Workflows', () => {
    it('Saga Happy Path: Payment SUCCESS -> gRPC inventory confirmed -> booking CONFIRMED', async () => {
      mockPaymentSimulator.processPayment.mockResolvedValue({
        status: PaymentStatus.SUCCESS,
        providerTransactionId: 'sim_tx_success',
        errorMessage: null,
        isTimeout: false,
      });

      mockInventoryGrpc.confirmHold.mockResolvedValue({
        success: true,
        hold_id: 'hold-saga-1',
        booking_id: 'b-saga-1',
        status: 'CONFIRMED',
        confirmed_seat_count: 2,
        error_message: '',
      });

      const res = await handler.execute(
        new InitiatePaymentCommand('b-saga-1', 'u-saga-1', {
          method: PaymentMethod.CARD,
        }),
      );

      // Verify gRPC confirmation called with holdId, userId, bookingId
      expect(mockInventoryGrpc.confirmHold).toHaveBeenCalledWith(
        'hold-saga-1',
        'u-saga-1',
        'b-saga-1',
        undefined,
      );

      // Verify state transition to CONFIRMED / SUCCESS
      expect(mockPrisma.booking.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'b-saga-1' },
          data: { status: BookingStatus.CONFIRMED },
        }),
      );

      expect(res.status).toBe(PaymentStatus.SUCCESS);
      expect(res.providerTransactionId).toBe('sim_tx_success');
    });

    it('Saga Failure Path: Payment FAILED -> gRPC compensation release -> booking PAYMENT_FAILED', async () => {
      mockPaymentSimulator.processPayment.mockResolvedValue({
        status: PaymentStatus.FAILED,
        providerTransactionId: 'sim_tx_declined',
        errorMessage: 'Card expired',
        isTimeout: false,
      });

      mockInventoryGrpc.releaseHold.mockResolvedValue({
        success: true,
        hold_id: 'hold-saga-1',
        status: 'RELEASED',
        released_seat_count: 2,
      });

      const res = await handler.execute(
        new InitiatePaymentCommand('b-saga-1', 'u-saga-1', {
          method: PaymentMethod.CARD,
        }),
      );

      // Verify compensation triggered
      expect(mockInventoryGrpc.releaseHold).toHaveBeenCalledWith(
        'hold-saga-1',
        'u-saga-1',
        'PAYMENT_FAILED',
      );

      // Verify booking updated to PAYMENT_FAILED
      expect(mockPrisma.booking.update).toHaveBeenCalledWith({
        where: { id: 'b-saga-1' },
        data: { status: BookingStatus.PAYMENT_FAILED },
      });

      expect(res.status).toBe(PaymentStatus.FAILED);
      expect(res.errorMessage).toBe('Card expired');
    });

    it('Saga Timeout: gRPC timeout during confirm -> preserves recoverable PENDING state without assuming failure', async () => {
      mockPaymentSimulator.processPayment.mockResolvedValue({
        status: PaymentStatus.SUCCESS,
        providerTransactionId: 'sim_tx_succ',
        errorMessage: null,
        isTimeout: false,
      });

      mockInventoryGrpc.confirmHold.mockRejectedValue(
        new Error('Inventory Service timed out confirming hold.'),
      );

      const res = await handler.execute(
        new InitiatePaymentCommand('b-saga-1', 'u-saga-1', {
          method: PaymentMethod.CARD,
        }),
      );

      // Booking must NOT be prematurely marked failed or confirmed
      expect(mockPrisma.booking.update).not.toHaveBeenCalled();

      // Payment remains in PENDING with diagnostic note for reconciliation
      expect(res.status).toBe(PaymentStatus.PENDING);
      expect(res.errorMessage).toContain('inventory confirmation pending');
    });
  });

  describe('Background Reconciliation Service', () => {
    it('should reconcile pending payment to SUCCESS when inventory was confirmed', async () => {
      mockPrisma.payment.findMany.mockResolvedValue([
        {
          id: 'pay-stuck-1',
          bookingId: 'b-saga-1',
          status: PaymentStatus.PENDING,
          booking: {
            id: 'b-saga-1',
            holdId: 'hold-saga-1',
          },
        },
      ]);

      mockInventoryGrpc.getHoldStatus.mockResolvedValue({
        hold_id: 'hold-saga-1',
        status: 'BOOKED',
      });

      const result = await reconciliationService.reconcilePendingPayments();

      expect(result.reconciledCount).toBe(1);
      expect(mockPrisma.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'pay-stuck-1' },
          data: expect.objectContaining({ status: PaymentStatus.SUCCESS }),
        }),
      );
      expect(mockPrisma.booking.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'b-saga-1' },
          data: { status: BookingStatus.CONFIRMED },
        }),
      );
    });

    it('should reconcile pending payment to FAILED when inventory hold was released or expired', async () => {
      mockPrisma.payment.findMany.mockResolvedValue([
        {
          id: 'pay-stuck-2',
          bookingId: 'b-saga-2',
          status: PaymentStatus.PENDING,
          booking: {
            id: 'b-saga-2',
            holdId: 'hold-saga-2',
          },
        },
      ]);

      mockInventoryGrpc.getHoldStatus.mockResolvedValue({
        hold_id: 'hold-saga-2',
        status: 'EXPIRED',
      });

      const result = await reconciliationService.reconcilePendingPayments();

      expect(result.reconciledCount).toBe(1);
      expect(mockPrisma.payment.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'pay-stuck-2' },
          data: expect.objectContaining({ status: PaymentStatus.FAILED }),
        }),
      );
      expect(mockPrisma.booking.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 'b-saga-2' },
          data: { status: BookingStatus.PAYMENT_FAILED },
        }),
      );
    });
  });
});
