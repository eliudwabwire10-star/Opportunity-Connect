
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const activityController = require('../controllers/activityController');

router.use(authenticateUser);

router.get('/my', activityController.getMyActivity);
router.get('/my/count', activityController.countMyActivities);

module.exports = router;
