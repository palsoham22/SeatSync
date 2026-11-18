export class ConfirmBookingCommand {
  constructor(
    public readonly bookingId: string,
    public readonly paymentId: string,
  ) {}
}
