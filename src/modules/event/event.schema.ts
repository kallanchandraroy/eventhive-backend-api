import { z } from 'zod';
import { positiveInt } from '../../utils/validators';

const text = (max: number) =>
  z.string().trim().min(1, 'Must not be empty').max(max, `Must be at most ${max} characters`);

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}/, 'Must be a valid ISO 8601 date')
  .refine((v) => !Number.isNaN(new Date(v).getTime()), 'Must be a valid date')
  .transform((v) => new Date(v).toISOString());

const price = z
  .number()
  .min(0, 'Must be 0 or greater')
  .max(99999999.99, 'Must be at most 99999999.99')
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'Must have at most 2 decimal places');

export const createEventSchema = z.object({
  title: text(255),
  description: text(10000),
  category: text(100),
  date: isoDate,
  location: text(255),
  total_seats: positiveInt(),
  price,
});

export const updateEventSchema = createEventSchema
  .partial()
  .refine((body) => Object.keys(body).length > 0, {
    message: 'At least one updatable field is required',
  });

export const listEventsQuerySchema = z.object({
  search: z.string().optional(),
});

export type CreateEventInput = z.infer<typeof createEventSchema>;
export type UpdateEventInput = z.infer<typeof updateEventSchema>;
