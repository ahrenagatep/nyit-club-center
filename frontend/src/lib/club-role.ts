/**
 * Who can manage a club's stuff (events, announcements) in the app.
 * UX only: it hides buttons. The server checks the role again on every request.
 */
import { useAppState } from '@/state/app-state';
import { useAuth } from '@/state/auth';

/** True for an admin, or the officer/president of this club. */
export function useCanManageClub(clubId: number | null): boolean {
  const { user } = useAuth();
  const { myClubs } = useAppState();
  if (!user || clubId === null) return false;
  if (user.role === 'admin') return true;
  // myClubs only has active memberships, same as the server's requireRole
  const role = myClubs.find((c) => c.club_id === clubId)?.role;
  return role === 'officer' || role === 'president';
}
