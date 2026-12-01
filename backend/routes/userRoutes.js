
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const userController = require('../controllers/userController');

router.use(authenticateUser);

router.get('/me', userController.getCurrentUser);
router.patch('/me', userController.updateCurrentUser);

router.get('/me/profile', userController.getCurrentProfile);
router.patch('/me/profile', userController.updateCurrentProfile);

router.get('/me/roles', userController.getCurrentUserRoles);

module.exports = router;
