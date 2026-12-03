import { pool, withTransaction } from '../../config/db';
import type { AuthUser } from '../../types';
import { AppError } from '../../utils/AppError';
import * as eventRepository from './event.repository';
import type { CreateEventInput, UpdateEventInput } from './event.schema';

export function createEvent(input: CreateEventInput, organizerId: number) {
  return eventRepository.create(pool, input, organizerId);
}

export function listEvents(search?: string) {
  return eventRepository.findAll(pool, search?.trim() || undefined);
}

export async function getEvent(id: number) {
  const row = await eventRepository.findByIdWithOrganizer(pool, id);
  if (!row) {
    throw new AppError(404, 'Event not found');
  }

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    date: row.date,
    location: row.location,
    total_seats: row.total_seats,
    available_seats: row.available_seats,
    price: row.price,
    organizer_id: row.organizer_id,
    organizer: {
      id: row.organizer_id,
      name: row.organizer_name,
      email: row.organizer_email,
    },
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export function updateEvent(id: number, user: AuthUser, input: UpdateEventInput) {
  return withTransaction(async (client) => {
    
    const event = await eventRepository.findById(client, id, true);
    if (!event) {
      throw new AppError(404, 'Event not found');
    }
    if (event.organizer_id !== user.id) {
      throw new AppError(403, 'You can only update your own events');
    }

    const changes: Parameters<typeof eventRepository.update>[2] = { ...input };

    if (input.total_seats !== undefined) {
      const sold = await eventRepository.countSoldTickets(client, id);
      const availableSeats = input.total_seats - sold;
      if (availableSeats < 0) {
        throw new AppError(400, `total_seats cannot be lower than the ${sold} tickets already sold`, [
          { field: 'total_seats', message: `Must be at least ${sold} (tickets already sold)` },
        ]);
      }
      changes.available_seats = availableSeats;
    }

    return eventRepository.update(client, id, changes);
  });
}

export function deleteEvent(id: number, user: AuthUser) {
  return withTransaction(async (client) => {
    const event = await eventRepository.findById(client, id, true);
    if (!event) {
      throw new AppError(404, 'Event not found');
    }
    if (event.organizer_id !== user.id) {
      throw new AppError(403, 'You can only delete your own events');
    }

    const confirmed = await eventRepository.countConfirmedBookings(client, id);
    if (confirmed > 0) {
      throw new AppError(400, 'Cannot delete an event that has confirmed bookings');
    }

    await eventRepository.deleteById(client, id);
  });
}
