
const express = require('express');

const router = express.Router();

const {
    receiveMpesaCallback
} = require('../controllers/mpesaCallbackController');

router.post(
    '/callback',
    receiveMpesaCallback
);

module.exports = router;
