import { z } from 'zod';
import { positiveInt } from '../../utils/validators';

export const createBookingSchema = z.object({
  event_id: positiveInt(),
  tickets_booked: positiveInt(),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;
