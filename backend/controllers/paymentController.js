
const paymentService =
    require('../services/paymentService');

async function createPayment(req, res, next) {
    try {
        const result =
            await paymentService.createMpesaPayment({
                userId: req.user.userId,
                planId: req.body.planId,
                phoneNumber: req.body.phoneNumber
            });

        res.status(201).json({
            success: true,
            message:
                'M-Pesa payment request started. Complete the prompt on your phone.',
            data: result
        });

    } catch (error) {
        next(error);
    }
}

async function getPaymentStatus(req, res, next) {
    try {
        const result =
            await paymentService.getMyPaymentStatus({
                paymentId: req.params.paymentId,
                userId: req.user.userId
            });

        res.json({
            success: true,
            data: result
        });

    } catch (error) {
        next(error);
    }
}

async function getMyPayments(req, res, next) {
    try {
        const result =
            await paymentService.listMyPayments({
                userId: req.user.userId,
                limit: req.query.limit,
                offset: req.query.offset
            });

        res.json({
            success: true,
            data: result
        });

    } catch (error) {
        next(error);
    }
}

module.exports = {
    createPayment,
    getPaymentStatus,
    getMyPayments
};
S
