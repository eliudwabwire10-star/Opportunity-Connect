
const express = require('express');

const router = express.Router();

const authenticateUser =
    require('../middleware/auth');

const paymentController =
    require('../controllers/paymentController');

router.use(authenticateUser);

router.post(
    '/mpesa/stk-push',
    paymentController.createPayment
);

router.get(
    '/my-payments',
    paymentController.getMyPayments
);

router.get(
    '/:paymentId',
    paymentController.getPaymentStatus
);

module.exports = router;
