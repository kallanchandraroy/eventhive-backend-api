import { z } from 'zod';
import { USER_ROLES } from '../../types';

export const signupSchema = z.object({
  name: z.string().trim().min(1, 'Must not be empty').max(255, 'Must be at most 255 characters'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(255, 'Must be at most 255 characters')
    .pipe(z.email('Must be a valid email address')),
  password: z
    .string()
    .min(6, 'Must be at least 6 characters')
    .max(72, 'Must be at most 72 characters'),
  role: z.enum(USER_ROLES, { message: 'Must be either attendee or organizer' }).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Must not be empty'),
  password: z.string().min(1, 'Must not be empty'),
});

export type SignupInput = z.infer<typeof signupSchema>;
export type LoginInput = z.infer<typeof loginSchema>;