export class GetBookingByIdQuery {
  constructor(
    public readonly bookingId: string,
    public readonly userId: string,
    public readonly isAdmin: boolean = false,
  ) {}
}
