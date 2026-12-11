-- 018_notifications_club_posts.sql
-- Club notifications: new events and announcements reach a club's members, and event
-- time/place changes and cancellations reach the students who RSVP'd.
-- Adds what a notification points at (club, event, announcement), the three event types,
-- and turns on RLS for announcements (015 forgot it).
-- Every statement is idempotent, so running it again changes nothing.

-- SET NULL keeps the notification readable after the club, event or announcement is deleted
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS club_id         BIGINT REFERENCES clubs(club_id) ON DELETE SET NULL;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS event_id        BIGINT REFERENCES events(event_id) ON DELETE SET NULL;
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS announcement_id BIGINT REFERENCES announcements(announcement_id) ON DELETE SET NULL;

-- deleting an event/announcement looks up its notifications to null them, so these need indexes
CREATE INDEX IF NOT EXISTS idx_notifications_event_id        ON notifications(event_id);
CREATE INDEX IF NOT EXISTS idx_notifications_announcement_id ON notifications(announcement_id);
CREATE INDEX IF NOT EXISTS idx_notifications_club_id         ON notifications(club_id);

-- same list as 014, plus the event types ('announcement' was already allowed)
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'notifications'::regclass
          AND conname = 'notifications_type_check'
          AND pg_get_constraintdef(oid) LIKE '%event_cancelled%'
    ) THEN
        ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
        ALTER TABLE notifications ADD CONSTRAINT notifications_type_check CHECK (type IN (
            'general', 'event_reminder', 'announcement', 'message_alert',
            'skill_comment', 'skill_reply', 'skill_interest', 'skill_accepted',
            'skill_declined', 'skill_cancelled', 'skill_kudos_request',
            'event_new',        -- a club you're in posted an event
            'event_changed',    -- an event you RSVP'd to changed time or place
            'event_cancelled'   -- an event you RSVP'd to was deleted
        ));
    END IF;
END $$;

ALTER TABLE announcements ENABLE ROW LEVEL SECURITY;
