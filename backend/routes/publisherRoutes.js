const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const { requireRoles, SYSTEM_ROLES } = require('../middleware/permissions');
const requirePublisher = requireRoles(SYSTEM_ROLES.INDIVIDUAL_PUBLISHER, SYSTEM_ROLES.ORGANISATION_PUBLISHER);
const publisherController = require('../controllers/publisherController');

// Public publisher directory and public publisher profiles.
router.get('/', publisherController.listPublishers);
router.get('/:publisherProfileId', publisherController.getPublisherProfile);

// Authenticated publisher profile and document management.
router.use(authenticateUser);

router.post('/profile', requirePublisher, publisherController.createPublisherProfile);
router.get('/my/profile', requirePublisher, publisherController.getMyPublisherProfile);
router.patch('/my/profile', requirePublisher, publisherController.updatePublisherProfile);

router.post('/my/documents', requirePublisher, publisherController.submitDocument);
router.get('/my/documents', requirePublisher, publisherController.getPublisherDocuments);

// Verification review is restricted to moderators and super administrators.
router.get(
    '/admin/documents/pending',
    requireRoles(SYSTEM_ROLES.MODERATOR, SYSTEM_ROLES.SUPER_ADMIN),
    publisherController.getPendingDocuments
);

router.patch(
    '/admin/documents/:documentId/review',
    requireRoles(SYSTEM_ROLES.MODERATOR, SYSTEM_ROLES.SUPER_ADMIN),
    publisherController.reviewDocument
);

module.exports = router;
