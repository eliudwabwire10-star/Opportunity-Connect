const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const applicationFormController = require('../controllers/applicationFormController');

router.get('/:opportunityId/active', applicationFormController.getActiveForm);
router.get('/forms/:formId', applicationFormController.getForm);

router.post('/:opportunityId', authenticateUser, applicationFormController.createForm);
router.post('/forms/:formId/questions', authenticateUser, applicationFormController.addQuestion);

router.patch('/questions/:questionId', authenticateUser, applicationFormController.updateQuestion);
router.delete('/questions/:questionId', authenticateUser, applicationFormController.deleteQuestion);

router.patch('/forms/:formId/deactivate', authenticateUser, applicationFormController.deactivateForm);

module.exports = router;
