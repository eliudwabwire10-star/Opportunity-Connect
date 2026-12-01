
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const { requireRoles, SYSTEM_ROLES } = require('../middleware/permissions');
const moderationController = require('../controllers/moderationController');

router.use(authenticateUser);
router.use(requireRoles(SYSTEM_ROLES.MODERATOR, SYSTEM_ROLES.SUPER_ADMIN));

router.post('/actions', moderationController.recordAction);
router.post('/flags', moderationController.flagContent);

router.get('/flags', moderationController.getContentFlags);
router.patch('/flags/:flagId', moderationController.updateContentFlag);

router.get('/history', moderationController.getModerationHistory);
router.patch('/comments/:commentId', moderationController.moderateComment);

module.exports = router;
