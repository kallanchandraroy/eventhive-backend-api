"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/server.ts
var server_exports = {};
__export(server_exports, {
  default: () => server_default
});
module.exports = __toCommonJS(server_exports);

// src/app.ts
var import_express4 = __toESM(require("express"));

// src/config/db.ts
var import_pg = require("pg");

// src/config/env.ts
var import_config = require("dotenv/config");
function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}
var env = {
  PORT: Number(process.env.PORT) || 5e3,
  DATABASE_URL: required("DATABASE_URL"),
  JWT_SECRET: required("JWT_SECRET"),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "7d"
};

// src/config/schema.ts
var SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(255) NOT NULL CHECK (length(btrim(name)) > 0),
  email       VARCHAR(255) NOT NULL UNIQUE,
  password    TEXT NOT NULL,
  role        VARCHAR(20) NOT NULL DEFAULT 'attendee'
              CHECK (role IN ('attendee', 'organizer')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS events (
  id               SERIAL PRIMARY KEY,
  title            VARCHAR(255) NOT NULL,
  description      TEXT NOT NULL,
  category         VARCHAR(100) NOT NULL,
  date             TIMESTAMPTZ NOT NULL,
  location         VARCHAR(255) NOT NULL,
  total_seats      INTEGER NOT NULL CHECK (total_seats > 0),
  available_seats  INTEGER NOT NULL CHECK (available_seats >= 0),
  price            NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
  organizer_id     INTEGER NOT NULL REFERENCES users (id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT events_available_lte_total CHECK (available_seats <= total_seats)
);

CREATE TABLE IF NOT EXISTS bookings (
  id              SERIAL PRIMARY KEY,
  event_id        INTEGER NOT NULL REFERENCES events (id) ON DELETE CASCADE,
  attendee_id     INTEGER NOT NULL REFERENCES users (id),
  tickets_booked  INTEGER NOT NULL CHECK (tickets_booked > 0),
  total_price     NUMERIC(20, 2) NOT NULL CHECK (total_price >= 0),
  status          VARCHAR(20) NOT NULL DEFAULT 'confirmed'
                  CHECK (status IN ('confirmed', 'cancelled')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_created_at ON events (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_organizer_id ON events (organizer_id);
CREATE INDEX IF NOT EXISTS idx_bookings_attendee_id ON bookings (attendee_id);
CREATE INDEX IF NOT EXISTS idx_bookings_event_status ON bookings (event_id, status);
`;

// src/config/db.ts
var isRemoteSsl = env.DATABASE_URL.includes("supabase") || env.DATABASE_URL.includes("sslmode=require");
var pool = new import_pg.Pool({
  connectionString: env.DATABASE_URL,
  ...isRemoteSsl ? { max: 5, ssl: { rejectUnauthorized: false } } : {}
});
pool.on("error", (err) => {
  console.error("Unexpected error on idle PostgreSQL client", err);
});
async function withTransaction(fn) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch (rollbackErr) {
      console.error("ROLLBACK failed", rollbackErr);
    }
    throw err;
  } finally {
    client.release();
  }
}
async function initDb() {
  await pool.query(SCHEMA_SQL);
}
var dbInitPromise = null;
function ensureDbInitialized() {
  if (!dbInitPromise) {
    dbInitPromise = initDb().catch((err) => {
      dbInitPromise = null;
      throw err;
    });
  }
  return dbInitPromise;
}

// src/utils/AppError.ts
var AppError = class extends Error {
  statusCode;
  errors;
  constructor(statusCode, message, errors) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.errors = errors;
    Object.setPrototypeOf(this, new.target.prototype);
  }
};

// src/middleware/error.middleware.ts
var notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.method} ${req.originalUrl} not found`
  });
};
var errorHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      ...err.errors ? { errors: err.errors } : {}
    });
    return;
  }
  if (err?.type === "entity.parse.failed") {
    res.status(400).json({ success: false, message: "Request body contains invalid JSON" });
    return;
  }
  if (typeof err?.status === "number" && err.status >= 400 && err.status < 500) {
    res.status(err.status).json({ success: false, message: "Invalid request" });
    return;
  }
  if (err?.code === "23505") {
    res.status(409).json({ success: false, message: "Resource already exists" });
    return;
  }
  if (err?.code === "23514" || err?.code === "22003" || err?.code === "22P02") {
    res.status(400).json({ success: false, message: "Invalid input" });
    return;
  }
  console.error("Unhandled error:", err);
  res.status(500).json({ success: false, message: "Internal server error" });
};

