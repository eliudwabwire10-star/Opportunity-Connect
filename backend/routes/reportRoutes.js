const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const { requireRoles, SYSTEM_ROLES } = require('../middleware/permissions');
const reportController = require('../controllers/reportController');

router.use(authenticateUser);

router.post('/', reportController.submitReport);
router.get('/my', reportController.getMyReports);

// Moderation queues and individual report records are restricted.
router.get(
    '/moderation',
    requireRoles(SYSTEM_ROLES.MODERATOR, SYSTEM_ROLES.SUPER_ADMIN),
    reportController.getReportsForModeration
);

router.get(
    '/:reportId',
    requireRoles(SYSTEM_ROLES.MODERATOR, SYSTEM_ROLES.SUPER_ADMIN),
    reportController.getReport
);

router.patch(
    '/:reportId/status',
    requireRoles(SYSTEM_ROLES.MODERATOR, SYSTEM_ROLES.SUPER_ADMIN),
    reportController.updateReportStatus
);

module.exports = router;
