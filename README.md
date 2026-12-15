<div align="center">

# NYIT Club Center

<img src="frontend/assets/images/logo.svg" alt="NYIT Club Center logo" width="140" />

**Find your people. Join a club. Share what you know.**

The all-in-one campus app for NYIT students: discover clubs, never miss an event, chat with your community, and trade skills with classmates.

`Expo` · `React Native` · `TypeScript` · `Node.js` · `Express` · `Supabase`

</div>

---

## Why we built it

Campus life is scattered across group chats, flyers and word of mouth. Students miss events, new clubs are hard to start, and there's no easy way to find someone who can help with a skill you're trying to learn.

NYIT Club Center puts it all in one place, on your phone, and keeps it limited to NYIT students.

## What you can do

### Discover clubs
Browse and search every club on campus, filter by category (Academic, Sports, Arts, Tech, Social), and join or leave in a tap. See who's in each club on its member list.

### Start a club
Have an idea for a new club? Submit a request and an admin reviews it. Once approved, you're automatically the president.

### Never miss an event
Browse upcoming events, RSVP, and see your own schedule. Club leaders can create, edit and cancel events right from the club page, and members are notified when something new is posted or changes.

### Stay in the loop
Club leaders post announcements that reach every member. Notifications collect new events, announcements, event changes and cancellations, and skill-exchange activity in one inbox.

### Talk to your community
Every club has its own group chat. Message other students directly, and find them with student search.

### Trade skills
Offer a skill, ask for help with one, comment, reply and show interest. The skill exchange connects students who want to learn with students who can teach.

### Run your club
Presidents and officers manage club details, events and announcements. Presidents can hand the club to someone else with a built-in presidency transfer.

### Make it yours
Add a profile picture, major, school year and bio. Switch between light and dark themes.

## Built for NYIT

- **NYIT-only sign-up:** accounts require an NYIT email address and email verification.
- **Roles that matter:** student, club member, officer, president and admin, all enforced on the server, not just hidden in the app.
- **Safe by default:** profanity filtering on posts and messages, and image uploads checked server-side.

## Under the hood

| | |
|---|---|
| **App** | Expo SDK 57 · React Native · Expo Router · TypeScript. One codebase for iOS, Android and web. |
| **API** | Node.js 20+ · Express 5 · raw SQL with `pg` (no ORM). |
| **Data** | Supabase: Postgres, Auth and Storage. 17 tables, 18 numbered migrations. |

The app only ever talks to our Express API, and the API talks to Supabase.

## Run it locally

You need Node.js 20+ and a Supabase project.

**1. Database:** in the Supabase SQL editor, run every file in `backend/sql/` in order (`001` to `018`). Create a public Storage bucket called `avatars` (2 MB, JPEG and PNG) where each signed-in user can write to their own folder.

**2. Backend**
```bash
cd backend
npm install
cp .env.example .env    # add DATABASE_URL, SUPABASE_URL, SUPABASE_ANON_KEY
npm run dev             # http://localhost:3000/health
```

**3. App**
```bash
cd frontend
npm install
npx expo start          # w = web, a = Android, i = iOS
```

The app finds the backend on port 3000 by itself. To point it elsewhere, set `EXPO_PUBLIC_API_URL` in `frontend/.env.local` and restart with `npx expo start --clear`.

On Windows, double-click `start-dev.bat` to start the backend and the app from a menu.

## Project structure

```
backend/    Express API: routes, controllers, middleware, SQL migrations
frontend/   Expo app: screens (src/app), components, API client (src/lib), state
start-dev.bat   one-click local dev on Windows
CHANGELOG.md    every API change, with request and response examples
```

## The team

| | |
|---|---|
| **Ahren Agatep** | Backend and database lead, frontend integration |
| **Anson Chen** | Backend, authentication, Scrum Master |
| **Yousha Raiyou** | Frontend, UI/UX, admin page |
| **Yoltic Salgado** | Theme and icons |
| **Anthony Dominguez** | Events, skill exchange and notifications, announcements UI, direct-message layout |

Built as an NYIT senior project, Fall 2026.