// src/modules/auth/auth.routes.ts
var import_express = require("express");

// src/middleware/validate.middleware.ts
function formatIssues(error) {
  return error.issues.map((issue) => {
    const field = issue.path.map(String).join(".") || "body";
    let message = issue.message;
    if (issue.code === "invalid_type") {
      const expected = issue.expected;
      if (/undefined/.test(issue.message)) {
        message = "Is required";
      } else if (expected === "string" || expected === "number") {
        message = `Must be a ${expected}`;
      } else {
        message = "Invalid value";
      }
    }
    return { field, message };
  });
}
var validate = (schema, source = "body") => (req, _res, next) => {
  const input = source === "body" ? req.body ?? {} : req[source];
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new AppError(400, "Validation Error", formatIssues(result.error));
  }
  if (source === "body") {
    req.body = result.data;
  }
  next();
};

// src/utils/response.ts
function sendSuccess(res, statusCode, message, data) {
  return res.status(statusCode).json({
    success: true,
    message,
    data
  });
}

// src/modules/auth/auth.service.ts
var import_bcrypt = __toESM(require("bcrypt"));
var import_jsonwebtoken = __toESM(require("jsonwebtoken"));

// src/modules/auth/auth.repository.ts
var PUBLIC_COLUMNS = "id, name, email, role, created_at, updated_at";
async function findByEmail(db, email) {
  const { rows } = await db.query(
    `SELECT ${PUBLIC_COLUMNS}, password FROM users WHERE email = $1`,
    [email]
  );
  return rows[0];
}
async function create(db, data) {
  const { rows } = await db.query(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING ${PUBLIC_COLUMNS}`,
    [data.name, data.email, data.passwordHash, data.role]
  );
  return rows[0];
}

// src/modules/auth/auth.service.ts
var SALT_ROUNDS = 10;
async function signup(input) {
  const existing = await findByEmail(pool, input.email);
  if (existing) {
    throw new AppError(409, "Email is already registered");
  }
  const passwordHash = await import_bcrypt.default.hash(input.password, SALT_ROUNDS);
  try {
    return await create(pool, {
      name: input.name,
      email: input.email,
      passwordHash,
      role: input.role ?? "attendee"
    });
  } catch (err) {
    if (err.code === "23505") {
      throw new AppError(409, "Email is already registered");
    }
    throw err;
  }
}
async function login(input) {
  const user = await findByEmail(pool, input.email);
  const invalid = new AppError(401, "Invalid email or password");
  if (!user) {
    throw invalid;
  }
  const matches = await import_bcrypt.default.compare(input.password, user.password);
  if (!matches) {
    throw invalid;
  }
  const token = import_jsonwebtoken.default.sign({ id: user.id, role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
    algorithm: "HS256"
  });
  return {
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role }
  };
}

// src/modules/auth/auth.controller.ts
async function signup2(req, res) {
  const user = await signup(req.body);
  sendSuccess(res, 201, "User registered successfully", user);
}
async function login2(req, res) {
  const result = await login(req.body);
  sendSuccess(res, 200, "Login successful", result);
}

// src/modules/auth/auth.schema.ts
var import_zod = require("zod");

// src/types/index.ts
var USER_ROLES = ["attendee", "organizer"];

// src/modules/auth/auth.schema.ts
var signupSchema = import_zod.z.object({
  name: import_zod.z.string().trim().min(1, "Must not be empty").max(255, "Must be at most 255 characters"),
  email: import_zod.z.string().trim().toLowerCase().max(255, "Must be at most 255 characters").pipe(import_zod.z.email("Must be a valid email address")),
  password: import_zod.z.string().min(6, "Must be at least 6 characters").max(72, "Must be at most 72 characters"),
  role: import_zod.z.enum(USER_ROLES, { message: "Must be either attendee or organizer" }).optional()
});
var loginSchema = import_zod.z.object({
  email: import_zod.z.string().trim().toLowerCase().min(1, "Must not be empty"),
  password: import_zod.z.string().min(1, "Must not be empty")
});

// src/modules/auth/auth.routes.ts
var router = (0, import_express.Router)();
router.post("/signup", validate(signupSchema), signup2);
router.post("/login", validate(loginSchema), login2);
var auth_routes_default = router;

// src/modules/booking/booking.routes.ts
var import_express2 = require("express");

// src/middleware/auth.middleware.ts
var import_jsonwebtoken2 = __toESM(require("jsonwebtoken"));
var isUserRole = (value) => typeof value === "string" && USER_ROLES.includes(value);
function authenticate(req, _res, next) {
  const header = req.headers.authorization?.trim();
  if (!header) {
    throw new AppError(401, "Authentication token is missing");
  }
  const token = /^bearer\s+/i.test(header) ? header.replace(/^bearer\s+/i, "").trim() : header;
  if (!token) {
    throw new AppError(401, "Authentication token is missing");
  }
  let decoded;
  try {
    decoded = import_jsonwebtoken2.default.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    throw new AppError(401, "Invalid or expired token");
  }
  if (typeof decoded === "string" || typeof decoded.id !== "number" || !isUserRole(decoded.role)) {
    throw new AppError(401, "Invalid or expired token");
  }
  req.user = { id: decoded.id, role: decoded.role };
  next();
}
function authorize(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      throw new AppError(401, "Authentication required");
    }
    if (!allowedRoles.includes(req.user.role)) {
      throw new AppError(403, "You do not have permission to perform this action");
    }
    next();
  };
}

// src/utils/validators.ts
var import_zod2 = require("zod");
var MAX_INT = 2147483647;
var positiveInt = () => import_zod2.z.number().min(1, "Must be at least 1").max(MAX_INT, `Must be at most ${MAX_INT}`).refine((v) => Number.isInteger(v), "Must be an integer");
var idParamSchema = import_zod2.z.object({
  id: import_zod2.z.string().regex(/^[1-9]\d{0,9}$/, "Must be a positive integer").refine((v) => Number(v) <= MAX_INT, "Must be a positive integer")
});

// src/modules/event/event.repository.ts
var EVENT_COLUMNS = "id, title, description, category, date, location, total_seats, available_seats, price, organizer_id, created_at, updated_at";
var UPDATABLE_COLUMNS = [
  "title",
  "description",
  "category",
  "date",
  "location",
  "total_seats",
  "available_seats",
  "price"
];
async function create2(db, input, organizerId) {
  const { rows } = await db.query(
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
      organizerId
    ]
  );
  return rows[0];
}
async function findAll(db, search) {
  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, "\\$&")}%`;
    const { rows: rows2 } = await db.query(
      `SELECT ${EVENT_COLUMNS} FROM events
       WHERE title ILIKE $1 OR description ILIKE $1
       ORDER BY created_at DESC, id DESC`,
      [pattern]
    );
    return rows2;
  }
  const { rows } = await db.query(
    `SELECT ${EVENT_COLUMNS} FROM events ORDER BY created_at DESC, id DESC`
  );
  return rows;
}
async function findById(db, id, lockForUpdate = false) {
  const { rows } = await db.query(
    `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1${lockForUpdate ? " FOR UPDATE" : ""}`,
    [id]
  );
  return rows[0];
}
async function findByIdWithOrganizer(db, id) {
  const { rows } = await db.query(
    `SELECT e.id, e.title, e.description, e.category, e.date, e.location,
            e.total_seats, e.available_seats, e.price, e.organizer_id,
            e.created_at, e.updated_at,
            u.name AS organizer_name, u.email AS organizer_email
     FROM events e
     JOIN users u ON u.id = e.organizer_id
     WHERE e.id = $1`,
    [id]
  );
  return rows[0];
}
async function update(db, id, changes) {
  const sets = [];
  const values = [];
  for (const column of UPDATABLE_COLUMNS) {
    const value = changes[column];
    if (value !== void 0) {
      values.push(value);
      sets.push(`${column} = $${values.length}`);
    }
  }
  values.push(id);
  const { rows } = await db.query(
    `UPDATE events SET ${sets.join(", ")}, updated_at = NOW()
     WHERE id = $${values.length}
     RETURNING ${EVENT_COLUMNS}`,
    values
  );
  return rows[0];
}
async function deleteById(db, id) {
  await db.query("DELETE FROM events WHERE id = $1", [id]);
}
async function countSoldTickets(db, eventId) {
  const { rows } = await db.query(
    `SELECT COALESCE(SUM(tickets_booked), 0)::int AS sold
     FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
    [eventId]
  );
  return rows[0].sold;
}
async function countConfirmedBookings(db, eventId) {
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS total FROM bookings WHERE event_id = $1 AND status = 'confirmed'`,
    [eventId]
  );
  return rows[0].total;
}
async function adjustAvailableSeats(db, eventId, delta) {
  await db.query(
    `UPDATE events SET available_seats = available_seats + $2::int, updated_at = NOW() WHERE id = $1`,
    [eventId, delta]
  );
}

