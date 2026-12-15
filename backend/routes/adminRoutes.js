
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const { requireRoles, SYSTEM_ROLES } = require('../middleware/permissions');
const adminController = require('../controllers/adminController');

router.use(authenticateUser);
router.use(requireRoles(SYSTEM_ROLES.SUPER_ADMIN));

router.get('/dashboard', adminController.getDashboardOverview);
router.get('/users', adminController.getUsers);

router.patch('/users/:userId/status', adminController.updateUserAccountStatus);
router.delete('/users/:userId', adminController.deleteUser);

router.get('/activity', adminController.getPlatformActivity);
router.get('/reports', adminController.getReports);
router.get('/content-flags', adminController.getContentFlags);

router.get(
    '/organisation-verifications/pending',
    adminController.getPendingOrganisationVerifications
);

router.get(
    '/publisher-verifications/pending',
    adminController.getPendingPublisherVerifications
);

module.exports = router;
