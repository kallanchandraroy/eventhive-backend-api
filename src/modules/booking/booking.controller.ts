import type { Request, Response } from 'express';
import { AppError } from '../../utils/AppError';
import { sendSuccess } from '../../utils/response';
import type { CreateBookingInput } from './booking.schema';
import * as bookingService from './booking.service';

function requireUser(req: Request) {
  if (!req.user) {
    throw new AppError(401, 'Authentication required');
  }
  return req.user;
}

export async function createBooking(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.bookTickets(requireUser(req), req.body as CreateBookingInput);
  sendSuccess(res, 201, 'Tickets booked successfully', booking);
}

export async function listBookings(req: Request, res: Response): Promise<void> {
  const bookings = await bookingService.listUserBookings(requireUser(req));
  sendSuccess(res, 200, 'Bookings retrieved successfully', bookings);
}

export async function cancelBooking(req: Request, res: Response): Promise<void> {
  const booking = await bookingService.cancelBooking(Number(req.params.id), requireUser(req));
  sendSuccess(res, 200, 'Booking cancelled successfully', booking);
}