// src/modules/booking/booking.repository.ts
var BOOKING_COLUMNS = "id, event_id, attendee_id, tickets_booked, total_price, status, created_at, updated_at";
async function create3(db, data) {
  const { rows } = await db.query(
    `INSERT INTO bookings (event_id, attendee_id, tickets_booked, total_price, status)
     VALUES ($1, $2, $3::int, ROUND($4::numeric * $3::int, 2), 'confirmed')
     RETURNING ${BOOKING_COLUMNS}`,
    [data.eventId, data.attendeeId, data.ticketsBooked, data.unitPrice]
  );
  return rows[0];
}
async function findById2(db, id, lockForUpdate = false) {
  const { rows } = await db.query(
    `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE id = $1${lockForUpdate ? " FOR UPDATE" : ""}`,
    [id]
  );
  return rows[0];
}
async function findByAttendee(db, attendeeId) {
  const { rows } = await db.query(
    `SELECT b.id, b.tickets_booked, b.total_price, b.status, b.created_at,
            e.id AS event_id, e.title AS event_title, e.date AS event_date,
            e.location AS event_location
     FROM bookings b
     JOIN events e ON e.id = b.event_id
     WHERE b.attendee_id = $1
     ORDER BY b.created_at DESC, b.id DESC`,
    [attendeeId]
  );
  return rows;
}
async function markCancelled(db, id) {
  const { rows } = await db.query(
    `UPDATE bookings SET status = 'cancelled', updated_at = NOW()
     WHERE id = $1
     RETURNING ${BOOKING_COLUMNS}`,
    [id]
  );
  return rows[0];
}

