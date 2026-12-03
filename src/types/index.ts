export const USER_ROLES = ['attendee', 'organizer'] as const;

export type UserRole = (typeof USER_ROLES)[number];

export interface AuthUser {
  id: number;
  role: UserRole;
}
