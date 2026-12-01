
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const applicationController = require('../controllers/applicationController');

router.use(authenticateUser);

router.post('/', applicationController.submitApplication);
router.get('/my', applicationController.getMyApplications);

router.get('/received', applicationController.listReceivedApplications);
router.get('/statistics', applicationController.getApplicationStatistics);

router.get('/:applicationId', applicationController.getApplication);
router.patch('/:applicationId/withdraw', applicationController.withdrawApplication);

router.patch('/:applicationId/status', applicationController.updateApplicationStatus);
router.get('/:applicationId/status-history', applicationController.getApplicationStatusHistory);

router.post('/:applicationId/notes', applicationController.addApplicationNote);
router.get('/:applicationId/notes', applicationController.getApplicationNotes);

module.exports = router;
