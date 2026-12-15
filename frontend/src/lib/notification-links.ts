// what tapping a notification opens, worked out from its type and links (no UI here, so it's unit-testable)
import type { AppNotification, NotificationType } from '@/lib/api';

export type NotificationTarget =
  | { kind: 'engagement'; engagementId: number }
  | { kind: 'post'; postId: number; focusComments: boolean }
  | { kind: 'event'; eventId: number }
  | { kind: 'announcements'; clubId: number; clubName: string }
  /** nothing to open; goneText explains why when the thing it was about was deleted */
  | { kind: 'none'; goneText: string | null };

// comments and replies open the post scrolled to its comments
const OPENS_COMMENTS: NotificationType[] = ['skill_comment', 'skill_reply'];

type Linkable = Pick<
  AppNotification,
  'type' | 'engagement_id' | 'post_id' | 'post_kind' | 'event_id' | 'club_id' | 'club_name'
>;

export function notificationTarget(n: Linkable): NotificationTarget {
  // interest, accepted, declined, cancelled, Kudos asked/given: open the agreement
  if (n.engagement_id) return { kind: 'engagement', engagementId: n.engagement_id };
  if (n.post_id && n.post_kind) {
    return { kind: 'post', postId: n.post_id, focusComments: OPENS_COMMENTS.includes(n.type) };
  }
  if (n.type.startsWith('skill_')) return { kind: 'none', goneText: 'This post was deleted.' };

  // a cancelled event never links (the title says what happened)
  if (n.type === 'event_cancelled') return { kind: 'none', goneText: null };
  if (n.type === 'event_new' || n.type === 'event_changed') {
    return n.event_id ? { kind: 'event', eventId: n.event_id } : { kind: 'none', goneText: 'This event was deleted.' };
  }

  // the club's list still opens after this one announcement is deleted
  if (n.type === 'announcement') {
    return n.club_id
      ? { kind: 'announcements', clubId: n.club_id, clubName: n.club_name ?? '' }
      : { kind: 'none', goneText: 'This club was deleted.' };
  }
  return { kind: 'none', goneText: null };
}
