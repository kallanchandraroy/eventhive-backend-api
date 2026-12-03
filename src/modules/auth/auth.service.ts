import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { pool } from '../../config/db';
import { env } from '../../config/env';
import { AppError } from '../../utils/AppError';
import * as authRepository from './auth.repository';
import type { LoginInput, SignupInput } from './auth.schema';

const SALT_ROUNDS = 10;

export async function signup(input: SignupInput) {
  const existing = await authRepository.findByEmail(pool, input.email);
  if (existing) {
    throw new AppError(409, 'Email is already registered');
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

  try {
    return await authRepository.create(pool, {
      name: input.name,
      email: input.email,
      passwordHash,
      role: input.role ?? 'attendee',
    });
  } catch (err) {
    if ((err as { code?: string }).code === '23505') {
      throw new AppError(409, 'Email is already registered');
    }
    throw err;
  }
}

export async function login(input: LoginInput) {
  const user = await authRepository.findByEmail(pool, input.email);

  const invalid = new AppError(401, 'Invalid email or password');

  if (!user) {
    throw invalid;
  }
  const matches = await bcrypt.compare(input.password, user.password);
  if (!matches) {
    throw invalid;
  }

  const token = jwt.sign({ id: user.id, role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
    algorithm: 'HS256',
  });

  return {
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role },
  };
}
