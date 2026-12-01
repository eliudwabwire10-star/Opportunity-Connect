
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const engagementController = require('../controllers/engagementController');

// Public comment reading
router.get('/comments/:contentType/:contentId', engagementController.getComments);

// Authenticated interactions
router.use(authenticateUser);

router.post('/comments', engagementController.addComment);
router.patch('/comments/:commentId', engagementController.updateComment);
router.delete('/comments/:commentId', engagementController.deleteComment);

router.post('/comments/:commentId/reactions', engagementController.reactToComment);
router.delete('/comments/:commentId/reactions', engagementController.removeCommentReaction);

router.post('/users/:userId/follow', engagementController.followUser);
router.delete('/users/:userId/follow', engagementController.unfollowUser);

router.get('/users/:userId/followers', engagementController.getFollowers);
router.get('/users/:userId/following', engagementController.getFollowing);

module.exports = router;
