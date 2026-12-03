import { pool, withTransaction } from '../../config/db';
import type { AuthUser } from '../../types';
import { AppError } from '../../utils/AppError';
import * as eventRepository from '../event/event.repository';
import * as bookingRepository from './booking.repository';
import type { CreateBookingInput } from './booking.schema';

export function bookTickets(user: AuthUser, input: CreateBookingInput) {
  return withTransaction(async (client) => {
    
    const event = await eventRepository.findById(client, input.event_id, true);
    if (!event) {
      throw new AppError(404, 'Event not found');
    }
    if (event.organizer_id === user.id) {
      throw new AppError(403, 'Organizers cannot book tickets for their own events');
    }
    if (event.date.getTime() <= Date.now()) {
      throw new AppError(400, 'This event has already passed');
    }
    if (event.available_seats < input.tickets_booked) {
      throw new AppError(400, 'Insufficient available seats for this event');
    }

    const booking = await bookingRepository.create(client, {
      eventId: event.id,
      attendeeId: user.id,
      ticketsBooked: input.tickets_booked,
      unitPrice: event.price,
    });
    await eventRepository.adjustAvailableSeats(client, event.id, -input.tickets_booked);

    return booking;
  });
}

export async function listUserBookings(user: AuthUser) {
  const rows = await bookingRepository.findByAttendee(pool, user.id);
  return rows.map((row) => ({
    id: row.id,
    event: {
      id: row.event_id,
      title: row.event_title,
      date: row.event_date,
      location: row.event_location,
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at,
  }));
}

export function cancelBooking(id: number, user: AuthUser) {
  return withTransaction(async (client) => {
    
    const preview = await bookingRepository.findById(client, id);
    if (!preview) {
      throw new AppError(404, 'Booking not found');
    }
    if (preview.attendee_id !== user.id) {
      throw new AppError(403, 'You can only cancel your own bookings');
    }

    
    const event = await eventRepository.findById(client, preview.event_id, true);
    const booking = await bookingRepository.findById(client, id, true);
    if (!event || !booking) {
      throw new AppError(404, 'Booking not found');
    }

    if (booking.status === 'cancelled') {
      throw new AppError(409, 'Booking is already cancelled');
    }
    if (event.date.getTime() <= Date.now()) {
      throw new AppError(400, 'Cannot cancel a booking for an event that has already started');
    }

    const cancelled = await bookingRepository.markCancelled(client, id);
    await eventRepository.adjustAvailableSeats(client, event.id, booking.tickets_booked);

    return cancelled;
  });
}
