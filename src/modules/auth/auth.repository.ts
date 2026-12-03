import type { Queryable } from '../../config/db';
import type { UserRole } from '../../types';

export interface UserRow {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  created_at: Date;
  updated_at: Date;
}

export interface UserWithPassword extends UserRow {
  password: string;
}

const PUBLIC_COLUMNS = 'id, name, email, role, created_at, updated_at';

export async function findByEmail(
  db: Queryable,
  email: string,
): Promise<UserWithPassword | undefined> {
  const { rows } = await db.query<UserWithPassword>(
    `SELECT ${PUBLIC_COLUMNS}, password FROM users WHERE email = $1`,
    [email],
  );
  return rows[0];
}

export async function create(
  db: Queryable,
  data: { name: string; email: string; passwordHash: string; role: UserRole },
): Promise<UserRow> {
  const { rows } = await db.query<UserRow>(
    `INSERT INTO users (name, email, password, role)
     VALUES ($1, $2, $3, $4)
     RETURNING ${PUBLIC_COLUMNS}`,
    [data.name, data.email, data.passwordHash, data.role],
  );
  return rows[0]!;
}