// src/modules/booking/booking.service.ts
function bookTickets(user, input) {
  return withTransaction(async (client) => {
    const event = await findById(client, input.event_id, true);
    if (!event) {
      throw new AppError(404, "Event not found");
    }
    if (event.organizer_id === user.id) {
      throw new AppError(403, "Organizers cannot book tickets for their own events");
    }
    if (event.date.getTime() <= Date.now()) {
      throw new AppError(400, "This event has already passed");
    }
    if (event.available_seats < input.tickets_booked) {
      throw new AppError(400, "Insufficient available seats for this event");
    }
    const booking = await create3(client, {
      eventId: event.id,
      attendeeId: user.id,
      ticketsBooked: input.tickets_booked,
      unitPrice: event.price
    });
    await adjustAvailableSeats(client, event.id, -input.tickets_booked);
    return booking;
  });
}
async function listUserBookings(user) {
  const rows = await findByAttendee(pool, user.id);
  return rows.map((row) => ({
    id: row.id,
    event: {
      id: row.event_id,
      title: row.event_title,
      date: row.event_date,
      location: row.event_location
    },
    tickets_booked: row.tickets_booked,
    total_price: row.total_price,
    status: row.status,
    created_at: row.created_at
  }));
}
function cancelBooking(id, user) {
  return withTransaction(async (client) => {
    const preview = await findById2(client, id);
    if (!preview) {
      throw new AppError(404, "Booking not found");
    }
    if (preview.attendee_id !== user.id) {
      throw new AppError(403, "You can only cancel your own bookings");
    }
    const event = await findById(client, preview.event_id, true);
    const booking = await findById2(client, id, true);
    if (!event || !booking) {
      throw new AppError(404, "Booking not found");
    }
    if (booking.status === "cancelled") {
      throw new AppError(409, "Booking is already cancelled");
    }
    if (event.date.getTime() <= Date.now()) {
      throw new AppError(400, "Cannot cancel a booking for an event that has already started");
    }
    const cancelled = await markCancelled(client, id);
    await adjustAvailableSeats(client, event.id, booking.tickets_booked);
    return cancelled;
  });
}

