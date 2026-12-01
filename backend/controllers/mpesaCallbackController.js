
const {
    processMpesaCallback
} = require('../services/paymentVerificationService');

async function receiveMpesaCallback(req, res) {
    /*
     * Always acknowledge the callback with HTTP 200
     * after receiving it. Processing errors are logged
     * and stored for investigation/retry.
     */
    try {
        const result =
            await processMpesaCallback(req.body);

        console.log(
            'M-Pesa callback processed:',
            result
        );

        return res.status(200).json({
            ResultCode: 0,
            ResultDesc: 'Callback received.'
        });

    } catch (error) {
        console.error(
            'M-Pesa callback processing error:',
            error.message
        );

        return res.status(200).json({
            ResultCode: 0,
            ResultDesc: 'Callback received for processing.'
        });
    }
}

module.exports = {
    receiveMpesaCallback
};
