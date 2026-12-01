
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const { requireRoles, SYSTEM_ROLES } = require('../middleware/permissions');
const pushNotificationController = require('../controllers/pushNotificationController');

router.use(authenticateUser);
router.use(requireRoles(SYSTEM_ROLES.SUPER_ADMIN));

router.post('/', pushNotificationController.createNotification);
router.post('/with-email', pushNotificationController.createNotificationWithEmail);

module.exports = router;
