
const express = require('express');
const router = express.Router();

const authController = require('../controllers/authController');
const authenticateUser = require('../middleware/auth');

router.post('/register', authController.register);
router.post('/resend-verification', authController.resendVerification);
router.post('/verify-email', authController.verifyEmail);
router.post('/login', authController.login);
router.post('/logout', authenticateUser, authController.logout);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password', authController.resetPassword);

module.exports = router;
