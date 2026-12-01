
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const { requireRoles, SYSTEM_ROLES } = require('../middleware/permissions');
const emailLogController = require('../controllers/emailLogController');

router.use(authenticateUser);

router.get('/my', emailLogController.getMyEmailLogs);

router.get(
    '/admin/recent',
    requireRoles(SYSTEM_ROLES.SUPER_ADMIN),
    emailLogController.getRecentEmailLogs
);

router.get(
    '/admin/statistics',
    requireRoles(SYSTEM_ROLES.SUPER_ADMIN),
    emailLogController.getEmailDeliveryStatistics
);

module.exports = router;
