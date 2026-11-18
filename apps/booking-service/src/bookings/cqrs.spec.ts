import {
  ForbiddenException,
} from '@nestjs/common';
import {
  BookingStatus,
  PaymentStatus,
  PaymentMethod,
  SeatType,
  Prisma,
} from '@seatsync/database';
import { CancelBookingHandler } from './handlers/cancel-booking.handler';
import { ConfirmBookingHandler } from './handlers/confirm-booking.handler';
import { GetBookingByIdHandler } from './handlers/get-booking-by-id.handler';
import { GetPaymentByIdHandler } from './handlers/get-payment-by-id.handler';
import { GetBookingPaymentsHandler } from './handlers/get-booking-payments.handler';
import { CancelBookingCommand } from './commands/cancel-booking.command';
import { ConfirmBookingCommand } from './commands/confirm-booking.command';
import { GetBookingByIdQuery } from './queries/get-booking-by-id.query';
import { GetPaymentByIdQuery } from './queries/get-payment-by-id.query';
import { GetBookingPaymentsQuery } from './queries/get-booking-payments.query';

describe('CQRS Command & Query Responsibility Segregation Tests', () => {
  let mockPrisma: any;
  let mockInventoryGrpc: any;

  beforeEach(() => {
    mockPrisma = {
      booking: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      payment: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      $transaction: jest.fn().mockImplementation((actions) => {
        if (typeof actions === 'function') {
          return actions(mockPrisma);
        }
        return Promise.all(actions);
      }),
    };

    mockInventoryGrpc = {
      releaseHold: jest.fn().mockResolvedValue({ success: true }),
      confirmHold: jest.fn().mockResolvedValue({ success: true }),
    };
  });

  describe('Commands (State Mutations)', () => {
    it('CancelBookingCommand: modifies state to CANCELLED and invokes inventory release', async () => {
      const handler = new CancelBookingHandler(mockPrisma, mockInventoryGrpc);

      mockPrisma.booking.findUnique.mockResolvedValue({
        id: 'b-1',
        userId: 'u-1',
        holdId: 'h-1',
        status: BookingStatus.PENDING,
      });

      mockPrisma.booking.update.mockResolvedValue({
        id: 'b-1',
        status: BookingStatus.CANCELLED,
      });

      const res = await handler.execute(
        new CancelBookingCommand('b-1', 'u-1', false),
      );

      expect(mockPrisma.booking.update).toHaveBeenCalledWith({
        where: { id: 'b-1' },
        data: { status: BookingStatus.CANCELLED },
      });
      expect(mockInventoryGrpc.releaseHold).toHaveBeenCalledWith(
        'h-1',
        'u-1',
        'BOOKING_CANCELLED',
      );
      expect(res.message).toContain('successfully cancelled');
    });

    it('CancelBookingCommand: rejects cancellation for non-owner customer', async () => {
      const handler = new CancelBookingHandler(mockPrisma, mockInventoryGrpc);

      mockPrisma.booking.findUnique.mockResolvedValue({
        id: 'b-1',
        userId: 'u-owner',
        status: BookingStatus.PENDING,
      });

      await expect(
        handler.execute(new CancelBookingCommand('b-1', 'u-intruder', false)),
      ).rejects.toThrow(ForbiddenException);
    });

    it('CancelBookingCommand: allows cancellation by ADMIN even if not owner', async () => {
      const handler = new CancelBookingHandler(mockPrisma, mockInventoryGrpc);

      mockPrisma.booking.findUnique.mockResolvedValue({
        id: 'b-1',
        userId: 'u-owner',
        holdId: 'h-1',
        status: BookingStatus.PENDING,
      });

      await handler.execute(new CancelBookingCommand('b-1', 'admin-user', true));

      expect(mockPrisma.booking.update).toHaveBeenCalledWith({
        where: { id: 'b-1' },
        data: { status: BookingStatus.CANCELLED },
      });
    });

    it('ConfirmBookingCommand: transitions booking and payment to CONFIRMED / SUCCESS', async () => {
      const handler = new ConfirmBookingHandler(mockPrisma);

      mockPrisma.booking.findUnique.mockResolvedValue({
        id: 'b-1',
        status: BookingStatus.PENDING,
      });

      const res = await handler.execute(
        new ConfirmBookingCommand('b-1', 'pay-1'),
      );

      expect(res.success).toBe(true);
      expect(mockPrisma.$transaction).toHaveBeenCalled();
    });
  });

  describe('Queries (Read-Only State Verification)', () => {
    it('GetBookingByIdQuery: queries booking details without mutating database state', async () => {
      const handler = new GetBookingByIdHandler(mockPrisma);

      mockPrisma.booking.findUnique.mockResolvedValue({
        id: 'b-1',
        userId: 'u-1',
        showId: 'sh-1',
        status: BookingStatus.CONFIRMED,
        totalAmount: new Prisma.Decimal(500),
        createdAt: new Date(),
        updatedAt: new Date(),
        show: {
          startTime: new Date(),
          endTime: new Date(),
          movie: { id: 'm-1', title: 'Inception', duration: 148 },
          screen: {
            id: 'sc-1',
            name: 'Screen 1',
            theatre: { id: 'th-1', name: 'IMAX', city: 'Mumbai' },
          },
        },
        items: [
          {
            showSeat: {
              id: 'ss-1',
              seatId: 's-1',
              seat: {
                row: 'B',
                seatNumber: '5',
                seatType: SeatType.PREMIUM,
              },
            },
            priceSnapshot: new Prisma.Decimal(500),
          },
        ],
      });

      const res = await handler.execute(
        new GetBookingByIdQuery('b-1', 'u-1', false),
      );

      expect(res.id).toBe('b-1');
      expect(res.totalAmount).toBe(500);
      expect(res.items.length).toBe(1);
      // Verify no write methods were ever invoked
      expect(mockPrisma.booking.create).not.toHaveBeenCalled();
      expect(mockPrisma.booking.update).not.toHaveBeenCalled();
    });

    it('GetPaymentByIdQuery: enforces ownership and returns payment without mutating DB', async () => {
      const handler = new GetPaymentByIdHandler(mockPrisma);

      mockPrisma.payment.findUnique.mockResolvedValue({
        id: 'pay-1',
        bookingId: 'b-1',
        amount: new Prisma.Decimal(500),
        status: PaymentStatus.SUCCESS,
        method: PaymentMethod.UPI,
        provider: 'SIMULATOR',
        providerTransactionId: 'sim_tx_123',
        errorMessage: null,
        createdAt: new Date(),
        updatedAt: new Date(),
        booking: { userId: 'u-1' },
      });

      const res = await handler.execute(
        new GetPaymentByIdQuery('pay-1', 'u-1', false),
      );

      expect(res.id).toBe('pay-1');
      expect(res.status).toBe(PaymentStatus.SUCCESS);
      expect(res.method).toBe(PaymentMethod.UPI);
      expect(mockPrisma.payment.update).not.toHaveBeenCalled();
    });

    it('GetPaymentByIdQuery: throws ForbiddenException if non-owner accesses payment', async () => {
      const handler = new GetPaymentByIdHandler(mockPrisma);

      mockPrisma.payment.findUnique.mockResolvedValue({
        id: 'pay-1',
        booking: { userId: 'u-owner' },
      });

      await expect(
        handler.execute(new GetPaymentByIdQuery('pay-1', 'u-intruder', false)),
      ).rejects.toThrow(ForbiddenException);
    });

    it('GetBookingPaymentsQuery: returns payment history for booking', async () => {
      const handler = new GetBookingPaymentsHandler(mockPrisma);

      mockPrisma.booking.findUnique.mockResolvedValue({
        id: 'b-1',
        userId: 'u-1',
        payments: [
          {
            id: 'p-1',
            bookingId: 'b-1',
            amount: new Prisma.Decimal(500),
            status: PaymentStatus.FAILED,
            method: PaymentMethod.CARD,
            provider: 'SIMULATOR',
            providerTransactionId: 'sim_tx_1',
            errorMessage: 'Card declined',
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          {
            id: 'p-2',
            bookingId: 'b-1',
            amount: new Prisma.Decimal(500),
            status: PaymentStatus.SUCCESS,
            method: PaymentMethod.UPI,
            provider: 'SIMULATOR',
            providerTransactionId: 'sim_tx_2',
            errorMessage: null,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        ],
      });

      const res = await handler.execute(
        new GetBookingPaymentsQuery('b-1', 'u-1', false),
      );

      expect(res.length).toBe(2);
      expect(res[0].status).toBe(PaymentStatus.FAILED);
      expect(res[1].status).toBe(PaymentStatus.SUCCESS);
    });
  });
});
