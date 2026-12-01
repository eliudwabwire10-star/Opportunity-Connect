
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const applicationFormController = require('../controllers/applicationFormController');

// Retrieve application forms
router.get('/:opportunityId/active', applicationFormController.getActiveForm);
router.get('/:opportunityId', applicationFormController.getForm);

// Form management
router.post('/:opportunityId', authenticateUser, applicationFormController.createForm);
router.post('/:opportunityId/questions', authenticateUser, applicationFormController.addQuestion);

router.patch('/questions/:questionId', authenticateUser, applicationFormController.updateQuestion);
router.delete('/questions/:questionId', authenticateUser, applicationFormController.deleteQuestion);

router.patch('/:formId/deactivate', authenticateUser, applicationFormController.deactivateForm);

module.exports = router;