// src/modules/booking/booking.controller.ts
function requireUser(req) {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }
  return req.user;
}
async function createBooking(req, res) {
  const booking = await bookTickets(requireUser(req), req.body);
  sendSuccess(res, 201, "Tickets booked successfully", booking);
}
async function listBookings(req, res) {
  const bookings = await listUserBookings(requireUser(req));
  sendSuccess(res, 200, "Bookings retrieved successfully", bookings);
}
async function cancelBooking2(req, res) {
  const booking = await cancelBooking(Number(req.params.id), requireUser(req));
  sendSuccess(res, 200, "Booking cancelled successfully", booking);
}

// src/modules/booking/booking.schema.ts
var import_zod3 = require("zod");
var createBookingSchema = import_zod3.z.object({
  event_id: positiveInt(),
  tickets_booked: positiveInt()
});

// src/modules/booking/booking.routes.ts
var router2 = (0, import_express2.Router)();
router2.use(authenticate);
router2.post("/", validate(createBookingSchema), createBooking);
router2.get("/", listBookings);
router2.patch("/:id/cancel", validate(idParamSchema, "params"), cancelBooking2);
var booking_routes_default = router2;

// src/modules/event/event.routes.ts
var import_express3 = require("express");

// src/modules/event/event.service.ts
function createEvent(input, organizerId) {
  return create2(pool, input, organizerId);
}
function listEvents(search) {
  return findAll(pool, search?.trim() || void 0);
}
async function getEvent(id) {
  const row = await findByIdWithOrganizer(pool, id);
  if (!row) {
    throw new AppError(404, "Event not found");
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
      email: row.organizer_email
    },
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}
function updateEvent(id, user, input) {
  return withTransaction(async (client) => {
    const event = await findById(client, id, true);
    if (!event) {
      throw new AppError(404, "Event not found");
    }
    if (event.organizer_id !== user.id) {
      throw new AppError(403, "You can only update your own events");
    }
    const changes = { ...input };
    if (input.total_seats !== void 0) {
      const sold = await countSoldTickets(client, id);
      const availableSeats = input.total_seats - sold;
      if (availableSeats < 0) {
        throw new AppError(400, `total_seats cannot be lower than the ${sold} tickets already sold`, [
          { field: "total_seats", message: `Must be at least ${sold} (tickets already sold)` }
        ]);
      }
      changes.available_seats = availableSeats;
    }
    return update(client, id, changes);
  });
}
function deleteEvent(id, user) {
  return withTransaction(async (client) => {
    const event = await findById(client, id, true);
    if (!event) {
      throw new AppError(404, "Event not found");
    }
    if (event.organizer_id !== user.id) {
      throw new AppError(403, "You can only delete your own events");
    }
    const confirmed = await countConfirmedBookings(client, id);
    if (confirmed > 0) {
      throw new AppError(400, "Cannot delete an event that has confirmed bookings");
    }
    await deleteById(client, id);
  });
}

