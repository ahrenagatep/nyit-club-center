-- 017_create_club_requests.sql
-- Students ask to start a club here first. An admin approves (the club is created
-- in the clubs table and the request row is removed) or denies (the request row is deleted).
-- Only waiting requests live in this table.

CREATE TABLE IF NOT EXISTS club_requests (
    request_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    requester_id    BIGINT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
    name            VARCHAR(150) NOT NULL,
    description     TEXT NOT NULL,
    category        VARCHAR(50) NOT NULL
                    CHECK (category IN ('Academic', 'Sports', 'Arts', 'Tech', 'Social')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- no two waiting requests for the same club name (case-insensitive, like 012 does for clubs)
CREATE UNIQUE INDEX IF NOT EXISTS uq_club_requests_name_lower ON club_requests (lower(name));
CREATE INDEX IF NOT EXISTS idx_club_requests_requester_id ON club_requests(requester_id);