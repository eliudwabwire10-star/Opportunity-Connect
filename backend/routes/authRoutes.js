
const express = require('express');

const router = express.Router();

const authenticateUser =
    require('../middleware/auth');

const authController =
    require('../controllers/authController');

// Public authentication routes
router.post(
    '/register',
    authController.register
);

router.post(
    '/verify-email',
    authController.verifyEmail
);

router.post(
    '/login',
    authController.login
);

router.post(
    '/forgot-password',
    authController.forgotPassword
);

router.post(
    '/reset-password',
    authController.resetPassword
);

// Authenticated route
router.post(
    '/logout',
    authenticateUser,
    authController.logout
);

module.exports = router;
