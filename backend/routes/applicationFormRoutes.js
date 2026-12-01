
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const applicationFormController = require('../controllers/applicationFormController');

// Get the active application form for an opportunity
router.get(
    '/:opportunityId/active',
    applicationFormController.getActiveForm
);

// Get a specific application form
router.get(
    '/forms/:formId',
    applicationFormController.getForm
);

// Create an application form for an opportunity
router.post(
    '/:opportunityId',
    authenticateUser,
    applicationFormController.createForm
);

// Add a question to an application form
router.post(
    '/forms/:formId/questions',
    authenticateUser,
    applicationFormController.addQuestion
);

// Update an application form question
router.patch(
    '/questions/:questionId',
    authenticateUser,
    applicationFormController.updateQuestion
);

// Delete an application form question
router.delete(
    '/questions/:questionId',
    authenticateUser,
    applicationFormController.deleteQuestion
);

// Deactivate an application form
router.patch(
    '/forms/:formId/deactivate',
    authenticateUser,
    applicationFormController.deactivateForm
);

module.exports = router;
