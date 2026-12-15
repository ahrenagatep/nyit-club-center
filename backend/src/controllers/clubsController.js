// CRUD + browsing for clubs
// GET routes are public (for browsing)
// POST needs requireAuth only (any student can create clubs)
// PUT/DELETE require auth + officer/president/admin role

const pool = require('../config/db');
const { containsProfanity } = require('../utils/profanity');
const { notifyClubMembers, snippet } = require('../utils/notifications');

const CATEGORIES = ['Academic', 'Sports', 'Arts', 'Tech', 'Social']; // same list as the app's CATEGORIES (frontend/src/lib/clubs.ts)

function missingFields(body, fields) {
  return fields.filter((field) => {
    const value = body[field];
    return value === undefined || value === null || String(value).trim() === '';
  });
}

// case insensitive match for club categories , null if not recognized
function normalizeCategory(value) {
  const wanted = String(value).trim().toLowerCase();
  return CATEGORIES.find((c) => c.toLowerCase() === wanted) || null;
}

// GET /clubs?search=...&category=...
// Browse/search all clubs, optionally filtered by category or a text search on name.
async function listClubs(req, res) {
  const { search, category } = req.query;

  const conditions = [];
  const values = [];

  if (search) {
    values.push(`%${search}%`);
    conditions.push(`(c.name ILIKE $${values.length} OR c.description ILIKE $${values.length})`);
  }

  if (category) {
    values.push(category);
    conditions.push(`c.category = $${values.length}`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const result = await pool.query(
      `SELECT c.club_id, c.president_id, c.name, c.description, c.category, c.created_at,
              COUNT(m.user_id)::int AS member_count
       FROM clubs c
       LEFT JOIN memberships m ON m.club_id = c.club_id
       ${whereClause}
       GROUP BY c.club_id
       ORDER BY c.created_at DESC`,
      values
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch clubs' });
  }
}

// GET /clubs/:id
// now includes member count
async function getClub(req, res) {
  const { id } = req.params;

  try {
    const result = await pool.query(
      `SELECT c.club_id, c.president_id, c.name, c.description, c.category, c.created_at,
              COUNT(m.user_id)::int AS member_count
       FROM clubs c
       LEFT JOIN memberships m ON m.club_id = c.club_id
       WHERE c.club_id = $1
       GROUP BY c.club_id`,
      [id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Club not found' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch club' });
  }
}

async function listClubMembers(req, res) {
  const clubId = Number(req.params.id);
  if (!Number.isInteger(clubId) || clubId <= 0) {
    return res.status(400).json({ error: 'Invalid club ID' });
  }

  try {
    const result = await pool.query(
      `SELECT u.user_id::int AS user_id, u.username, u.first_name, u.last_name, u.profile_image, m.role, m.joined_at
       FROM memberships m
       JOIN users u ON u.user_id = m.user_id
       WHERE m.club_id = $1 AND m.status = 'active'
       ORDER BY (m.role = 'president') DESC, u.first_name ASC, u.last_name ASC`,
      [clubId]
    );
    res.json({ members: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch club members' });
  }
}

// inserts the club AND makes presidentId its president in memberships.
// used by createClub and approveClubRequest, so both create clubs the same way.
async function insertClubWithPresident(client, presidentId, name, description, category) {
  const result = await client.query(
    `INSERT INTO clubs (president_id, name, description, category)
     VALUES ($1, $2, $3, $4)
     RETURNING club_id, president_id, name, description, category, created_at`,
    [presidentId, name, description, category]
  );

  const club = result.rows[0];

  // add the creator as the president in the memberships table
  await client.query(
    `INSERT INTO memberships (user_id, club_id, role, status)
     VALUES ($1, $2, 'president', 'active')`,
    [presidentId, club.club_id]
  );

  return club;
}

// POST /clubs
// Requires requireAuth , any student can create a club -> becomes the president of club
async function createClub(req, res) {
  const required = ['name', 'description', 'category'];
  const missing = missingFields(req.body || {}, required);

  if (missing.length) {
    return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` });
  }

  const { name, description, category } = req.body;

  const chosenCategory = normalizeCategory(category);
  if (!chosenCategory) {
    return res.status(400).json({ error: `Invalid category, must be one of: ${CATEGORIES.join(', ')}` });
  }

  const president_id = req.user.user_id; // the creator becomes the club's president
  const client = await pool.connect(); // dedicated connection for this transaction

  try {
    await client.query('BEGIN');

    const club = await insertClubWithPresident(
      client, president_id, String(name).trim(), String(description).trim(), chosenCategory
    );

    await client.query('COMMIT');
    res.status(201).json(club);
  } catch (err) {
    await client.query('ROLLBACK');

    if (err.code === '23505') { // unique violation aka same club name
      return res.status(409).json({ error: 'A club with that name already exists!' });
    }

    console.error(err);
    res.status(500).json({ error: 'Failed to create club' });
  } finally {
    client.release();
  }
}

// PUT /clubs/:id
// Requires requireAuth + requireRole('officer', 'president', 'admin') in the route.
async function updateClub(req, res) {
  const { id } = req.params;
  const { name, description, category } = req.body;

  // validate required fields
  if (name !== undefined && !String(name).trim()) {
    return res.status(400).json({ error: 'Name cannot be empty' });
  }

  if (description !== undefined && !String(description).trim()) {
    return res.status(400).json({ error: 'Description cannot be empty' });
  }

  let chosenCategory = null;
  if (category !== undefined) {
    chosenCategory = normalizeCategory(category);
    if (!chosenCategory) {
      return res.status(400).json({ error: `Invalid category, must be one of: ${CATEGORIES.join(', ')}` });
    }
  }

  try {
    const existing = await pool.query('SELECT club_id FROM clubs WHERE club_id = $1', [id]);

    if (!existing.rows[0]) {
      return res.status(404).json({ error: 'Club not found' });
    }

    const result = await pool.query(
      `UPDATE clubs
       SET name = COALESCE($1, name),
           description = COALESCE($2, description),
           category = COALESCE($3, category)
       WHERE club_id = $4
       RETURNING club_id, president_id, name, description, category, created_at`,
      [
        name !== undefined ? String(name).trim() : null,
        description !== undefined ? String(description).trim() : null,
        chosenCategory,
        id,
      ]
    );

    res.json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') { // same name violation like in createClub
      return res.status(409).json({ error: 'A club with that name already exists!' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to update club' });
  }
}

// DELETE /clubs/:id
// requires requireAuth + requireRole('admin', 'president') in the route.
async function deleteClub(req, res) {
  const { id } = req.params;

  try {
    const result = await pool.query('DELETE FROM clubs WHERE club_id = $1 RETURNING club_id', [id]);

    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Club not found' });
    }

    res.json({ message: 'Club deleted', club_id: result.rows[0].club_id });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete club' });
  }
}

// TRANSFER OWNERSHIP OF CLUB

// POST /clubs/:id/transfer
// requires requireAuth + requireRole('president', 'admin') in the route.
// req.body: { new_president_id } -> 200 { message }, 400 bad id / not an active member, 404 club not found
async function transferOwnership(req, res) {
  const { id: club_id } = req.params;
  const clubResult = await pool.query('SELECT president_id FROM clubs WHERE club_id = $1', [club_id]);
  const club = clubResult.rows[0]; // undefined if no such club

  // check if the club exists
  if (!club) {
    return res.status(404).json({ error: 'Club not found' });
  }

  // check if the new president ID is provided in req.body
  const { new_president_id } = req.body || {};
  if (!new_president_id) {
    return res.status(400).json({ error: 'New president ID is required' });
  }

  // check if the new president ID is a valid integer, rejects non-integer values like strings, floats, etc.
  const new_id = Number(new_president_id);
  if (Number.isInteger(new_id) === false) {
    return res.status(400).json({ error: 'Invalid president ID' });
  }

  // check if the new president is the same as the current president , transferring would do nothing
  if (new_id === club.president_id) {
    return res.status(400).json({ error: 'User is already the president' });
  }

  // check if the new president is an active member of the club
  const membershipResult = await pool.query("SELECT status FROM memberships WHERE user_id = $1 AND club_id = $2 AND status = 'active'", [new_id, club_id]);
  const membership = membershipResult.rows[0];
  if (!membership) {
    return res.status(400).json({ error: 'The new president must be an active member of the club' });
  }

  const client = await pool.connect();

  try {
    // transaction: the three updates succeed together or not at all, so the club never ends up with two presidents or none
    await client.query('BEGIN');

    // update the club's president_id
    await client.query('UPDATE clubs SET president_id = $1 WHERE club_id = $2', [new_id, club_id]);

    // update the old president's role to officer (could be anything, but it's set to officer for now)
    await client.query('UPDATE memberships SET role = $1 WHERE user_id = $2 AND club_id = $3', ['member', club.president_id, club_id]);

    // update the new president's role to president
    await client.query('UPDATE memberships SET role = $1 WHERE user_id = $2 AND club_id = $3', ['president', new_id, club_id]);

    await client.query('COMMIT');
    res.status(200).json({ message: 'Ownership transferred successfully' });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
    res.status(500).json({ error: 'Failed to transfer ownership' });
  } finally {
    client.release();
  }
}

// ENDPOINTS FOR JOINING / LEAVING CLUBS

// POST /clubs/:id/join
// requires requireAuth, any logged-in user can join
// joins are instantly status set to active for now.
async function joinClub(req, res) {
  const { id } = req.params;
  const user_id = req.user.user_id;

  try {
    const club = await pool.query('SELECT club_id FROM clubs WHERE club_id = $1', [id]);

    if (!club.rows[0]) {
      return res.status(404).json({ error: 'Club not found' });
    }

    const result = await pool.query(
      `INSERT INTO memberships (user_id, club_id, role, status)
       VALUES ($1, $2, 'member', 'active')
       RETURNING user_id, club_id, role, status, joined_at`,
      [user_id, id]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') { // composite PK already exists
      return res.status(409).json({ error: 'You are already a member of this club' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to join club' });
  }
}

// DELETE /clubs/:id/join
// requires requireAuth anyone can leave clubs (except the president)
// removes the caller's own membership
async function leaveClub(req, res) {
  const { id } = req.params;
  const user_id = req.user.user_id;

  try {
    const membership = await pool.query(
      'SELECT role FROM memberships WHERE user_id = $1 AND club_id = $2',
      [user_id, id]
    );

    if (!membership.rows[0]) {
      return res.status(404).json({ error: 'You are not a member of this club' });
    }

    if (membership.rows[0].role === 'president') {
      return res.status(403).json({ error: 'The president cannot leave their club' }); // the president must transfer ownership first (POST /clubs/:id/transfer), then they can leave
    }

    await pool.query(
      'DELETE FROM memberships WHERE user_id = $1 AND club_id = $2',
      [user_id, id]
    );

    res.json({ message: 'Left club', club_id: Number(id) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to leave club' });
  }
}

// ENDPOINTS FOR CLUB ANNOUNCEMENTS

const TITLE_MAX = 200; // same as varchar(200) in 015_create_announcements.sql
const CONTENT_MAX = 5000;

// shared by create & edit, same rules for both
// returns { error } if something is wrong, otherwise { cleanTitle, cleanContent }
function checkAnnouncementText(title, content) {
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanContent = typeof content === 'string' ? content.trim() : '';

  if (!cleanTitle || !cleanContent) {
    return { error: 'title and content are required' };
  }
  if (cleanTitle.length > TITLE_MAX) {
    return { error: `title must be ${TITLE_MAX} characters or less` };
  }
  if (cleanContent.length > CONTENT_MAX) {
    return { error: `content must be ${CONTENT_MAX} characters or less` };
  }
  if (containsProfanity(cleanTitle) || containsProfanity(cleanContent)) {
    return { error: 'Announcement contains inappropriate language' };
  }
  return { cleanTitle, cleanContent };
}

// POST /clubs/:id/announcements
// requires requireAuth + requireProfile + requireRole('officer', 'president', 'admin') in the route
// req.body: { title, content } -> 201 the new announcement, 400 bad input, 404 club not found
// also notifies the club's active members (not the poster), in the same transaction
async function createAnnouncement(req, res) {
  const { id: club_id } = req.params;
  const { title, content } = req.body || {};

  const { error, cleanTitle, cleanContent } = checkAnnouncementText(title, content);
  if (error) {
    return res.status(400).json({ error });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const club = await client.query('SELECT club_id, name FROM clubs WHERE club_id = $1', [club_id]);
    if (!club.rows[0]) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Club not found' });
    }

    const result = await client.query(
      `INSERT INTO announcements (user_id, club_id, title, content)
       VALUES ($1, $2, $3, $4)
       RETURNING announcement_id, user_id, club_id, title, content, sent_at`,
      [req.user.user_id, club_id, cleanTitle, cleanContent]
    );

    await notifyClubMembers(client, {
      clubId: club.rows[0].club_id,
      actorId: req.user.user_id,
      type: 'announcement',
      title: `${club.rows[0].name}: ${cleanTitle}`,
      message: snippet(cleanContent, 140),
      announcementId: result.rows[0].announcement_id,
    });
    await client.query('COMMIT');

    res.status(201).json(result.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    console.error(err);
    res.status(500).json({ error: 'Failed to post announcement' });
  } finally {
    client.release();
  }
}

// GET /clubs/:id/announcements
// public like the other club GET routes, newest first, includes the poster's name
async function listAnnouncements(req, res) {
  const { id: club_id } = req.params;

  try {
    const club = await pool.query('SELECT club_id FROM clubs WHERE club_id = $1', [club_id]);
    if (!club.rows[0]) {
      return res.status(404).json({ error: 'Club not found' });
    }

    const result = await pool.query(
      `SELECT a.announcement_id, a.user_id, a.club_id, a.title, a.content, a.sent_at,
              u.username, u.first_name, u.last_name
       FROM announcements a
       LEFT JOIN users u ON u.user_id = a.user_id
       WHERE a.club_id = $1
       ORDER BY a.sent_at DESC, a.announcement_id DESC`,
      [club_id]
    );

    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
}

// PUT /clubs/:id/announcements/:announcementId
// Any officer / president of THIS club (or an admin) can edit
// req.body: { title, content } (send both, like a PUT) -> 200 updated announcement, 400 bad input, 404 not found
async function updateAnnouncement(req, res) {
  const { id: club_id, announcementId } = req.params;
  const { title, content } = req.body || {};

  const { error, cleanTitle, cleanContent } = checkAnnouncementText(title, content);
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    // matching on club_id too means you can't edit another club's announcement
    // by putting your own club's id in the URL
    const result = await pool.query(
      `UPDATE announcements
       SET title = $1, content = $2
       WHERE announcement_id = $3 AND club_id = $4
       RETURNING announcement_id, user_id, club_id, title, content, sent_at`,
      [cleanTitle, cleanContent, announcementId, club_id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Announcement not found in this club' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update announcement' });
  }
}

// DELETE /clubs/:id/announcements/:announcementId
// same middleware as POST -> 200 { message, announcement_id }, 404 not found
async function deleteAnnouncement(req, res) {
  const { id: club_id, announcementId } = req.params;

  try {
    const result = await pool.query(
      `DELETE FROM announcements
       WHERE announcement_id = $1 AND club_id = $2
       RETURNING announcement_id`,
      [announcementId, club_id]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Announcement not found in this club' });
    }

    res.json({ message: 'Announcement deleted', announcement_id: Number(announcementId) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to delete announcement' });
  }
}

// ENDPOINTS FOR CLUB GROUP CHAT

const MESSAGE_MAX = 2000; // same limit as DMs

// POST /clubs/:id/messages
// requires requireAuth + requireProfile + requireRole('member', 'officer', 'president', 'admin') in the route
// req.body: { content } -> 201 the new message, 400 bad input, 404 club not found
async function sendClubMessage(req, res) {
  const { id: club_id } = req.params;
  const { content } = req.body || {};

  const text = typeof content === 'string' ? content.trim() : '';
  if (!text) {
    return res.status(400).json({ error: 'content is required' });
  }
  if (text.length > MESSAGE_MAX) {
    return res.status(400).json({ error: `content must be ${MESSAGE_MAX} characters or less` });
  }
  if (containsProfanity(text)) {
    return res.status(400).json({ error: 'Message contains inappropriate language' });
  }

  try {
    const club = await pool.query('SELECT club_id FROM clubs WHERE club_id = $1', [club_id]);
    if (!club.rows[0]) {
      return res.status(404).json({ error: 'Club not found' });
    }

    const result = await pool.query(
      `INSERT INTO club_messages (club_id, sender_id, content)
       VALUES ($1, $2, $3)
       RETURNING message_id::int AS message_id, club_id::int AS club_id,
                 sender_id::int AS sender_id, content, sent_at`,
      [club_id, req.user.user_id, text]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to send message' });
  }
}

// GET /clubs/:id/messages
// same middleware as POST, only club members (or admins) can read the chat
// -> { messages } oldest first, includes sender's name and profile
async function listClubMessages(req, res) {
  const { id: club_id } = req.params;

  try {
    const club = await pool.query('SELECT club_id FROM clubs WHERE club_id = $1', [club_id]);
    if (!club.rows[0]) {
      return res.status(404).json({ error: 'Club not found' });
    }

    const result = await pool.query(
      `SELECT m.message_id::int AS message_id, m.club_id::int AS club_id,
              m.sender_id::int AS sender_id, m.content, m.sent_at,
              u.username, u.first_name, u.last_name, u.profile_image
       FROM club_messages m
       LEFT JOIN users u ON u.user_id = m.sender_id
       WHERE m.club_id = $1
       ORDER BY m.sent_at ASC, m.message_id ASC`,
      [club_id]
    );

    res.json({ messages: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to load messages' });
  }
}

// ENDPOINTS FOR CLUB REQUESTS (student asks -> admin approves / denies)

const CLUB_NAME_MAX = 150;

// true if value is a whole number like 7 or "7" (not "abc" or 1.5)
function isWholeNumber(value) {
  return Number.isInteger(Number(value)) && String(value).trim() !== '';
}

// POST /clubs/requests
// requires requireAuth + requireProfile in the route, any student can ask
// req.body: { name, description, category } -> 201 the new request, 400 bad input, 409 name taken
async function submitClubRequest(req, res) {
  const missing = missingFields(req.body || {}, ['name', 'description', 'category']);
  if (missing.length) {
    return res.status(400).json({ error: `Missing fields: ${missing.join(', ')}` });
  }

  const name = String(req.body.name).trim();
  const description = String(req.body.description).trim();

  const chosenCategory = normalizeCategory(req.body.category);
  if (!chosenCategory) {
    return res.status(400).json({ error: `Invalid category, must be one of: ${CATEGORIES.join(', ')}` });
  }
  if (name.length > CLUB_NAME_MAX) {
    return res.status(400).json({ error: `name must be ${CLUB_NAME_MAX} characters or less` });
  }
  if (containsProfanity(name) || containsProfanity(description)) {
    return res.status(400).json({ error: 'Request contains inappropriate language' });
  }

  try {
    // no point asking for a club that already exists
    const existing = await pool.query('SELECT club_id FROM clubs WHERE lower(name) = lower($1)', [name]);
    if (existing.rows[0]) {
      return res.status(409).json({ error: 'A club with that name already exists!' });
    }

    const result = await pool.query(
      `INSERT INTO club_requests (requester_id, name, description, category)
       VALUES ($1, $2, $3, $4)
       RETURNING request_id, requester_id, name, description, category, created_at`,
      [req.user.user_id, name, description, chosenCategory]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    if (err.code === '23505') { // someone already has a waiting request with this name
      return res.status(409).json({ error: 'A request for a club with that name is already waiting for review' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to send club request' });
  }
}

// GET /clubs/requests
// admin only (requireRole('admin') in the route) -> waiting requests, oldest first, with who asked
async function listClubRequests(req, res) {
  try {
    const result = await pool.query(
      `SELECT r.request_id, r.requester_id, r.name, r.description, r.category, r.created_at,
              u.first_name AS requester_first_name, u.last_name AS requester_last_name,
              u.username AS requester_username, u.nyit_email AS requester_email
       FROM club_requests r
       LEFT JOIN users u ON u.user_id = r.requester_id
       ORDER BY r.created_at ASC, r.request_id ASC`
    );

    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch club requests' });
  }
}

// POST /clubs/requests/:requestId/approve
// admin only -> creates the club (requester becomes president) and removes the request
// -> 201 the new club, 400 bad id, 404 request not found, 409 club name taken
async function approveClubRequest(req, res) {
  const { requestId } = req.params;
  if (!isWholeNumber(requestId)) {
    return res.status(400).json({ error: 'Invalid request id' });
  }

  const client = await pool.connect();

  try {
    // transaction: create the club + delete the request together, or neither happens
    await client.query('BEGIN');

    // FOR UPDATE locks the row so two admins clicking approve at once can't make two clubs
    const found = await client.query(
      'SELECT requester_id, name, description, category FROM club_requests WHERE request_id = $1 FOR UPDATE',
      [requestId]
    );
    const request = found.rows[0];

    if (!request) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Club request not found' });
    }

    // same code POST /clubs uses, so an approved club looks just like a normally created one
    const club = await insertClubWithPresident(
      client, request.requester_id, request.name, request.description, request.category
    );

    await client.query('DELETE FROM club_requests WHERE request_id = $1', [requestId]);

    await client.query('COMMIT');
    res.status(201).json({ message: 'Club request approved', club });
  } catch (err) {
    await client.query('ROLLBACK');

    if (err.code === '23505') { // a club with this name was made after the request was sent
      return res.status(409).json({ error: 'A club with that name already exists! Deny this request instead.' });
    }
    console.error(err);
    res.status(500).json({ error: 'Failed to approve club request' });
  } finally {
    client.release();
  }
}

// DELETE /clubs/requests/:requestId
// admin only, "deny" -> deletes the request -> 200 { message, request_id }, 400 bad id, 404 not found
async function denyClubRequest(req, res) {
  const { requestId } = req.params;
  if (!isWholeNumber(requestId)) {
    return res.status(400).json({ error: 'Invalid request id' });
  }

  try {
    const result = await pool.query(
      'DELETE FROM club_requests WHERE request_id = $1 RETURNING request_id',
      [requestId]
    );

    if (!result.rows[0]) {
      return res.status(404).json({ error: 'Club request not found' });
    }

    res.json({ message: 'Club request denied', request_id: Number(requestId) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to deny club request' });
  }
}

module.exports = { listClubs, getClub, createClub, updateClub, deleteClub, joinClub, leaveClub, transferOwnership,
  createAnnouncement, listAnnouncements, updateAnnouncement, deleteAnnouncement,
  sendClubMessage, listClubMessages,
  submitClubRequest, listClubRequests, approveClubRequest, denyClubRequest, listClubMembers };