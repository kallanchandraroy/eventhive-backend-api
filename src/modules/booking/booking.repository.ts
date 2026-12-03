import type { Queryable } from '../../config/db';

export type BookingStatus = 'confirmed' | 'cancelled';

export interface BookingRow {
  id: number;
  event_id: number;
  attendee_id: number;
  tickets_booked: number;
  total_price: string;
  status: BookingStatus;
  created_at: Date;
  updated_at: Date;
}

export interface BookingWithEventRow {
  id: number;
  tickets_booked: number;
  total_price: string;
  status: BookingStatus;
  created_at: Date;
  event_id: number;
  event_title: string;
  event_date: Date;
  event_location: string;
}

const BOOKING_COLUMNS =
  'id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at';

export async function create(
  db: Queryable,
  data: { eventId: number; attendeeId: number; ticketsBooked: number; unitPrice: string },
): Promise<BookingRow> {
  const { rows } = await db.query<BookingRow>(
    `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
     VALUES ($1, $2, $3::int, ROUND($4::numeric * $3::int, 2), 'confirmed')
     RETURNING ${BOOKING_COLUMNS}`,
    [data.eventId, data.attendeeId, data.ticketsBooked, data.unitPrice],
  );
  return rows[0]!;
}

export async function findById(
  db: Queryable,
  id: number,
  lockForUpdate = false,
): Promise<BookingRow | undefined> {
  const { rows } = await db.query<BookingRow>(
    `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = $1${lockForUpdate ? ' FOR UPDATE' : ''}`,
    [id],
  );
  return rows[0];
}

export async function findByAttendee(
  db: Queryable,
  attendeeId: number,
): Promise<BookingWithEventRow[]> {
  const { rows } = await db.query<BookingWithEventRow>(
    `SELECT b.id, b.tickets_booked, b.total_price, b.status, b.created_at,
            e.id AS event_id, e.title AS event_title, e.date AS event_date,
            e.location AS event_location
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.attendee_id = $1
     ORDER BY b.created_at DESC, b.id DESC`,
    [attendeeId],
  );
  return rows;
}

export async function markCancelled(db: Queryable, id: number): Promise<BookingRow> {
  const { rows } = await db.query<BookingRow>(
    `UPDATE bookings SET status = 'cancelled', updated_at = NOW()
     WHERE id = $1
     RETURNING ${BOOKING_COLUMNS}`,
    [id],
  );
  return rows[0]!;
}
