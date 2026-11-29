// CRUD + browsing for clubs
// GET routes are public (for browsing)
// POST needs requireAuth only (any student can create clubs)
// PUT/DELETE require auth + officer/president/admin role

const pool = require('../config/db');
const { containsProfanity } = require('../utils/profanity');

const CATEGORIES = ['Academic', 'Sports', 'Arts', 'Tech', 'Social']; // from mock-data.ts CATEGORIES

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

    const result = await client.query(
      `INSERT INTO clubs (president_id, name, description, category)
       VALUES ($1, $2, $3, $4)
       RETURNING club_id, president_id, name, description, category, created_at`,
      [president_id, String(name).trim(), String(description).trim(), chosenCategory]
    );

    const club = result.rows[0];

    // add the creator as the president in the memberships table
    await client.query(
      `INSERT INTO memberships (user_id, club_id, role, status)
       VALUES ($1, $2, 'president', 'active')`,
      [president_id, club.club_id]
    );

    await client.query('COMMIT');
    res.status(201).json(result.rows[0]);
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
    await client.query('UPDATE memberships SET role = $1 WHERE user_id = $2 AND club_id = $3', ['officer', club.president_id, club_id]);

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
async function createAnnouncement(req, res) {
  const { id: club_id } = req.params;
  const { title, content } = req.body || {};

  const { error, cleanTitle, cleanContent } = checkAnnouncementText(title, content);
  if (error) {
    return res.status(400).json({ error });
  }

  try {
    const club = await pool.query('SELECT club_id FROM clubs WHERE club_id = $1', [club_id]);
    if (!club.rows[0]) {
      return res.status(404).json({ error: 'Club not found' });
    }

    const result = await pool.query(
      `INSERT INTO announcements (user_id, club_id, title, content)
       VALUES ($1, $2, $3, $4)
       RETURNING announcement_id, user_id, club_id, title, content, sent_at`,
      [req.user.user_id, club_id, cleanTitle, cleanContent]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to post announcement' });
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

module.exports = { listClubs, getClub, createClub, updateClub, deleteClub, joinClub, leaveClub, transferOwnership,
  createAnnouncement, listAnnouncements, updateAnnouncement, deleteAnnouncement,
  sendClubMessage, listClubMessages };