
const db = require('../config/db');
const {
    initiateStkPush,
    normalizeKenyanPhoneNumber
} = require('./mpesaService');

/**
 * Validate the user and plan, create a pending subscription/payment,
 * and request an M-Pesa STK Push.
 *
 * IMPORTANT:
 * An accepted STK Push is not proof of payment.
 * Paid access must only be activated after payment verification.
 */
async function createMpesaPayment({
    userId,
    planId,
    phoneNumber
}) {
    if (!userId || !planId || !phoneNumber) {
        throw new Error(
            'User ID, plan ID and M-Pesa phone number are required.'
        );
    }

    const normalizedUserId = Number(userId);
    const normalizedPlanId = Number(planId);

    if (
        !Number.isSafeInteger(normalizedUserId) ||
        normalizedUserId <= 0
    ) {
        throw new Error('Invalid user ID.');
    }

    if (
        !Number.isSafeInteger(normalizedPlanId) ||
        normalizedPlanId <= 0
    ) {
        throw new Error('Invalid plan ID.');
    }

    const normalizedPhone =
        normalizeKenyanPhoneNumber(phoneNumber);

    let connection;
    let subscriptionId;
    let paymentId;
    let plan;

    /*
     * STEP 1:
     * Validate the user and plan, then create the pending records.
     */
    connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [users] = await connection.execute(
            `SELECT
                user_id,
                account_status,
                email_verified_at
             FROM users
             WHERE user_id = ?
             LIMIT 1
             FOR UPDATE`,
            [normalizedUserId]
        );

        if (users.length === 0) {
            throw new Error('User account was not found.');
        }

        const user = users[0];

        if (user.account_status !== 'active') {
            throw new Error(
                'Your account is not active and cannot make this payment.'
            );
        }

        if (!user.email_verified_at) {
            throw new Error(
                'Please verify your email address before making a payment.'
            );
        }

        const [plans] = await connection.execute(
            `SELECT
                plan_id,
                plan_name,
                plan_code,
                price,
                currency,
                billing_interval,
                duration_days,
                is_active
             FROM plans
             WHERE plan_id = ?
             LIMIT 1
             FOR UPDATE`,
            [normalizedPlanId]
        );

        if (plans.length === 0) {
            throw new Error('The selected plan was not found.');
        }

        plan = plans[0];

        if (!plan.is_active) {
            throw new Error(
                'This plan is currently unavailable.'
            );
        }

        if (String(plan.currency).toUpperCase() !== 'KES') {
            throw new Error(
                'M-Pesa payments are currently supported only in KES.'
            );
        }

        const amount = Number(plan.price);

        if (!Number.isFinite(amount) || amount <= 0) {
            throw new Error(
                'This plan does not have a valid payment amount.'
            );
        }

        /*
         * STK Push requires a whole-number KES amount.
         * Do not silently round a fractional plan price.
         */
        if (!Number.isInteger(amount)) {
            throw new Error(
                'This plan price must be a whole number of KES before it can be paid through M-Pesa.'
            );
        }

        /*
         * Create a pending subscription.
         * It will remain pending until payment is verified.
         */
        const [subscriptionResult] =
            await connection.execute(
                `INSERT INTO subscriptions (
                    user_id,
                    plan_id,
                    subscription_status,
                    auto_renew
                )
                VALUES (?, ?, 'pending', FALSE)`,
                [
                    normalizedUserId,
                    normalizedPlanId
                ]
            );

        subscriptionId =
            subscriptionResult.insertId;

        /*
         * Create the payment record.
         * The payments table does not contain plan_id.
         * The plan is linked through subscription_id.
         */
        const [paymentResult] =
            await connection.execute(
                `INSERT INTO payments (
                    user_id,
                    subscription_id,
                    amount,
                    currency,
                    payment_method,
                    provider,
                    phone_number,
                    payment_status
                )
                VALUES (?, ?, ?, 'KES', 'mpesa', 'daraja', ?, 'initiated')`,
                [
                    normalizedUserId,
                    subscriptionId,
                    amount,
                    normalizedPhone
                ]
            );

        paymentId = paymentResult.insertId;

        await connection.commit();

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }

    /*
     * STEP 2:
     * Request the STK Push after the database records have been saved.
     */
    let stkResponse;

    try {
        stkResponse = await initiateStkPush({
            phoneNumber: normalizedPhone,
            amount: Number(plan.price),
            accountReference: `OC${paymentId}`,
            transactionDescription: plan.plan_name
        });

    } catch (error) {
        /*
         * The STK request failed.
         * Mark the payment as failed and cancel the pending subscription.
         */
        let updateConnection;

        try {
            updateConnection = await db.getConnection();

            await updateConnection.beginTransaction();

            await updateConnection.execute(
                `UPDATE payments
                 SET payment_status = 'failed',
                     result_description = ?
                 WHERE payment_id = ?
                   AND payment_status = 'initiated'`,
                [
                    String(error.message || 'STK request failed.')
                        .substring(0, 2000),
                    paymentId
                ]
            );

            await updateConnection.execute(
                `UPDATE subscriptions
                 SET subscription_status = 'cancelled'
                 WHERE subscription_id = ?
                   AND subscription_status = 'pending'`,
                [subscriptionId]
            );

            await updateConnection.commit();

        } catch (updateError) {
            if (updateConnection) {
                await updateConnection.rollback();
            }

            console.error(
                'Failed to record STK request failure:',
                updateError.message
            );

        } finally {
            if (updateConnection) {
                updateConnection.release();
            }
        }

        throw new Error(
            'We could not start the M-Pesa payment request. Please try again.'
        );
    }

    /*
     * STEP 3:
     * Daraja accepted the STK request.
     * Save its request IDs and mark the payment pending.
     */
    if (
        !stkResponse.accepted ||
        !stkResponse.checkoutRequestId ||
        !stkResponse.merchantRequestId
    ) {
        const rejectionMessage =
            stkResponse.responseDescription ||
            'Safaricom did not accept the STK request.';

        await db.execute(
            `UPDATE payments
             SET payment_status = 'failed',
                 result_code = ?,
                 result_description = ?
             WHERE payment_id = ?
               AND payment_status = 'initiated'`,
            [
                stkResponse.responseCode || null,
                rejectionMessage,
                paymentId
            ]
        );

        await db.execute(
            `UPDATE subscriptions
             SET subscription_status = 'cancelled'
             WHERE subscription_id = ?
               AND subscription_status = 'pending'`,
            [subscriptionId]
        );

        throw new Error(
            'Safaricom did not accept the payment request. Please try again.'
        );
    }

    await db.execute(
        `UPDATE payments
         SET merchant_request_id = ?,
             checkout_request_id = ?,
             payment_status = 'pending',
             result_code = ?,
             result_description = ?
         WHERE payment_id = ?
           AND payment_status = 'initiated'`,
        [
            stkResponse.merchantRequestId,
            stkResponse.checkoutRequestId,
            stkResponse.responseCode,
            stkResponse.responseDescription,
            paymentId
        ]
    );

    return {
        paymentId,
        subscriptionId,
        planName: plan.plan_name,
        amount: Number(plan.price),
        currency: 'KES',
        paymentStatus: 'pending',
        checkoutRequestId:
            stkResponse.checkoutRequestId,
        customerMessage:
            stkResponse.customerMessage ||
            'Please check your phone and complete the M-Pesa payment.'
    };
}

