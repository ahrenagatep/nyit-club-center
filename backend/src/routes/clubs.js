// /clubs browsing is public, managing clubs requires auth + role

const express = require('express');
const { listClubs, getClub, createClub, updateClub, deleteClub, joinClub, leaveClub, transferOwnership, createAnnouncement, listAnnouncements, updateAnnouncement, deleteAnnouncement, sendClubMessage, listClubMessages, submitClubRequest, listClubRequests, approveClubRequest, denyClubRequest, listClubMembers } = require('../controllers/clubsController');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/requireRole');
const { requireProfile } = require('../middleware/requireProfile');

const router = express.Router();

// club requests: any student can ask for a new club, only an admin can see / approve / deny
// MUST stay above '/:id' routes, or Express would treat "requests" as a club id
router.post('/requests', requireAuth, requireProfile, submitClubRequest); // body: { name, description, category } -> 201 + new request
router.get('/requests', requireAuth, requireProfile, requireRole('admin'), listClubRequests); // waiting requests, oldest first
router.post('/requests/:requestId/approve', requireAuth, requireProfile, requireRole('admin'), approveClubRequest); // creates the club -> 201 { message, club }
router.delete('/requests/:requestId', requireAuth, requireProfile, requireRole('admin'), denyClubRequest); // deny = delete -> 200 { message, request_id }

// anyone can browse/search/create clubs
router.get('/', listClubs);     // returns array of clubs in json
router.get('/:id', getClub);    // returns specific club by ID
router.post('/', requireAuth, requireRole('admin'), createClub);   // admin only - creates new club + returns new object with status 201 (successfully created)

// anyone can join/leave clubs
router.post('/:id/join', requireAuth, joinClub);
router.delete('/:id/join', requireAuth, leaveClub);

// announcements: anyone can read, only officers / president / admin can post
router.get('/:id/announcements', listAnnouncements);  // returns array of the club's announcements, newest first
router.post('/:id/announcements', requireAuth, requireProfile, requireRole('officer', 'president', 'admin'), createAnnouncement); // 201 + new announcement
router.put('/:id/announcements/:announcementId', requireAuth, requireProfile, requireRole('officer', 'president', 'admin'), updateAnnouncement); // 200 + updated announcement
router.delete('/:id/announcements/:announcementId', requireAuth, requireProfile, requireRole('officer', 'president', 'admin'), deleteAnnouncement); // 200 { message, announcement_id }

// club group chat: only people in the club (any role) or an admin can read / send
router.get('/:id/messages', requireAuth, requireProfile, requireRole('member', 'officer', 'president', 'admin'), listClubMessages); // { messages } oldest first
router.post('/:id/messages', requireAuth, requireProfile, requireRole('member', 'officer', 'president', 'admin'), sendClubMessage); // body: { content } -> 201 + new message

// only admin / officers / president can update a club
router.put('/:id', requireAuth, requireRole('officer', 'president', 'admin'), updateClub); // updates existing club + returns updated object or 404 (not found)

// club members: anyone can view the members of a club
router.get('/:id/members', requireAuth, requireProfile, listClubMembers); // { members }, any signed-in student

// admin / club president only
router.delete('/:id', requireAuth, requireRole('president', 'admin'), deleteClub);   // returns { message: 'Club deleted', club_id: <id> } or 404 (not found)
router.post('/:id/transfer', requireAuth, requireRole('president', 'admin'), transferOwnership); // transfers club ownership to another active member

module.exports = router;