// src/modules/event/event.controller.ts
function requireUser2(req) {
  if (!req.user) {
    throw new AppError(401, "Authentication required");
  }
  return req.user;
}
async function createEvent2(req, res) {
  const user = requireUser2(req);
  const event = await createEvent(req.body, user.id);
  sendSuccess(res, 201, "Event created successfully", event);
}
async function listEvents2(req, res) {
  const search = typeof req.query.search === "string" ? req.query.search : void 0;
  const events = await listEvents(search);
  sendSuccess(res, 200, "Events retrieved successfully", events);
}
async function getEvent2(req, res) {
  const event = await getEvent(Number(req.params.id));
  sendSuccess(res, 200, "Event retrieved successfully", event);
}
async function updateEvent2(req, res) {
  const user = requireUser2(req);
  const event = await updateEvent(
    Number(req.params.id),
    user,
    req.body
  );
  sendSuccess(res, 200, "Event updated successfully", event);
}
async function deleteEvent2(req, res) {
  const user = requireUser2(req);
  await deleteEvent(Number(req.params.id), user);
  sendSuccess(res, 200, "Event deleted successfully", null);
}

// src/modules/event/event.schema.ts
var import_zod4 = require("zod");
var text = (max) => import_zod4.z.string().trim().min(1, "Must not be empty").max(max, `Must be at most ${max} characters`);
var isoDate = import_zod4.z.string().regex(/^\d{4}-\d{2}-\d{2}/, "Must be a valid ISO 8601 date").refine((v) => !Number.isNaN(new Date(v).getTime()), "Must be a valid date").transform((v) => new Date(v).toISOString());
var price = import_zod4.z.number().min(0, "Must be 0 or greater").max(9999999999e-2, "Must be at most 99999999.99").refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, "Must have at most 2 decimal places");
var createEventSchema = import_zod4.z.object({
  title: text(255),
  description: text(1e4),
  category: text(100),
  date: isoDate,
  location: text(255),
  total_seats: positiveInt(),
  price
});
var updateEventSchema = createEventSchema.partial().refine((body) => Object.keys(body).length > 0, {
  message: "At least one updatable field is required"
});
var listEventsQuerySchema = import_zod4.z.object({
  search: import_zod4.z.string().optional()
});

// src/modules/event/event.routes.ts
var router3 = (0, import_express3.Router)();
router3.get("/", validate(listEventsQuerySchema, "query"), listEvents2);
router3.get("/:id", validate(idParamSchema, "params"), getEvent2);
router3.post(
  "/",
  authenticate,
  authorize("organizer"),
  validate(createEventSchema),
  createEvent2
);
router3.patch(
  "/:id",
  authenticate,
  authorize("organizer"),
  validate(idParamSchema, "params"),
  validate(updateEventSchema),
  updateEvent2
);
router3.delete(
  "/:id",
  authenticate,
  authorize("organizer"),
  validate(idParamSchema, "params"),
  deleteEvent2
);
var event_routes_default = router3;

// src/app.ts
var app = (0, import_express4.default)();
app.use(import_express4.default.json());
app.get("/", (_req, res) => {
  res.status(200).json({ success: true, message: "EventHive API is running", data: null });
});
app.use("/api/v1", async (_req, _res, next) => {
  await ensureDbInitialized();
  next();
});
app.use("/api/v1/auth", auth_routes_default);
app.use("/api/v1/events", event_routes_default);
app.use("/api/v1/bookings", booking_routes_default);
app.use(notFoundHandler);
app.use(errorHandler);
var app_default = app;

// src/server.ts
async function main() {
  await initDb();
  const server = app_default.listen(env.PORT, () => {
    console.log(`EventHive API listening on port ${env.PORT}`);
  });
  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}
if (!process.env.VERCEL) {
  main().catch((err) => {
    console.error("Failed to start server", err);
    process.exit(1);
  });
}
var server_default = app_default;
//# sourceMappingURL=server.js.map