/**
 * Get the status of a payment belonging to the user.
 *
 * This does not expose another user's payment.
 */
async function getMyPaymentStatus({
    paymentId,
    userId
}) {
    if (!paymentId || !userId) {
        throw new Error(
            'Payment ID and user ID are required.'
        );
    }

    const [payments] = await db.execute(
        `SELECT
            p.payment_id,
            p.amount,
            p.currency,
            p.payment_method,
            p.payment_status,
            p.result_description,
            p.mpesa_receipt_number,
            p.paid_at,
            p.created_at,
            s.subscription_id,
            s.subscription_status,
            s.starts_at,
            s.expires_at,
            pl.plan_name
         FROM payments p
         LEFT JOIN subscriptions s
            ON s.subscription_id = p.subscription_id
         LEFT JOIN plans pl
            ON pl.plan_id = s.plan_id
         WHERE p.payment_id = ?
           AND p.user_id = ?
         LIMIT 1`,
        [
            Number(paymentId),
            Number(userId)
        ]
    );

    if (payments.length === 0) {
        throw new Error('Payment was not found.');
    }

    return payments[0];
}

/**
 * List the user's recent payments.
 */
async function listMyPayments({
    userId,
    limit = 20,
    offset = 0
}) {
    const safeLimit = Math.min(
        Math.max(Number(limit) || 20, 1),
        100
    );

    const safeOffset = Math.max(
        Number(offset) || 0,
        0
    );

    const [payments] = await db.execute(
        `SELECT
            p.payment_id,
            p.amount,
            p.currency,
            p.payment_method,
            p.payment_status,
            p.mpesa_receipt_number,
            p.paid_at,
            p.created_at,
            s.subscription_id,
            s.subscription_status,
            pl.plan_name
         FROM payments p
         LEFT JOIN subscriptions s
            ON s.subscription_id = p.subscription_id
         LEFT JOIN plans pl
            ON pl.plan_id = s.plan_id
         WHERE p.user_id = ?
         ORDER BY p.created_at DESC
         LIMIT ? OFFSET ?`,
        [
            Number(userId),
            safeLimit,
            safeOffset
        ]
    );

    return payments;
}

module.exports = {
    createMpesaPayment,
    getMyPaymentStatus,
    listMyPayments
};
