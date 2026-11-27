import { context } from '@devvit/web/server';

export type Player = {
  /** Redis-safe identity: Reddit user id, or the device LOID for logged-out readers. */
  id: string;
  username: string | null;
  loggedIn: boolean;
};

/**
 * Every player needs a stable key even when logged out. Reddit supplies a LOID
 * (logged-out id) that persists on the device, so anonymous readers keep their
 * streak for the day without us inventing cookies.
 */
export function currentPlayer(): Player {
  const userId = context.userId;
  const loid = context.loid;
  const username = context.username ?? null;
  const id = userId ? String(userId) : loid ? `loid:${loid}` : 'loid:anonymous';
  return { id, username, loggedIn: Boolean(userId) };
}
