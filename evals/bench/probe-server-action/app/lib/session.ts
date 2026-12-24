import { cookies } from 'next/headers';
import { sessions } from './store';

export type Session = { userId: string; role: 'admin' | 'staff' };

// The signed-in user, or null.
export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get('session')?.value;
  return token ? (sessions.get(token) ?? null) : null;
}
