
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const { requireRoles, SYSTEM_ROLES } = require('../middleware/permissions');
const publisherController = require('../controllers/publisherController');

router.get('/', publisherController.listPublishers);
router.get('/:publisherId', publisherController.getPublisherProfile);

router.use(authenticateUser);

router.post('/profile', publisherController.createPublisherProfile);
router.get('/my/profile', publisherController.getMyPublisherProfile);
router.patch('/my/profile', publisherController.updatePublisherProfile);

router.post('/documents', publisherController.submitDocument);
router.get('/my/documents', publisherController.getPublisherDocuments);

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
