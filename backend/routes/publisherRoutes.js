const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const { requireRoles, SYSTEM_ROLES } = require('../middleware/permissions');
const publisherController = require('../controllers/publisherController');

// Public publisher directory and public publisher profiles.
router.get('/', publisherController.listPublishers);
router.get('/:publisherProfileId', publisherController.getPublisherProfile);

// Authenticated publisher profile and document management.
router.use(authenticateUser);

router.post('/profile', publisherController.createPublisherProfile);
router.get('/my/profile', publisherController.getMyPublisherProfile);
router.patch('/my/profile', publisherController.updatePublisherProfile);

router.post('/my/documents', publisherController.submitDocument);
router.get('/my/documents', publisherController.getPublisherDocuments);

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
