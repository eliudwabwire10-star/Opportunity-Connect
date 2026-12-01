const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const { requireRoles, SYSTEM_ROLES } = require('../middleware/permissions');
const organisationController = require('../controllers/organisationController');

router.use(authenticateUser);

router.post('/', organisationController.createOrganisation);
router.get('/my', organisationController.getMyOrganisations);

router.get('/:organisationId', organisationController.getOrganisation);
router.patch('/:organisationId', organisationController.updateOrganisation);

router.post('/:organisationId/members', organisationController.addMember);
router.get('/:organisationId/members', organisationController.getMembers);

router.patch(
    '/:organisationId/members/:memberUserId/role',
    organisationController.updateMemberRole
);
router.delete(
    '/:organisationId/members/:memberUserId',
    organisationController.removeMember
);

router.post('/:organisationId/verification', organisationController.submitVerification);
router.get('/:organisationId/verification/history', organisationController.getVerificationHistory);

// Verification review is restricted to moderators and super administrators.
router.get(
    '/admin/verifications/pending',
    requireRoles(SYSTEM_ROLES.MODERATOR, SYSTEM_ROLES.SUPER_ADMIN),
    organisationController.getPendingVerifications
);

router.patch(
    '/admin/verifications/:verificationId/review',
    requireRoles(SYSTEM_ROLES.MODERATOR, SYSTEM_ROLES.SUPER_ADMIN),
    organisationController.reviewVerification
);

module.exports = router;
