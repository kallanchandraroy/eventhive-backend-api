# EventHive API

REST API for an event and ticket booking platform built with Express, TypeScript, and PostgreSQL (`pg`). Organizers can create and manage events, and attendees can browse events, book tickets safely without overselling, and cancel bookings.

## Links

- **Live API:**  
- **Repository:** https://github.com/kallanchandraroy/eventhive-backend-api
- **Interview Video:** 

## Tech Stack

- TypeScript
- Express 5
- PostgreSQL with native `pg` (`pg.Pool` + parameterized SQL)
- Zod (request validation), `bcrypt` (password hashing), `jsonwebtoken` (JWT auth)
- `tsup` (bundling), deployed on Vercel with Supabase PostgreSQL

## Local Setup

```bash
git clone https://github.com/kallanchandraroy/eventhive-backend-api.git
cd eventhive-backend-api
npm install
cp .env.example .env
```

Update `.env` with your PostgreSQL connection string and JWT secret, then run:

```bash
npm run dev        # development (tsx watch on http://localhost:5000)
```

Other scripts:

```bash
npm run typecheck  # TypeScript check
npm run build      # bundle with tsup into dist/
npm start          # run compiled dist/server.js
```

Database tables (`users`, `events`, `bookings`) and indexes are created automatically on startup via `CREATE TABLE IF NOT EXISTS`.

## Environment Variables (`.env.example`)

```env
PORT=5000
DATABASE_URL=postgresql://postgres.sapiveulmyrbfpfuydfv:[YOUR-DATABASE-PASSWORD]@aws-1-ap-southeast-1.pooler.supabase.com:5432/postgres
JWT_SECRET=2PnNaClYifbie3fgs1IY7IhRuT5zVX8Ay8f0xb5iJj1
JWT_EXPIRES_IN=7d
```

> **Vercel + Supabase note:** Use the Supabase **Session Pooler** URI (`aws-*-<region>.pooler.supabase.com:5432`) for `DATABASE_URL` and URL-encode any special characters in the password (`@` -> `%40`, `#` -> `%23`).

## API Conventions

- **Base URL:** `/api/v1`
- **Auth header:** `Authorization: Bearer <token>` (raw `<token>` is also accepted)
- **Success response:** `{ "success": true, "message": "...", "data": ... }`
- **Error response:** `{ "success": false, "message": "...", "errors": [{ "field": "...", "message": "..." }] }`

---

## API Endpoints

| Method | Endpoint | Access | Description |
|---|---|---|---|
| `POST` | `/api/v1/auth/signup` | Public | Register a new user |
| `POST` | `/api/v1/auth/login` | Public | Login and get JWT |
| `POST` | `/api/v1/events` | Organizer | Create an event |
| `GET` | `/api/v1/events` | Public | List/search events (`?search=`) |
| `GET` | `/api/v1/events/:id` | Public | Get event details with organizer info |
| `PATCH` | `/api/v1/events/:id` | Organizer (owner) | Update own event |
| `DELETE` | `/api/v1/events/:id` | Organizer (owner) | Delete own event (if no confirmed bookings) |
| `POST` | `/api/v1/bookings` | Authenticated | Book tickets for an event |
| `GET` | `/api/v1/bookings` | Authenticated | List caller's own bookings |
| `PATCH` | `/api/v1/bookings/:id/cancel` | Booking owner | Cancel booking and restore seats |

---

### Auth

#### `POST /api/v1/auth/signup`
Register as `attendee` (default) or `organizer`.

```json
{
  "name": "Sarah Connor",
  "email": "sarah@eventhive.com",
  "password": "securePassword123",
  "role": "organizer"
}
```
- `201`: `{ id, name, email, role, created_at, updated_at }`
- `400`: validation error · `409`: email already exists

#### `POST /api/v1/auth/login`
```json
{
  "email": "sarah@eventhive.com",
  "password": "securePassword123"
}
```
- `200`: `{ token, user: { id, name, email, role } }`
- `400`: validation error · `401`: invalid credentials

---

### Events

#### `POST /api/v1/events` *(Organizer)*
```json
{
  "title": "Node.js Meetup",
  "description": "Backend engineering talks and networking.",
  "category": "Tech",
  "date": "2026-12-20T18:00:00Z",
  "location": "Dhaka",
  "total_seats": 50,
  "price": 500
}
```
- `201`: created event (`available_seats` starts equal to `total_seats`)
- `400`: validation error · `401`: unauthenticated · `403`: not an organizer

#### `GET /api/v1/events`
Optional query: `?search=keyword` (case-insensitive `ILIKE` match on `title` and `description`).
- `200`: array of events sorted newest first

#### `GET /api/v1/events/:id`
- `200`: event object with `organizer: { id, name, email }`
- `400`: invalid ID · `404`: event not found

#### `PATCH /api/v1/events/:id` *(Organizer, owner only)*
Send any subset of `title`, `description`, `category`, `date`, `location`, `total_seats`, `price`.
If `total_seats` is updated, `available_seats` is recalculated against confirmed bookings inside a transaction (`400` if lower than tickets already sold).
- `200`: updated event
- `400` / `401` / `403` / `404`

#### `DELETE /api/v1/events/:id` *(Organizer, owner only)*
Blocked with `400` if the event still has any `confirmed` bookings; `cancelled` bookings are removed via cascade.
- `200`: `data: null`
- `400` / `401` / `403` / `404`

---

### Bookings

#### `POST /api/v1/bookings` *(Authenticated)*
```json
{
  "event_id": 1,
  "tickets_booked": 2
}
```
Runs inside a PostgreSQL transaction with `SELECT ... FOR UPDATE` on the event row to prevent overselling. Organizers cannot book their own events, and past events cannot be booked.
- `201`: `{ id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at }`
- `400`: past event / insufficient seats · `401` · `403`: own event · `404`: event not found

#### `GET /api/v1/bookings` *(Authenticated)*
- `200`: caller's bookings (newest first) with nested `event: { id, title, date, location }`

#### `PATCH /api/v1/bookings/:id/cancel` *(Booking owner)*
Marks the booking `cancelled` and returns `tickets_booked` back to `events.available_seats` in a transaction.
- `200`: updated booking object
- `400`: invalid ID / event already started · `401` · `403`: not owner · `404`: not found · `409`: already cancelled

---