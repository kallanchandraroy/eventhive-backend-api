import express from 'express';
import { ensureDbInitialized } from './config/db';
import { errorHandler, notFoundHandler } from './middleware/error.middleware';
import authRoutes from './modules/auth/auth.routes';
import bookingRoutes from './modules/booking/booking.routes';
import eventRoutes from './modules/event/event.routes';

const app = express();

app.use(express.json());

app.get('/', (_req, res) => {
  res.status(200).json({ success: true, message: 'EventHive API is running', data: null });
});

app.use('/api/v1', async (_req, _res, next) => {
  await ensureDbInitialized();
  next();
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/events', eventRoutes);
app.use('/api/v1/bookings', bookingRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
