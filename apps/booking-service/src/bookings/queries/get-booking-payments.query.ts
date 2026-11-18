export class GetBookingPaymentsQuery {
  constructor(
    public readonly bookingId: string,
    public readonly userId: string,
    public readonly isAdmin: boolean = false,
  ) {}
}
