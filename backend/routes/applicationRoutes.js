const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const applicationController = require('../controllers/applicationController');

router.use(authenticateUser);

// Applications submitted by the signed-in user.
router.post('/:opportunityId', applicationController.submitApplication);
router.get('/my', applicationController.getMyApplications);

// Applications received for a specific opportunity owned by the publisher.
router.get(
    '/opportunities/:opportunityId/received',
    applicationController.listReceivedApplications
);

router.get(
    '/opportunities/:opportunityId/statistics',
    applicationController.getApplicationStatistics
);

// Individual application management.
router.get('/:applicationId', applicationController.getApplication);
router.patch('/:applicationId/withdraw', applicationController.withdrawApplication);
router.patch('/:applicationId/status', applicationController.updateApplicationStatus);
router.get('/:applicationId/status-history', applicationController.getApplicationStatusHistory);
router.post('/:applicationId/notes', applicationController.addApplicationNote);
router.get('/:applicationId/notes', applicationController.getApplicationNotes);

module.exports = router;
