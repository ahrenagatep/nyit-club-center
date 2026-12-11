// creates in-app notifications (the Notifications screen reads them with GET /notifications)
// pass the transaction's client so a notification is only saved if the action is

// "a long comment that goes on and on" → "a long comment that…"
function snippet(text, max) {
  const flat = String(text).replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

function displayName(user) {
  return `${user.first_name || ''} ${user.last_name || ''}`.trim() || user.username || 'Someone';
}

// "Fri, Dec 12, 6:00 PM" in campus time, whatever the server's own time zone is
const campusFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const campusDate = (date) => campusFormat.format(new Date(date));

// title is cut to fit notifications.title (varchar 150)
const TITLE_MAX = 150;

async function createNotification(db, {
  userId, type, title, message, actorId = null, postId = null, engagementId = null,
  clubId = null, eventId = null, announcementId = null,
}) {
  await db.query(
    `INSERT INTO notifications (user_id, type, title, message, actor_user_id, post_id, engagement_id, club_id, event_id, announcement_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [userId, type, snippet(title, TITLE_MAX), message, actorId, postId, engagementId, clubId, eventId, announcementId]
  );
}

// one notification for every active member of a club except the person who posted;
// a single INSERT ... SELECT, so a big club is still one query (no N+1). Returns how many were sent.
// (the ::bigint casts matter: an untyped parameter in a SELECT list would be read as text)
async function notifyClubMembers(db, { clubId, actorId, type, title, message, eventId = null, announcementId = null }) {
  const result = await db.query(
    `INSERT INTO notifications (user_id, type, title, message, actor_user_id, club_id, event_id, announcement_id)
     SELECT m.user_id, $2, $3, $4, $5::bigint, $1::bigint, $6::bigint, $7::bigint
     FROM memberships m
     WHERE m.club_id = $1::bigint AND m.status = 'active' AND m.user_id IS DISTINCT FROM $5::bigint`,
    [clubId, type, snippet(title, TITLE_MAX), message, actorId, eventId, announcementId]
  );
  return result.rowCount;
}

// one notification for every student going to an event (RSVP'd or checked in) except the actor.
// For a deleted event, call it BEFORE the delete (the cascade removes the RSVPs) with eventId: null
// in the row, which is what linkEvent: false does.
async function notifyEventAttendees(db, { eventId, clubId, actorId, type, title, message, linkEvent = true }) {
  const result = await db.query(
    `INSERT INTO notifications (user_id, type, title, message, actor_user_id, club_id, event_id)
     SELECT a.user_id, $2, $3, $4, $5::bigint, $6::bigint, CASE WHEN $7::boolean THEN $1::bigint END
     FROM attendance a
     WHERE a.event_id = $1::bigint AND a.status IN ('registered', 'checked_in') AND a.user_id IS DISTINCT FROM $5::bigint`,
    [eventId, type, snippet(title, TITLE_MAX), message, actorId, clubId, linkEvent]
  );
  return result.rowCount;
}

module.exports = { createNotification, notifyClubMembers, notifyEventAttendees, snippet, displayName, campusDate };
