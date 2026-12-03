import type { Queryable } from '../../config/db';
import type { CreateEventInput } from './event.schema';

export interface EventRow {
  id: number;
  title: string;
  description: string;
  category: string;
  date: Date;
  location: string;
  total_seats: number;
  available_seats: number;
  price: string;
  organizer_id: number;
  created_at: Date;
  updated_at: Date;
}

export interface EventWithOrganizerRow extends EventRow {
  organizer_name: string;
  organizer_email: string;
}

const EVENT_COLUMNS =
  'id, title, description, category, date, location, total_seats, available_seats, price, organizer_id, created_at, updated_at';

const UPDATABLE_COLUMNS = [
  'title',
  'description',
  'category',
  'date',
  'location',
  'total_seats',
  'available_seats',
  'price',
] as const;

export async function create(
  db: Queryable,
  input: CreateEventInput,
  organizerId: number,
): Promise<EventRow> {
  const { rows } = await db.query<EventRow>(
    `INSERT INTO events
       (title, description, category, date, location, total_seats, available_seats, price, organizer_id)
     VALUES ($1, $2, $3, $4, $5, $6::int, $6::int, $7, $8)
     RETURNING ${EVENT_COLUMNS}`,
    [
      input.title,
      input.description,
      input.category,
      input.date,
      input.location,
      input.total_seats,
      input.price,
      organizerId,
    ],
  );
  return rows[0]!;
}

export async function findAll(db: Queryable, search?: string): Promise<EventRow[]> {
  if (search) {

    const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    const { rows } = await db.query<EventRow>(
      `SELECT ${EVENT_COLUMNS} FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC, id DESC`,
      [pattern],
    );
    return rows;
  }

  const { rows } = await db.query<EventRow>(
    `SELECT ${EVENT_COLUMNS} FROM events ORDER BY created_at DESC, id DESC`,
  );
  return rows;
}

export async function findById(
  db: Queryable,
  id: number,
  lockForUpdate = false,
): Promise<EventRow | undefined> {
  const { rows } = await db.query<EventRow>(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1${lockForUpdate ? ' FOR UPDATE' : ''}`,
    [id],
  );
  return rows[0];
}

export async function findByIdWithOrganizer(
  db: Queryable,
  id: number,
): Promise<EventWithOrganizerRow | undefined> {
  const { rows } = await db.query<EventWithOrganizerRow>(
    `SELECT e.id, e.title, e.description, e.category, e.date, e.location,
            e.total_seats, e.available_seats, e.price, e.organizer_id,
            e.created_at, e.updated_at,
            u.name AS organizer_name, u.email AS organizer_email
     FROM events e
     JOIN users u ON u.id = e.organizer_id
     WHERE e.id = $1`,
    [id],
  );
  return rows[0];
}

export async function update(
  db: Queryable,
  id: number,
  changes: Partial<Record<(typeof UPDATABLE_COLUMNS)[number], unknown>>,
): Promise<EventRow> {
  const sets: string[] = [];
  const values: unknown[] = [];

  for (const column of UPDATABLE_COLUMNS) {
    const value = changes[column];
    if (value !== undefined) {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    }
  }

  values.push(id);
  const { rows } = await db.query<EventRow>(
    `UPDATE events SET ${sets.join(', ')}, updated_at = NOW()
     WHERE id = $${values.length}
     RETURNING ${EVENT_COLUMNS}`,
    values,
  );
  return rows[0]!;
}

export async function deleteById(db: Queryable, id: number): Promise<void> {
  await db.query('DELETE FROM events WHERE id = $1', [id]);
}


export async function countSoldTickets(db: Queryable, eventId: number): Promise<number> {
  const { rows } = await db.query<{ sold: number }>(
    `SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
     FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
    [eventId],
  );
  return rows[0]!.sold;
}

export async function countConfirmedBookings(db: Queryable, eventId: number): Promise<number> {
  const { rows } = await db.query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
    [eventId],
  );
  return rows[0]!.total;
}

export async function adjustAvailableSeats(
  db: Queryable,
  eventId: number,
  delta: number,
): Promise<void> {
  await db.query(
    `UPDATE events SET available_seats = available_seats + $2::int, updated_at = NOW() WHERE id = $1`,
    [eventId, delta],
  );
}
