import {
  NotFoundException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { PaymentStatus, PaymentMethod } from '@seatsync/database';
import { PaymentsService } from './payments.service';

describe('Gateway PaymentsService Unit Tests', () => {
  let service: PaymentsService;
  let mockPrisma: any;

  const mockPayment = {
    id: 'pay-gw-1',
    bookingId: 'b-gw-1',
    amount: 500,
    status: PaymentStatus.SUCCESS,
    method: PaymentMethod.CARD,
    provider: 'SIMULATOR',
    providerTransactionId: 'sim_tx_123',
    errorMessage: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    mockPrisma = {
      booking: {
        findUnique: jest.fn(),
        update: jest.fn(),
      },
      payment: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
    };

    service = new PaymentsService(mockPrisma);

    // Default global fetch mock
    global.fetch = jest.fn();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('PaymentsService proxy flows', () => {
    it('should successfully initiate payment via Booking Service proxy', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 201,
        json: async () => mockPayment,
      });

      const res = await service.initiatePayment(
        'b-gw-1',
        'u-1',
        { method: PaymentMethod.CARD },
        'idem-key-1',
      );

      expect(res.id).toBe('pay-gw-1');
      expect(global.fetch).toHaveBeenCalledWith(
        expect.stringContaining('/bookings/b-gw-1/payments'),
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'x-user-id': 'u-1',
            'idempotency-key': 'idem-key-1',
          }),
        }),
      );
    });

    it('should throw ConflictException if Booking Service returns 409', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({ message: 'Booking is already paid' }),
      });

      await expect(
        service.initiatePayment('b-gw-1', 'u-1', { method: PaymentMethod.CARD }),
      ).rejects.toThrow(ConflictException);
    });

    it('should throw ForbiddenException if Booking Service returns 403', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 403,
        json: async () => ({ message: 'Forbidden' }),
      });

      await expect(
        service.initiatePayment('b-gw-1', 'u-1', { method: PaymentMethod.CARD }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should throw NotFoundException if Booking Service returns 404', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({ message: 'Booking not found' }),
      });

      await expect(
        service.initiatePayment('non-existent', 'u-1', { method: PaymentMethod.CARD }),
      ).rejects.toThrow(NotFoundException);
    });

    it('should retrieve payment by id via getPaymentById proxy', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => mockPayment,
      });

      const res = await service.getPaymentById('pay-gw-1', 'u-1', 'USER');

      expect(res.id).toBe('pay-gw-1');
      expect(res.status).toBe(PaymentStatus.SUCCESS);
    });

    it('should retrieve payment history via getBookingPayments proxy', async () => {
      (global.fetch as jest.Mock).mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => [mockPayment],
      });

      const res = await service.getBookingPayments('b-gw-1', 'u-1', 'USER');

      expect(res.length).toBe(1);
      expect(res[0].id).toBe('pay-gw-1');
    });
  });
});
