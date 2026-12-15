// src/app.js
// defines Express application, sets up middleware, and defines a health check route that queries the database for the current time to verify connectivity

const express = require('express');
const cors = require('cors');
const pool = require('./config/db'); // shared connection pool from db.js for executing queries
const authRoutes = require('./routes/auth');
const clubsRoutes = require('./routes/clubs');
const usersRoutes = require('./routes/users');
const skillExchangeRoutes = require('./routes/skillExchange');
const notificationsRoutes = require('./routes/notifications');
const membershipsRoutes = require('./routes/memberships');
const directMessagesRoutes = require('./routes/directMessages');
const eventsRoutes = require('./routes/events');
const clubEventsRoutes = require('./routes/clubEvents');
const myEventsRoutes = require('./routes/myEvents');
const path = require('path'); 

const app = express();

app.use(cors());            // allows frontend to make requests to this API from different origin (cross-origin requests)
app.use(express.json());    // parses incoming JSON requests and puts into in req.body

app.use((req, res, next) => {
  res.on('finish', () => console.log(req.method, req.originalUrl, res.statusCode, req.headers['content-type'] || '-'));
  next();
});

app.use('/auth', authRoutes);
app.use('/clubs/:id/events', clubEventsRoutes); // before /clubs: club event management lives in its own router
app.use('/clubs', clubsRoutes);
app.use('/users/me/memberships', membershipsRoutes);
app.use('/users/me/events', myEventsRoutes); // before /users, like memberships
app.use('/users', usersRoutes);
app.use('/skill-exchange', skillExchangeRoutes);
app.use('/notifications', notificationsRoutes);
app.use('/direct-messages', directMessagesRoutes);
app.use('/events', eventsRoutes); // browse events (public) + RSVP

app.get('/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({ status: 'ok', dbTime: result.rows[0].now });
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: 'error', message: 'Database connection failed' });
  }
});

app.get('/verified', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/verified.html'));
});

// error handler (must stay last): answers malformed JSON and any unhandled error
// with a JSON error instead of Express's default HTML page, which includes a
// stack trace and server file paths
app.use((err, req, res, next) => {
  if (res.headersSent) {
    return next(err);
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body must be valid JSON' });
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large' });
  }

  const status = err.status || err.statusCode || 500;
  if (status < 500) {
    return res.status(status).json({ error: err.expose ? err.message : 'Bad request' });
  }

  console.error(err);
  return res.status(500).json({ error: err.message });
});

module.exports = app;   // export the configured app so server.js can start it