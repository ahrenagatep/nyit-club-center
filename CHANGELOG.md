# Changelog
## 2026-12-09
### Backend
#### Anson Chen
- Added `POST /clubs/requests` (signed in, any student): ask an admin to create a new club.
  - Body (JSON): `{ "name": "Chess Club", "category": "Academic", "description": "Weekly chess games" }` (category is one of Academic, Sports, Arts, Tech, Social) 
  - Returns `201 Created` with `{ "request_id", "requester_id", "name", "description", "category", "created_at" }`
  - Errors: `400` (missing fields, bad category, name over 150 characters, inappropriate language), `401` (no/bad token), `404` (no profile), `409` (a club or a waiting request already has that name)
- Added `GET /clubs/requests` (admin only): every waiting club request, oldest first.
  - Returns `200 OK` with an array. Each item has `request_id`, `requester_id`, `name`, `description`, `category`, `created_at`, plus `requester_first_name`, `requester_last_name`, `requester_username`, `requester_email`
  - Errors: `401`, `403` (not an admin)
- Added `POST /clubs/requests/:requestId/approve` (admin only): creates the club, with the student who asked as its president, and removes the request.
  - Returns `201 Created` with `{ "message": "Club request approved", "club": { "club_id", "president_id", "name", "description", "category", "created_at" } }`
  - Errors: `400` (id isn't a number), `401`, `403`, `404` (no such request), `409` (a club with that name was created in the meantime)
- Added `DELETE /clubs/requests/:requestId` (admin only): denies a request by deleting it.
  - Returns `200 OK` with `{ "message": "Club request denied", "request_id": 3 }`
  - Errors: `400`, `401`, `403`, `404`
- Database: new `sql/017_create_club_requests.sql`
## 2026-11-28
### Backend
#### Anson Chen
- Added `POST /clubs/:id/messages` (signed in, must be in the club): send a message to the club's group chat.
  - Body (JSON): `{ "content": "Meeting moved to 5pm!" }`
  - Returns `201 Created` with the new message: `{ "message_id", "club_id", "sender_id", "content", "sent_at" }`
  - Errors: `400` (empty content, >2000 characters, or profanity), `401` (no/bad token), `403` (not in this club), `404` (club doesn't exist)
- Added `GET /clubs/:id/messages` (signed in, must be in the club): read the club's group chat.
  - Returns `200 OK` with `{ "messages": [ ... ] }`, oldest first/top to bottom
  - Each message: `message_id`, `club_id`, `sender_id`, `content`, `sent_at`, plus the sender's `username`, `first_name`, `last_name`, `profile_image`
  - Errors: `403` (not in this club), `404` (the club doesn't exist), `500` (failed to load message)
- Uses the existing `club_messages` table.
## 2026-11-12
### Backend
#### Anthony Dominguez
- Events and RSVPs, on the existing `events` and `attendance` tables
  - Added `GET /events` (public): `{ "events": [ ... ] }`, soonest first
    - No `from`/`to`: only events that haven't ended. With `from` + `to` (ISO date-times with a time zone, up to 93 days apart): events starting in that range, past ones included (for the calendar)
    - Optional `club_id`, `limit` (default 100, max 200)
    - Each event: `event_id`, `club_id`, `club_name`, `title`, `description`, `event_date`, `ends_at`, `location`, `category` (the club's category when the event has none), `attendee_count` (RSVPs that are registered or checked in), `created_at`
    - Errors: `400` (bad dates, `to` not after `from`, range over 93 days, bad `club_id` or `limit`)
  - Added `GET /events/:id` (public): `{ "event": { ... } }`, same fields. Errors: `400` (bad id), `404`
  - Added `POST /clubs/:id/events` (club officer, president, or admin): creates an event
    - Example Body (JSON): `{ "title": "Build Night", "event_date": "2026-11-20T18:00:00-05:00", "ends_at": "2026-11-20T21:00:00-05:00", "location": "Room 105", "description": "Pizza provided", "category": "Workshop" }` (only `title` and `event_date` are required; `category` is one of Academic, Sports, Arts, Tech, Social, Workshop)
    - Returns `201 Created` with `{ "event": { ... } }`. Past start dates are allowed (for back-filling)
    - Errors: `400` (missing/long title, bad dates, `ends_at` not after `event_date`, unknown category, long location/description, inappropriate language), `401`, `403` (not an officer/president of that club), `404` (club doesn't exist)
  - Added `PUT /clubs/:id/events/:eventId` and `DELETE /clubs/:id/events/:eventId` (same roles): edit any of the fields above, or delete the event (its RSVPs go with it). `404` if the event isn't in that club
  - Added `POST /events/:id/rsvp` and `DELETE /events/:id/rsvp` (login required, any student, member or not): RSVP or cancel
    - Both return `200 OK` with `{ "event_id": 7, "going": true, "attendee_count": 12 }`. Repeating either one is safe (same answer, nothing counted twice)
    - Errors: `400` (bad id), `401`, `404` (event doesn't exist), `409` ("This event has ended")
  - Added `GET /users/me/events` (login required): the user's upcoming RSVP'd events, same fields, soonest first
- Database: `sql/016_events_end_category.sql` adds `events.ends_at` and `events.category` (both optional, with checks), an index on `attendance(user_id, status)`, and turns on RLS for `events` and `attendance`. **Not applied to the live database yet.**
- Added `GET /direct-messages` (signed in): the signed-in user's DM conversations, one per person, newest first.
  - Returns `200 OK` with `{ "conversations": [{ "user_id", "username", "first_name", "last_name", "profile_image", "last_message", "last_sent_at", "last_from_me" }] }` (empty list if none)
  - Built on the existing `direct_messages` table (one query, no N+1). `GET /direct-messages/:userId` and `POST /direct-messages` are unchanged.
  - Errors: `401` (no/bad token), `404` (no profile)
- Added `GET /users/search?q=` (signed in): other students whose name or username contains `q` (case-insensitive), up to 20, never yourself.
  - Returns `200 OK` with `{ "users": [{ "user_id", "username", "first_name", "last_name", "major", "school_year", "profile_image" }] }`. Emails are not searched or returned.
  - `%` and `_` in `q` match literally. Names/usernames that start with `q` are listed first.
  - Errors: `400` (`q` missing, under 2 or over 50 characters after trimming), `401` (no/bad token), `404` (no profile)
- No database changes for the DM list or search
### Frontend
#### Anthony Dominguez
- Events and RSVPs use real data now; the mock events are gone from `data/mock-data.ts`
  - New `lib/events.ts`: `useEvents()`, `useEvent(id)`, the event date helpers (moved from `mock-data.ts`), `isPast()`; new `eventsApi` in `api.ts`
  - RSVPs load from the server when you sign in and save with the RSVP button (tap again to cancel). The count updates right away, and the button is off while it saves. If saving fails, the button stays as it was and the error is shown
  - Home, Events (list and calendar), Explore search, the club page's Upcoming Events, the event page, and Profile (Upcoming Events, Events Going) all show real events, with loading, empty, and error states
  - Events calendar loads each month from the server (in campus time). Past events show there greyed out with an "Ended" label and no RSVP button; days with only past events get a muted circle. The list view still shows upcoming events only
  - An event that has ended says "This event has ended" instead of the RSVP button
- Chats tab → Direct Messages lists your real conversations (avatar or initial, name, "You: " preview, time); tap one to open it. Reloads when the tab opens and every 30 seconds while it's open.
- New "+" button on the Chats header opens **New Message**: filters your previous chats as you type and looks up other students by name or username; tapping either opens the DM. The empty DM list also has a "Start a conversation" button.
- New shared `ChatAvatar` (profile picture with initial fallback) and `lib/chat.ts` helpers. All new UI uses the theme colors (light, dark, NYIT, Cosmo).
## 2026-11-11
### Backend
#### Anson Chen
- Added `PUT /clubs/:id/announcements/:announcementId` (club officer, president, or admin): edits an announcement in that club.
  - Example Body (JSON): `{ "title": "Meeting moved", "content": "Now in Anna Rubin Hall at 3pm" }`
  - Returns `200 OK` with the updated announcement. `sent_at` stays unchanged.
  - Errors: `400` (missing title or content or does not pass `checkAnnouncementText`), `401` (no/bad token), `403` (not an officer/president), `404` (announcement doesn't exist or isn't in this club)
- Added `DELETE /clubs/:id/announcements/:announcementId` (club officer, president, or admin): deletes an announcement in that club.
  - Returns `200 OK` with `{ "message": "Announcement deleted", "announcement_id": 12 }`
  - Errors: `401` (no/bad token), `403` (not an officer/president), `404` (announcement doesn't exist or isn't in this club)
- No database changes
## 2026-11-05
### Backend
#### Anson Chen
- Added `POST /clubs/:id/announcements` (club officer, president, or admin): posts an announcement to a club.
  - Example Body (JSON): `{ "title": "First meeting", "content": "Room 101 on Friday at 12pm" }`
  - Returns `201 Created` and is saved into announcements table
  - Errors: `400` (missing title or content, title over 200 characters, content over 5000 characters, profanities), `401` (no/bad token), `403` (not an officer/president), `404` (club doesn't exist)
- Added `GET /clubs/:id/announcements` (public): returns the club's announcements, newest first.
  - Each announcement includes the poster's `username`, `first_name`, and `last_name`
  - If the club has no announcements yet, you get an empty list: `[]`
  - Errors: `404` (club doesn't exist)
- Database: new `announcements` table (`sql/015_create_announcements.sql`)
## 2026-10-30
### Frontend
#### Anthony Dominguez
- First pass at Direct Messages, built on Anson's `/direct-messages` endpoints (no backend or database changes)
    - `dm-chat.tsx` is a real screen now: open it with `/dm-chat?userId=5&name=Jane Doe`
        - shows the conversation oldest to newest and checks for new messages every 5 seconds while it's open (stops when you leave)
        - message box: Send is off while it's empty, 2,000 character limit with a counter in the last 200, Enter sends on web (Shift+Enter is a new line)
        - if a send fails (no connection, server error), the error shows and the text stays in the box
    - `club-chat.tsx` is a "coming soon" placeholder so the route works
    - new `directMessagesApi` (`send`, `conversation`) in `api.ts`
    - "💬 Message" button on accepted and completed Skill Exchange agreements opens a DM with the other person (the only way in for now, since there's no conversation list endpoint yet)
    - Chats tab got its 💬 icon; fixed typos on the Chats screen; the DM list rows now pass `userId` + `name`
    - chat screens are registered behind the signed-in route guard
- `npx tsc --noEmit` is clean again (the empty `dm-chat`/`club-chat` route files were breaking it)

## 2026-10-29
### Backend
#### Anson Chen
- Added `POST /direct-messages` (login required): sends a private message from the logged-in user to another user.
  - Body (JSON): `{ "receiver_id": 2, "content": "Hi!" }`
  - Returns `201 Created` with the saved message: `message_id`, `sender_id`, `receiver_id`, `content`, `sent_at`
  - The sender always comes from the login token
  - Errors: `400` (invalid `receiver_id`, messaging yourself, empty content, over 2000 characters, inappropriate language), `401` (no token or bad token), `404` (receiver doesn't exist or the caller has no profile)
- Added `GET /direct-messages/:userId` (login required): returns the whole conversation between the logged-in user and `:userId`.
  - Returns `{ "messages": [ ... ] }`, oldest message first, including messages sent in **both** directions
  - You can only ever see conversations you are part of
  - Errors: `400` (invalid user id), `401` (no token or bad token)
  - If you've never messaged that user, you get an empty list: `{ "messages": [] }`
- No database changes. 

## 2026-10-22
### Backend
#### Anson Chen
- Added `PUT /users/me/avatar` (login required): uploads or replaces the logged-in user's profile picture body is the raw image file with Content-Type image/jpeg or image/png, 2MB max.
  - The file is saved in the avatars bucket at auth_user_id/avatar and the picture is saved in users.profile_image
  - Errors: 400 (not a JPEG/PNG, empty body, fake image), 401 (no token), 413 (over 2MB), 502 (Storage upload failed)
- Added `DELETE /users/me/avatar`(login also required): removes the picture from the bucket and sets profile_image to null. profile_image is now in USER_COLUMNS, so login, register, verify, and `GET/PATCH /users/me` return correct info
- Tested in Postman: upload JPEG and PNG, delete, and error cases like over 2MB, no token, wrong type, etc.
 
## 2026-10-20
### Backend
#### Ahren Agatep
- Added `GET /users/me/memberships` (login required): returns the clubs the logged-in user is in
    - each club has the same fields as `GET /clubs` plus the user's `role` in that club
    - the user comes from the token (`req.user.user_id`), so nobody can ask for another user's clubs
- Added `POST /clubs/:id/transfer` (club president or admin): hands a club to another member, body `{ new_president_id }`
    - the new president must be an active member of the club and not already the president
    - a transaction makes three changes together: `clubs.president_id`, the new president's role becomes `president`, the old president's role becomes `officer`
    - the old president can now leave the club (`leaveClub` blocks the president role)
    - errors: 400 (missing or invalid id, not an active member, already the president), 403 (not president or admin), 404 (club not found)
- Tested in Postman: memberships (with and without a token, with a user who has no clubs) and transfer (success, role changes, each error case, old president now gets 403)
## 2026-10-16
### Backend
#### Anthony Dominguez
- Deploy prep (Render needs these; nothing changes for local development)
    - `npm start` runs `node server.js` (Render runs `npm start`; nodemon is a dev-only tool). `engines` says Node 20 or newer
    - the confirmation-email link target comes from the `EMAIL_REDIRECT_URL` env var (new `src/config/emailRedirect.js`). Unset, it stays `http://localhost:<PORT>/verified`, so local setups need no change. A value that isn't a full http(s) URL stops the server at startup instead of sending broken links
    - new `backend/.env.example` lists every setting the backend reads
    - `.gitignore` also ignores `.env.*` copies such as `.env.bak` (except `.env.example`), so credentials can't be committed by accident
- When deploying: set `EMAIL_REDIRECT_URL=https://<api>.onrender.com/verified` and add it to Supabase → Authentication → URL Configuration → Redirect URLs
## 2026-10-15
### Frontend
#### Ahren Agatep
- Added `clubsApi` in `api.ts` to call `GET /clubs` and `GET /clubs/:id`
- Created lib/clubs.ts with two hooks that load clubs and track loading and error states
    - `useClubs`
    - `useClub`
- Converted database rows to the shape the screens use
    - Category becomes an emoji
    - Rating defaults to 0 due to backend not having a rating system
- Explore’s Discover list, Home’s Recommended for You, and the club detail page now show clubs from the backend instead of mock data
- Left on mock data for now: Join/Leave, Your Clubs, Trending, and events
    - Club page shows "No upcoming events"
## 2026-10-10
### Backend
#### Anthony Dominguez
- Skill Exchange list cards: each post in `GET /skill-exchange/posts` (and the single post) gains `upcoming_slots` (the next 3 dates that haven't ended, soonest first) and `upcoming_slot_count` (additive; nothing removed). No DB changes
- API error messages call `extras` "Additional information" (e.g. "Additional information must be 500 characters or fewer"); the field name is unchanged
- Tested: posts 29/29 (new: card dates), comments 17, agreements 20, Kudos 9, users 21, controller 7
### Frontend
#### Anthony Dominguez
- Skill Exchange UX round
    - **The tab bar stays on every Skill Exchange screen**: the post, post form, "I can help", and agreement screens moved inside the Skill Exchange tab (`app/(tabs)/skill-exchange/`, with its own stack). Web addresses changed from `/skill/…` to `/skill-exchange/…` (`/skill-exchange/5`, `/skill-exchange/new`, `/skill-exchange/interest?id=5`, `/skill-exchange/engagement/7`). Tapping the tab returns to the list; screens opened from Notifications or Profile go Back to where they came from
    - 🔔 with the unread badge on the Skill Exchange tab header and on the post screen (`ScreenHeader` takes an optional `right` element and `onBack`)
    - post screen: "✎ Edit" and "Delete" sit at the top right of the post (Delete still asks first, right under the title); an offer's "Available" switch moved up under the title; the "Your post" box at the bottom is gone
    - "In exchange" / "Extras" renamed **"Additional information"** everywhere (not every post is a trade; some are free); new placeholder examples say so
    - **Different times on different dates**: with 2+ dates picked, turning off "Same time on every date" gives each date its own All day / start / end (e.g. Mon 2:00–3:00 PM, Wed 12:30–1:30 PM); weekly repeats keep each date's time. No API change (each date was already its own start/end)
    - **List cards** show the location, the next 2 dates (+ "N more dates"), and the start of the description without opening them; a long description is cut after about 3 lines and fades out. "Show details" (only shown when there's more) reveals the whole description and Additional information
    - **Everything fits the screen**: tag groups in the tag picker (post form and Filter sheet), the Skill Exchange filter chips, and the category chips on Home, Explore, and Events wrap onto more lines instead of scrolling sideways (a hidden sideways scroller can't be scrolled with a mouse on web). The club card carousels on Home and Explore still swipe, and now show a scrollbar on web
    - accessibility: the time steppers keep normal capitals in their names ("Later start time for Tue, Oct 13") and show a short visible label
- Tested: `tsc`; web (29 routes) + Android exports; date helpers 60/60 in six phone time zones (new: per-date times); new UX click-through 17/17 including a width check (nothing past the screen edge on 12 screens at 360, 390, 768, and 1280 px); Skill Exchange 22, comments 14, agreements 15, Kudos 11, navigation 37, auth 27, forgot password 15, Profile 31 still pass
## 2026-10-09
### Backend
#### Anthony Dominguez
- Skill Exchange, part 1 of 5 (posts). `sql/013` and `sql/014` are **already applied to the shared Supabase database** (2026-10-09; written as 012/013, renamed after `main` added `012_clubs_unique_name.sql`, contents unchanged). Anyone using a different database must run them in order (after 011) before using these routes
- New migration `sql/013_create_skill_exchange.sql` (idempotent): tables `skill_posts` (kind `request`/`offer`; status `open`/`closed`/`complete` for requests, `available`/`unavailable` for offers), `skill_post_tags` (unique per post ignoring case), `skill_post_slots` (dates/times), `skill_comments`, `skill_engagements` (interest → agreement), `kudos` (one per agreement, kept if the post is deleted); row level security on with no policies, like every other table, so Supabase's public API can't reach them
    - comments, engagements, and Kudos have no routes yet (parts 3–5)
- New migration `sql/014_notifications_skill_exchange.sql` (idempotent): `notifications` gains `is_read`, `actor_user_id`, `post_id`, `engagement_id`, and the types `skill_comment`, `skill_reply`, `skill_interest`, `skill_accepted`, `skill_declined`, `skill_cancelled`, `skill_kudos_request` (existing types unchanged)
- New routes under `/skill-exchange` (any signed-in user; 401 without a valid token, 404 if the token has no `users` row):
    - `GET /tags`: `{ groups: [{ name, tags }] }`, about 200 premade academic tags in 12 groups (`src/utils/skillTags.js`)
    - `GET /posts?kind=request|offer`: optional `q` (every word must match title, description, extras, tags, or poster name), `tags` (comma list, any of them, case-insensitive), `status`, `mine=true`, `sort=newest|oldest|soonest`, `limit` (1–50, default 20), `offset`; returns `{ posts, limit, offset, has_more }`. Completed requests are left out unless `mine=true` or `status=complete`
    - `POST /posts`: `{ kind, title, description, extras?, location?, location_flexible?, tags: [1–10], slots: [{ starts_at, ends_at }] (1–100) }` → 201 `{ message, post }`. Limits: title 100, description 2000, extras 500, location 150, tag 30 characters; a tag matching a premade one is saved with the premade spelling
    - `GET /posts/:id` → `{ post }` with `slots` and `is_owner`
    - `PATCH /posts/:id` (poster only): any of `description`, `extras`, `tags`, and for offers `status` (`available`/`unavailable`). Title, location, and dates are locked after posting (400)
    - `DELETE /posts/:id` (poster or admin)
    - every post has `author` (`user_id`, `username`, `first_name`, `last_name`, `nyit_email`, `kudos`), `tags`, `comment_count`; ids are numbers
- Profanity filter (`src/utils/profanity.js`) on every text field and tag: slurs and severe profanity → 400 naming the field; mild words (damn, crap, hell, ass) allowed. Whole-word matching, so words like "Scunthorpe" or "spicy" pass; catches f*ck, fuuuck, f u c k, sh1t
- New `middleware/requireProfile.js`: 404 when a valid token has no `users` row
- Tested against a throwaway Postgres built from `sql/001–014` (013/014 run twice) with Supabase faked: API 28/28, profanity 93/93; users API 21/21 and controller 7/7 still pass
- Skill Exchange, part 3 of 5 (comments + notifications). No DB changes (uses the `sql/014` columns)
    - `GET /skill-exchange/posts/:id/comments` (any signed-in user): `{ comments }` oldest first, each with `author` (name, NYIT email, Kudos), `parent_comment_id` (replies), `is_mine`
    - `POST /skill-exchange/posts/:id/comments`: `{ body, parent_comment_id? }` → 201 `{ message, comment }`. 1–1000 characters, profanity filter. Only the post's owner can reply (403), and only to a top-level comment on the same post (400). Works on closed and completed posts
    - `DELETE /skill-exchange/comments/:id` (its author or an admin; replies go with it)
    - notifications: a comment on someone else's post → the poster gets `skill_comment` ("New comment on your request/offer", "<name> commented on "<post>": <first 100 characters>"); the poster's reply → the person replied to gets `skill_reply`; the poster's own top-level comments and self-replies notify no one. Saved in the same transaction as the comment (`src/utils/notifications.js`)
    - new `GET /notifications?unread=true&limit=&offset=` (own only): `{ notifications, unread_count, limit, offset, has_more }`, newest first; each has `actor` (name, no email), `post_id`, and `post_kind` (null when the post was deleted)
    - new `POST /notifications/:id/read` → `{ notification_id, unread_count }` (someone else's → 404) and `POST /notifications/read-all` → `{ updated, unread_count: 0 }`
    - Tested (throwaway Postgres, Supabase faked): comments + notifications 17/17; posts API 28/28, users API 21/21, controller 7/7 still pass
- Skill Exchange, part 4 of 5 (interest → accept/decline → cancel). No DB changes (uses the `sql/013` `skill_engagements` table)
    - `POST /skill-exchange/posts/:id/interest` (anyone but the poster): `{ starts_at, ends_at, location?, message? }` → 201 `{ message, engagement }`
        - requests must be open, offers available (409); one pending/accepted response per person per post (409)
        - the time must sit inside one of the post's dates (400) and, for offers, not overlap an accepted booking (409); it must not have started
        - a different `location` only if the post's is flexible or empty (400), otherwise the post's location is used; message ≤ 300 characters; profanity filter
        - the poster gets `skill_interest` (who, which post, time, place, message)
    - `GET /skill-exchange/posts/:id/engagements`: the poster gets every response (pending first), anyone else only their own; `GET /skill-exchange/engagements/:id` (the two people involved or an admin; 403 otherwise)
    - `POST /skill-exchange/engagements/:id/accept` (poster, pending only, time not passed): `{ message? }`
        - request → `closed`, its other pending responses are closed silently; offer → stays `available`, the accepted time is blocked and overlapping pending responses are closed silently
        - **both people get `skill_accepted` with the other's name, NYIT email, time, and place** (plus the poster's message)
    - `POST /skill-exchange/engagements/:id/decline` (poster): `{ message? }`; silent unless there's a message (`skill_declined`)
    - `POST /skill-exchange/engagements/:id/cancel`: accepted → either person cancels, the other gets `skill_cancelled` (with the optional message), a request goes back to `open`; pending → the sender withdraws it silently
    - every change locks the post row (`SELECT … FOR UPDATE`), so two accepts of the same request, or two bookings of the same offer time, can't both succeed
    - `GET /skill-exchange/posts/:id` adds `busy` (an offer's booked times, no names) and `my_engagement` (the viewer's pending/accepted response or null)
    - `DELETE /skill-exchange/posts/:id` now runs in a transaction and tells everyone with an accepted agreement that it's off (`skill_cancelled`)
    - Tested (throwaway Postgres, Supabase faked): agreements 20/20 (incl. both races); posts 28, comments 17, users 21, controller 7 still pass
- Skill Exchange, part 5 of 5 (complete + Kudos + Profile numbers). No DB changes (uses `kudos` and `skill_engagements.kudos_requested_at` from `sql/013`)
    - `POST /skill-exchange/engagements/:id/complete` (poster, accepted only; pending → 409 "Accept it first"): `{ award_kudos? }`
        - request: agreement → `completed`, request → `complete` (leaves the Requests tab); `award_kudos: true` gives the helper Kudos, otherwise the helper is told it was marked complete
        - offer: agreement → `completed`, `kudos_requested_at` set, the other person gets `skill_kudos_request`; `award_kudos` → 400 (on an offer the person helped gives the Kudos); the offer stays `available`
    - `POST /skill-exchange/engagements/:id/kudos` (completed only, once): request → the poster gives it; offer → the person who was helped gives it (403 for anyone else, 409 if already given). The receiver gets a `general` notification "⭐ <name> gave you Kudos"
    - one Kudos per agreement (unique `kudos.engagement_id`; two at once → one 200, one 409); Kudos stay if the post is deleted
    - engagement responses add `kudos_given`
    - new `GET /skill-exchange/summary` (own only): `{ post_count, request_count, offer_count, kudos, recent }` (3 newest posts)
    - Tested (throwaway Postgres, Supabase faked): complete + Kudos + summary 9/9; agreements 20, comments 17, posts 28, users 21, controller 7 still pass
### Frontend
#### Anthony Dominguez
- Skill Exchange, part 2 of 5 (screens). The tab now uses the real API; the hard-coded cards (including teammates' names) are gone
    - `(tabs)/skill-exchange.tsx` (layout from PR #42 kept): **Requests | Offers** switch; search (title, description, extras, tags, poster name; waits 300 ms after typing); the Filter sheet now filters: tags from the premade list or typed (any of them), sort (newest / oldest / soonest date), status, "Only my posts"; active filters show as chips (tap to remove, "Clear all"); pull to refresh, "Load more" (20 at a time), loading / empty / error states (expired session gets its own message); `filterVisble` typo gone
    - post card: poster name, NYIT email, Kudos ⭐, post age, kind and status badges, title, tags, comment count; "Show details" expands the description, extras, and location in place; tapping the title or "Open" opens the post
    - new `skill/[id].tsx` (post screen): everything above plus the dates and the poster's tools: Edit, Available switch (offers), Delete (asks first, inline). Admins can delete any post. Reloads when you come back to it; deleted/missing posts show "Post not found"
    - new `skill/new.tsx` (post form, also edit with `?id=`): Request/Offer switch, title, description (with counters), tags, dates, location + "Flexible location", extras; inline errors; server errors (e.g. profanity) shown on the form. Editing shows the title, location, and dates as locked
    - dates use a calendar: requests pick "Need it by a date" (any time until the end of that day) or specific dates; offers pick specific dates. One time window for all picked dates (or all day), and "Repeat weekly" for up to 15 more weeks. Always campus (New York) time, whatever the phone's time zone; times already past today are left out
    - new components: `skill-cards.tsx`, `tag-picker.tsx` (browse groups, search, add your own; premade list loaded once), `slot-picker.tsx`; new `lib/skill-dates.ts` (campus-time date math), `lib/calendar.ts` (month grid, now shared with the Events calendar)
    - `lib/api.ts`: `skillApi` (tags, list, get, create, update, remove), Skill Exchange types, `SKILL_LIMITS`
    - accessibility: labels and roles on every control, selected/expanded states, 44 px touch targets, badge colours meet WCAG AA
- No new dependencies. Comments, "I can help", notifications, and Kudos come in parts 3–5; Profile's Skill Posts stat is still 0 until part 5
- Tested: `tsc`; web (23 routes) + Android exports; date helpers 36/36 in six phone time zones; new Skill Exchange click-through 22/22 against the real backend + a throwaway Postgres (Supabase faked); navigation 37, auth 27, forgot password 15, Profile 31, API address 7, `pickApiUrl` 21, all passing
- Skill Exchange, part 3 of 5 (comments + notifications)
    - post screen: **Comments** section. Each comment shows name, Kudos, NYIT email, time, and a "Poster" badge on the poster's comments; the poster's replies are indented under the comment. The poster gets "Reply" on other people's comments; authors (and admins) get "Delete" (asks first; deleting a comment removes its replies). The box below says who will be notified; profanity and other server errors show under it. Pull to refresh reloads the comments
    - **Notifications screen now uses the API** (`GET /notifications`): unread items are highlighted with a dot; "Mark all as read"; pull to refresh; "Load more". Tapping one marks it read and opens the post (comments and replies open it scrolled to the comments); if the post was deleted it says so. **The mock club/event notifications are gone** (no backend for them yet)
    - 🔔 on Home, Explore, and Events shows a red unread badge (screen readers: "Notifications, 2 unread"), refreshed when the screen opens; no background polling (shared `NotificationBell` + `state/notifications.tsx`)
    - `lib/api.ts`: `skillCommentsApi`, `notificationsApi`, comment/notification types; `data/mock-data.ts`: mock notifications removed
- Tested: `tsc`; web (23 routes) + Android exports; new two-user comments/notifications click-through 14/14 (real backend + throwaway Postgres); Skill Exchange 22, navigation 37, auth 27, forgot password 15, Profile 31, `pickApiUrl` 21 still pass (the navigation and Profile tests now expect the new Notifications screen)
- Skill Exchange, part 4 of 5 (interest → accept/decline → cancel)
    - post screen: **"🙋 I can help"** on open requests and **"📩 Request this offer"** on available offers (not on your own post). After responding it shows "Waiting for <poster> to reply" or "You're all set with <poster>" with their email; closed/unavailable posts say so. Offers list "Already booked" times
    - new `skill/interest.tsx`: calendar where only days with free time can be picked, free-time chips when a day has several, start/end steppers that stay inside the free time (30-minute steps), place (editable only if the post's location is flexible or empty; otherwise "Meets at …"), optional message, then a **confirm panel** ("This will notify … Send it?") before anything is sent
    - new `skill/engagement/[id].tsx`: the response/agreement. Poster: optional message, Accept / Decline, each confirmed (Decline says it's silent without a message). Responder: "Withdraw my response". Agreed: contact card with the other person's NYIT email, both messages, "Cancel this agreement" with an optional message (confirmed)
    - poster's post screen: **Responses** list (pending first, Kudos, time, place, message) → opens each one
    - Notifications: interest / accepted / declined / cancelled open the agreement screen
    - new `components/month-calendar.tsx` (shared by the post form and the interest screen; the post form's picker now uses it), `lib/skill-dates.ts` `freeWindows()` / `slotDays()`, `engagementsApi` + types in `lib/api.ts`
    - accessibility: the confirm panels' "Go back" was renamed "Not now" (it clashed with the header's back button for screen readers); 44 px targets checked
- Tested: `tsc`; web (25 routes) + Android exports; date helpers 49/49 in six phone time zones; new two-user agreement click-through 15/15 (real backend + throwaway Postgres); Skill Exchange 22, comments 14, navigation 37, auth 27, forgot password 15, Profile 31, `pickApiUrl` 21 still pass
- Skill Exchange, part 5 of 5 (complete + Kudos + Profile numbers)
    - agreement screen, poster of an agreed post: **"Done?"** box. Requests: "Give <helper> Kudos ⭐" switch (on by default) + "✓ Mark complete". Offers: "✓ Mark complete & ask for Kudos". Both confirmed first
    - completed agreements: the person who gives Kudos (request: the poster; offer: the person helped) gets "⭐ Give <name> Kudos" (confirmed); afterwards everyone sees "You gave … Kudos" / "… gave you Kudos"; the poster of an offer sees "Waiting for … to give Kudos"
    - Kudos notifications ("asks for Kudos", "gave you Kudos", "marked it complete") open the agreement
    - poster's Responses list keeps completed agreements (COMPLETED)
    - **Profile**: "Skill Posts" now counts your posts (was always 0), a "⭐ N Kudos (requests and offers fulfilled)" line, and the Skill Exchange section lists your 3 newest posts (kind · status) → opens them; refreshed each time Profile opens (`GET /skill-exchange/summary`)
- Tested: `tsc`; web (25 routes) + Android exports; new two-user complete/Kudos click-through 11/11; Skill Exchange 22, comments 14, agreements 15, navigation 37, auth 27, forgot password 15, Profile 31, `pickApiUrl` 21 still pass
## 2026-10-08
### Backend
#### Anthony Dominguez
- `sql/011` is **already applied to the shared Supabase database** (2026-10-08). Anyone using a different database must run 011 before running this code: login, register, and verify now select `major` and `school_year`
- New migration `sql/011_users_profile_fields.sql` (idempotent): adds `users.major VARCHAR(80)` and `users.school_year VARCHAR(20)`; adds checks `users_school_year_check` (Freshman / Sophomore / Junior / Senior or NULL) and `users_bio_length_check` (bio ≤ 200 characters; `bio` already existed)
- New `GET /users/me` (any signed-in user): `{ user }`, the caller's own row
- New `PATCH /users/me` (any signed-in user, own row only): body has any of `major`, `school_year`, `bio`; omitted fields stay the same, `""`/`null` clears one; returns `{ message, user }`
    - 400 for unknown fields (e.g. `role`, `nyit_email`, `username` can't be changed this way), non-text values, a school year outside the list, major > 80 / bio > 200 characters, an empty body, or a non-object body; 401 without a valid token; 404 if the token has no `users` row
    - values are trimmed; field names come from a fixed list and values are parameterized
- `/auth/register`, `/auth/login`, `/auth/verify` responses: `user` now also has `major`, `school_year`, `bio` (additive; shared column list in `src/utils/userColumns.js`)
- Fixed `requireAuth` (`middleware/auth.js`): it called `normalizeEmail` without importing it, so a valid token with no `users` row crashed into a 500 instead of reaching the route
- Tested against a throwaway Postgres built from `sql/001–011` (010/011 run twice) with Supabase faked: 21/21 (schema + constraints, every validation case, own-row-only updates, SQL-looking input, CORS preflight for PATCH, response time)
#### Ahren Agatep
- Add `POST /clubs/:id/join` for students to join clubs
- Add `DELETE /clubs/:id/join` for students to leave clubs
    - Presidents can't leave their own club
        - PENDING: Add logic to transfer ownership of club so graduating presidents can leave
- Enforced unique club names (not case sensitive) with a lower(name) index
    - Dupes return 409 on create/update
- Aligned the clubs API with the frontend mock data
    - category allow-list
    - `member_count` on `GET /clubs/:id`
    - BIGINT IDs returned as numbers
- Updated `clubsController.js` with category validation
- Still needed to align w/ the frontend:
    - `end_date` and `category` on events
    - `club_id` and `event_id` on notifs
    - `attendee_count` can be computed with a `COUNT`
    - Need to confer with frontend before schema changes 
### Frontend
#### Anthony Dominguez
- Fixed the Profile regression from PR #42 (`ui-login-navigation`, kept in #44): the rewritten Profile and new More tab didn't use the signed-in user, there was no way to sign out, and a teammate's name and personal email were hard-coded
    - `profile.tsx` (layout and edit pop-up from #42/#44 kept):
        - name, `nyit_email`, and role come from `useAuth`; the hard-coded name, email, major, year, and bio are gone
        - the ✎ pop-up now **saves major, school year, and bio to the account** (`PATCH /users/me`): "Saving…" while it waits, errors shown in the pop-up (expired session gets its own message), tapping the selected year again clears it; Profile refreshes from `GET /users/me` when it opens, so edits from another device show up
        - **Sign out** button restored
        - "My Involvement" stats and lists use the shared join/RSVP state: Clubs Joined, Events Going (was a fixed "Events Attended"), Skill Posts (0 until Skill Exchange saves posts); Recent Clubs (newest first) and Upcoming Events (RSVP'd, soonest first) open the club/event; empty lists link to Explore/Events/Skill Exchange
        - every button works: stat cards and "View All" open My Clubs / Events / Skill Exchange; ⚙️ opens a Settings sheet (Notifications, plus Favorites and Themes marked "Coming soon")
        - back arrow falls back to Home when there's no previous screen (deep link, web refresh)
        - accessibility: labels/roles on the back, ⚙️, ✎, ✕, "View All", and year buttons; labelled inputs; 44 px touch targets; section headings; muted grey `#777B8A` → `Brand.textMuted` (`#777B8A` fails WCAG AA contrast on white)
        - "Freshmen" → "Freshman" in the edit pop-up
    - `(tabs)/more.tsx`: signed-in name and email instead of the hard-coded name/major; **Sign out** button; accessibility labels; same contrast fix
    - `(tabs)/_layout.tsx`: tab title typo "Skill Exchnange" → "Skill Exchange"; emoji icons on all five tabs (they showed React Navigation's ▼ placeholder)
- `src/lib/api.ts`: `usersApi.me` / `usersApi.updateMe`, `AuthUser` gains `major` / `school_year` / `bio`, shared `SCHOOL_YEARS` and `PROFILE_LIMITS`; `src/state/auth.tsx`: `updateUser()` replaces the signed-in user and saves it with the session
- No new dependencies; Skill Exchange screen untouched (separate branch)
- Tested: `tsc`, web + Android exports, new Profile click-through 31/31 (stub API), navigation 37, auth 27, forgot password 15, API address 7, `pickApiUrl` 21, all passing
## 2026-10-06
### Frontend
#### Anthony Dominguez
- Fixed "Can't reach the server" on Android emulators and phones: the app defaulted the API to `http://localhost:3000`, which on a device means the device itself
    - New `pickApiUrl()` in `src/lib/api.ts` picks the backend address once at startup:
        - `EXPO_PUBLIC_API_URL` always wins (required for release builds and tunnels)
        - web → the page's host, port 3000
        - phones/emulators in development → the computer running `expo start`, port 3000
        - with `--localhost`: Android emulator → `10.0.2.2`, Android phone on USB → `localhost` (via `adb reverse`, detected with `expo-device`)
    - Tunnel hosts (Expo `--tunnel`, VS Code port forwarding `*.devtunnels.ms`) log a warning asking for `EXPO_PUBLIC_API_URL`; requests to `*.devtunnels.ms` send `X-Tunnel-Skip-AntiPhishing-Page`
    - Development builds log the choice once: `[api] Using <url> (<source>)`
- Separate "Can't reach the server" and "taking too long to respond" errors (`ApiError.code` = `NETWORK` / `TIMEOUT`); development builds include the server address in the message
- Timeouts: 15 s by default, 30 s for register / resend / forgot-password (they wait on Supabase sending email)
- Sign Up timeout now says the account may already exist (check email before retrying); Forgot Password timeout moves on to the code step in case the code still arrives
- New `npm run android:usb` (adb reverse 8081 + 3000, then `expo start --localhost --android`): Android phones over USB work on Windows "Public" networks and campus Wi-Fi
- `.env.example` no longer sets a value and explains when to set `EXPO_PUBLIC_API_URL` (deployed builds, tunnels, backend elsewhere)
    - **if you copied the old `.env.example` to `.env.local`, delete its `EXPO_PUBLIC_API_URL=http://localhost:3000` line** and restart with `npx expo start --clear`
- No API, DB, or backend changes; no new dependencies
- Tested: `tsc`, web + Android exports, `pickApiUrl` unit tests 21/21, web click-throughs against a stub API (auth 27, forgot password 15, navigation 37, address/timeouts 7, all passing); not yet run on a physical phone or emulator
## 2026-10-02
### Backend
#### Anthony Dominguez
- Added `POST /auth/resend` (re-sends the signup confirmation email)
- Added `POST /auth/forgot-password` and `POST /auth/reset-password` (6-digit code from email → new password; signs the account out on all devices)
    - **needs `{{ .Token }}` in the Supabase "Reset Password" email template** (Authentication → Email Templates)
- `POST /auth/register` now checks the email/username are free before creating the Supabase account (no more orphaned Supabase accounts)
- JSON error handler in `app.js`: malformed JSON / oversized bodies / unhandled errors return JSON instead of an HTML stack trace
- Added `sql/010_users_supabase_auth.sql` so a fresh DB built from 001–010 matches the live `users` table (no-op on the live DB)
### Frontend
#### Anthony Dominguez
- Login, Sign Up, Verification, and new Forgot Password screens call the auth API; session saved with `expo-secure-store`; route guard
## 2026-09-30
### Backend
#### Ahren Agatep
- Temporarily disabled NYIT-only email restriction (regex + DB constraint) to allow testing with any email address, since our sending domain isn't yet trusted by NYIT's mail servers
    - to be re-enabled later (possibly)
## 2026-09-28
### Backend
#### Ahren Agatep
- Fixed `supabase.js` to read SUPABASE_URL/SUPABASE_ANON_KEY from .env instead of hardcoded placeholders
- Added `auth_user_id` column to `users` table, linking Supabase Auth accounts to local profiles by ID instead of matching email strings
- Dropped unused local `password` column (Supabase Auth handles credentials)
- Verified register → verify → login flow end-to-end via Postman
- Merged fixes into → `auth` → `main`

## 2026-09-26
### Backend
#### Ahren Agatep
- Reviewed teammate's auth implementation (Supabase Auth-backed register/login/verify, JWT-style middleware, role check)
- Flagged three open issues for next standup (see [PR comment](https://github.com/ahrenagatep/nyit-club-center/pull/35))
- Built `/clubs` routes and controller (`src/routes/clubs.js`, `src/controllers/clubsController.js`):
    - `GET /clubs` - public, list/search/filter clubs by name or category
    - `GET /clubs/:id` - public, fetch a single club
    - `POST /clubs` - moderator/admin only, create a club
    - `PUT /clubs/:id` - moderator/admin only, update a club
    - `DELETE /clubs/:id` - admin only, delete a club
- Created temporary mock auth middleware (`src/middleware/mockAuth.js`) to test clubs routes independently, since real auth isn't merged to `main` yet (to be removed once the real auth branch is fixed and merged)
- Verified full CRUD + role protection end-to-end via Postman
#### Anson Chen
- Added email/password auth through Supabase Auth (can definitely be improved)
    - POST /auth/register : NYIT-email-only signup (`@nyit.edu`), creates a Supabase Auth user and a matching `users` profile row
    - POST /auth/login : sign-in via `signInWithPassword`, returns a Supabase access/refresh token session
    - POST /auth/verify : confirms the signup email using the OTP/token from the confirmation message (`verifyOtp`, type `signup`)
- Wired JWT-style protection to the Supabase access token (`Authorization: Bearer ...`) plus a Student/Moderator/Admin role check middleware
- Placeholders in `src/config/supabase.js`: `SUPABASE_URL`, `SUPABASE_ANON_KEY`

## 2026-09-21
### Backend
#### Ahren Agatep
- Set up PostgreSQL connection pool (src/config/db.js) using pg + DATABASE_URL
    - hit an ENOTFOUND error on the direct connection string due to IPv6-only DNS resolution on local network; switched to Supabase's pooled connection string (port 6543) to resolve
- Scaffolded Express app (src/app.js) and entry point (src/server.js)
- Added GET /health route to verify Express -> pg -> Supabase connection end-to-end
- Created src/routes, src/controllers, src/middleware, src/utils folders for auth work

## 2026-09-17
### Backend
#### Ahren Agatep
- Added .sql files for tables (9 total, still need to run, in order due to foreign key dependencies)
    - 001_create_users.sql : core user accounts, NYIT-email-only via CHECK constraint, role (student/moderator/admin)
    - 002_create_clubs.sql : club info, references users(president_id)
    - 003_create_memberships.sql : junction table linking users <-> clubs, tracks role/status per member
    - 004_create_events.sql : event info, references clubs(club_id)
    - 005_create_attendance.sql : junction table linking users <-> events, tracks registration/check-in status
    - 006_create_club_messages.sql : club group chat messages
    - 007_create_direct_messages.sql : one-on-one private messages between users
    - 008_create_favorites.sql : junction table for users' saved/favorited clubs
    - 009_create_notifications.sql : push notification records per user
- Used `BIGINT GENERATED ALWAYS AS IDENTITY` for all primary keys instead of `SERIAL` (current Postgres/Supabase best practice, avoids sequence ownership quirks)
- Added CHECK constraints to enforce enums at the DB level (role, membership status, attendance status, notification type) , matches server-side role enforcement requirement
- Added indexes on frequently-queried foreign key columns (e.g. `idx_memberships_club_id`, `idx_attendance_event_id`, `idx_users_role`) to speed up lookups without changing how queries are written

## 2026-09-16
### Backend
#### Ahren Agatep
- Initialized /backend and installed core dependencies
    - express : web framework and router
    - pg : PostgreSQL database client
    - dotenv : environment variables loader
    - bcrypt : password hashing utility
    - jsonwebtoken : secure user session token generator
    - cors : Cross-Origin Request manager
    - nodemon : auto-restarts your server on file changes
