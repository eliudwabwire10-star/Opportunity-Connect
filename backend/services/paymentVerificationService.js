
const crypto = require('crypto');
const db = require('../config/db');

const {
    queryStkPushStatus
} = require('./mpesaService');

function getCallbackMetadata(callback) {
    const items =
        callback?.Body?.stkCallback?.CallbackMetadata?.Item;

    const result = {};

    if (!Array.isArray(items)) {
        return result;
    }

    for (const item of items) {
        if (item && item.Name) {
            result[item.Name] = item.Value;
        }
    }

    return result;
}

function createInvoiceNumber(paymentId) {
    const date = new Date()
        .toISOString()
        .slice(0, 10)
        .replace(/-/g, '');

    return `OC-${date}-${paymentId}`;
}

async function processMpesaCallback(callback) {
    const stkCallback = callback?.Body?.stkCallback;

    if (!stkCallback) {
        throw new Error('Invalid M-Pesa callback body.');
    }

    const checkoutId =
        stkCallback.CheckoutRequestID;

    if (!checkoutId) {
        throw new Error(
            'Callback is missing CheckoutRequestID.'
        );
    }

    const eventId = String(checkoutId);

    const eventPayload = JSON.stringify(callback);

    let eventConnection;
    let payment;

    /*
     * Record callback and locate the matching payment.
     * Callback retries are handled using the unique provider event.
     */
    eventConnection = await db.getConnection();

    try {
        await eventConnection.beginTransaction();

        const [payments] = await eventConnection.execute(
            `SELECT
                payment_id,
                user_id,
                subscription_id,
                amount,
                currency,
                phone_number,
                payment_status,
                checkout_request_id
             FROM payments
             WHERE checkout_request_id = ?
             LIMIT 1
             FOR UPDATE`,
            [checkoutId]
        );

        if (!payments.length) {
            await eventConnection.execute(
                `INSERT INTO payment_webhook_events (
                    provider,
                    provider_event_id,
                    event_type,
                    payload,
                    processing_status,
                    processing_error
                 )
                 VALUES (
                    'daraja',
                    ?,
                    'stk_callback',
                    ?,
                    'failed',
                    'No payment matches this checkout request.'
                 )
                 ON DUPLICATE KEY UPDATE
                    processing_attempts =
                        processing_attempts + 1`,
                [eventId, eventPayload]
            );

            await eventConnection.commit();

            return {
                received: true,
                matched: false
            };
        }

        payment = payments[0];

        const [existingEvents] =
            await eventConnection.execute(
                `SELECT
                    webhook_event_id,
                    processing_status
                 FROM payment_webhook_events
                 WHERE provider = 'daraja'
                   AND provider_event_id = ?
                 LIMIT 1
                 FOR UPDATE`,
                [eventId]
            );

        if (
            existingEvents.length &&
            existingEvents[0].processing_status === 'processed'
        ) {
            await eventConnection.commit();

            return {
                received: true,
                duplicate: true
            };
        }

        if (existingEvents.length) {
            await eventConnection.execute(
                `UPDATE payment_webhook_events
                 SET payment_id = ?,
                     event_type = 'stk_callback',
                     payload = ?,
                     processing_status = 'processing',
                     processing_attempts =
                        processing_attempts + 1,
                     processing_error = NULL
                 WHERE webhook_event_id = ?`,
                [
                    payment.payment_id,
                    eventPayload,
                    existingEvents[0].webhook_event_id
                ]
            );

        } else {
            await eventConnection.execute(
                `INSERT INTO payment_webhook_events (
                    payment_id,
                    provider,
                    provider_event_id,
                    event_type,
                    payload,
                    processing_status,
                    processing_attempts
                 )
                 VALUES (
                    ?,
                    'daraja',
                    ?,
                    'stk_callback',
                    ?,
                    'processing',
                    1
                 )`,
                [
                    payment.payment_id,
                    eventId,
                    eventPayload
                ]
            );
        }

        await eventConnection.commit();

    } catch (error) {
        await eventConnection.rollback();
        throw error;

    } finally {
        eventConnection.release();
    }

    const resultCode =
        String(stkCallback.ResultCode);

    const resultDescription =
        String(stkCallback.ResultDesc || '')
            .substring(0, 2000);

    /*
     * Non-zero result means payment was not successful.
     */
    if (resultCode !== '0') {
        await db.execute(
            `UPDATE payments
             SET payment_status = 'failed',
                 result_code = ?,
                 result_description = ?,
                 callback_received_at = NOW()
             WHERE payment_id = ?
               AND payment_status IN ('initiated','pending')`,
            [
                resultCode,
                resultDescription,
                payment.payment_id
            ]
        );

        await db.execute(
            `UPDATE subscriptions
             SET subscription_status = 'cancelled'
             WHERE subscription_id = ?
               AND subscription_status = 'pending'`,
            [payment.subscription_id]
        );

        await markEventProcessed(
            eventId,
            payment.payment_id
        );

        return {
            received: true,
            successful: false
        };
    }

    const metadata = getCallbackMetadata(callback);

    const callbackAmount = Number(metadata.Amount);

    const receipt = String(
        metadata.MpesaReceiptNumber || ''
    ).trim();

    const callbackPhone = metadata.PhoneNumber
        ? String(metadata.PhoneNumber)
        : null;

    if (
        !Number.isFinite(callbackAmount) ||
        callbackAmount !== Number(payment.amount) ||
        !receipt
    ) {
        await markEventFailed(
            eventId,
            payment.payment_id,
            'Callback amount or receipt did not pass validation.'
        );

        return {
            received: true,
            successful: false,
            verificationPending: true
        };
    }

    if (
        callbackPhone &&
        callbackPhone !== payment.phone_number
    ) {
        await markEventFailed(
            eventId,
            payment.payment_id,
            'Callback phone number did not match the payment.'
        );

        return {
            received: true,
            successful: false,
            verificationPending: true
        };
    }

    /*
     * Query Daraja for the STK request status.
     * Do not unlock access if the query cannot confirm success.
     */
    let queryResult;

    try {
        queryResult = await queryStkPushStatus(
            payment.checkout_request_id
        );
    } catch (error) {
        await markEventFailed(
            eventId,
            payment.payment_id,
            `Daraja verification query failed: ${error.message}`
        );

        return {
            received: true,
            successful: false,
            verificationPending: true
        };
    }

    if (String(queryResult.ResultCode) !== '0') {
        await markEventFailed(
            eventId,
            payment.payment_id,
            queryResult.ResultDesc ||
                'Daraja query did not confirm payment.'
        );

        return {
            received: true,
            successful: false,
            verificationPending: true
        };
    }

    /*
     * Verified payment:
     * Update payment, activate subscription, create invoice.
     */
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [lockedPayments] =
            await connection.execute(
                `SELECT
                    payment_id,
                    user_id,
                    subscription_id,
                    amount,
                    currency,
                    payment_status
                 FROM payments
                 WHERE payment_id = ?
                 FOR UPDATE`,
                [payment.payment_id]
            );

        if (!lockedPayments.length) {
            throw new Error(
                'Payment disappeared during verification.'
            );
        }

        const lockedPayment = lockedPayments[0];

        if (lockedPayment.payment_status === 'successful') {
            await connection.execute(
                `UPDATE payment_webhook_events
                 SET processing_status = 'processed',
                     processed_at = NOW(),
                     processing_error = NULL
                 WHERE provider = 'daraja'
                   AND provider_event_id = ?`,
                [eventId]
            );

            await connection.commit();

            return {
                received: true,
                duplicate: true
            };
        }

        if (
            !['initiated', 'pending'].includes(
                lockedPayment.payment_status
            )
        ) {
            throw new Error(
                'Payment is not in a verifiable state.'
            );
        }

        const [subscriptions] =
            await connection.execute(
                `SELECT subscription_id, plan_id
                 FROM subscriptions
                 WHERE subscription_id = ?
                 FOR UPDATE`,
                [lockedPayment.subscription_id]
            );

        if (!subscriptions.length) {
            throw new Error(
                'Subscription linked to payment was not found.'
            );
        }

        const [plans] = await connection.execute(
            `SELECT billing_interval, duration_days
             FROM plans
             WHERE plan_id = ?
             LIMIT 1`,
            [subscriptions[0].plan_id]
        );

        if (!plans.length) {
            throw new Error(
                'Subscription plan was not found.'
            );
        }

        const plan = plans[0];

        let durationDays = plan.duration_days;

        if (!durationDays) {
            if (plan.billing_interval === 'monthly') {
                durationDays = 30;
            } else if (
                plan.billing_interval === 'quarterly'
            ) {
                durationDays = 90;
            } else if (
                plan.billing_interval === 'annually'
            ) {
                durationDays = 365;
            }
        }

        if (
            durationDays &&
            (!Number.isInteger(Number(durationDays)) ||
             Number(durationDays) <= 0)
        ) {
            throw new Error(
                'The plan duration is invalid.'
            );
        }

        await connection.execute(
            `UPDATE payments
             SET payment_status = 'successful',
                 result_code = '0',
                 result_description = ?,
                 mpesa_receipt_number = ?,
                 transaction_reference = ?,
                 callback_received_at = NOW(),
                 verified_at = NOW(),
                 paid_at = NOW()
             WHERE payment_id = ?`,
            [
                resultDescription,
                receipt,
                receipt,
                lockedPayment.payment_id
            ]
        );

        if (durationDays) {
            await connection.execute(
                `UPDATE subscriptions
                 SET subscription_status = 'active',
                     starts_at = NOW(),
                     expires_at = DATE_ADD(
                        NOW(),
                        INTERVAL ? DAY
                     )
                 WHERE subscription_id = ?`,
                [
                    Number(durationDays),
                    lockedPayment.subscription_id
                ]
            );
        } else {
            await connection.execute(
                `UPDATE subscriptions
                 SET subscription_status = 'active',
                     starts_at = NOW(),
                     expires_at = NULL
                 WHERE subscription_id = ?`,
                [lockedPayment.subscription_id]
            );
        }

        const invoiceNumber =
            createInvoiceNumber(
                lockedPayment.payment_id
            );

        await connection.execute(
            `INSERT INTO invoices (
                user_id,
                payment_id,
                invoice_number,
                amount,
                currency,
                invoice_status
             )
             VALUES (?, ?, ?, ?, ?, 'issued')
             ON DUPLICATE KEY UPDATE
                payment_id = payment_id`,
            [
                lockedPayment.user_id,
                lockedPayment.payment_id,
                invoiceNumber,
                lockedPayment.amount,
                lockedPayment.currency
            ]
        );

        await connection.execute(
            `UPDATE payment_webhook_events
             SET processing_status = 'processed',
                 processed_at = NOW(),
                 processing_error = NULL
             WHERE provider = 'daraja'
               AND provider_event_id = ?`,
            [eventId]
        );

        await connection.commit();

        return {
            received: true,
            successful: true
        };

    } catch (error) {
        await connection.rollback();

        await markEventFailed(
            eventId,
            payment.payment_id,
            error.message
        );

        throw error;

    } finally {
        connection.release();
    }
}

async function markEventProcessed(eventId, paymentId) {
    await db.execute(
        `UPDATE payment_webhook_events
         SET payment_id = ?,
             processing_status = 'processed',
             processed_at = NOW(),
             processing_error = NULL
         WHERE provider = 'daraja'
           AND provider_event_id = ?`,
        [paymentId, eventId]
    );
}

async function markEventFailed(
    eventId,
    paymentId,
    errorMessage
) {
    await db.execute(
        `UPDATE payment_webhook_events
         SET payment_id = ?,
             processing_status = 'failed',
             processing_error = ?
         WHERE provider = 'daraja'
           AND provider_event_id = ?`,
        [
            paymentId,
            String(errorMessage || 'Verification failed.')
                .substring(0, 2000),
            eventId
        ]
    );

    await db.execute(
        `INSERT INTO payment_verification_logs (
            payment_id,
            verification_source,
            verification_status,
            verification_reference,
            verification_message
         )
         VALUES (?, 'daraja_stk_callback', 'error', ?, ?)`,
        [
            paymentId,
            eventId,
            String(errorMessage || 'Verification failed.')
                .substring(0, 2000)
        ]
    );
}

module.exports = {
    processMpesaCallback
};
