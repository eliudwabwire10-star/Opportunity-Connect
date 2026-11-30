
const db = require('../config/db');

/**
 * Create an email log entry.
 */
async function createEmailLog({
    userId = null,
    recipientEmail,
    subject,
    emailType = 'general'
}) {
    if (!recipientEmail || !subject) {
        throw new Error('Recipient email and subject are required.');
    }

    const [result] = await db.query(
        `INSERT INTO email_logs (
            user_id,
            recipient_email,
            subject,
            email_type,
            delivery_status
        ) VALUES (?, ?, ?, ?, 'queued')`,
        [userId, recipientEmail, subject, emailType]
    );

    return {
        emailLogId: result.insertId,
        deliveryStatus: 'queued'
    };
}

/**
 * Update an email after successful delivery.
 */
async function markEmailAsSent({
    emailLogId,
    providerMessageId = null
}) {
    if (!emailLogId) {
        throw new Error('Email log ID is required.');
    }

    const [result] = await db.query(
        `UPDATE email_logs
         SET delivery_status = 'sent',
             provider_message_id = ?,
             error_message = NULL,
             sent_at = NOW()
         WHERE email_log_id = ?`,
        [providerMessageId, emailLogId]
    );

    return {
        success: result.affectedRows > 0
    };
}

/**
 * Update an email after delivery failure.
 */
async function markEmailAsFailed({
    emailLogId,
    errorMessage
}) {
    if (!emailLogId) {
        throw new Error('Email log ID is required.');
    }

    const [result] = await db.query(
        `UPDATE email_logs
         SET delivery_status = 'failed',
             error_message = ?,
             sent_at = NULL
         WHERE email_log_id = ?`,
        [
            String(errorMessage || 'Unknown email delivery error.')
                .slice(0, 10000),
            emailLogId
        ]
    );

    return {
        success: result.affectedRows > 0
    };
}

/**
 * Retrieve email history for a user.
 */
async function getUserEmailLogs({
    userId,
    page = 1,
    limit = 20
}) {
    if (!userId) {
        throw new Error('User ID is required.');
    }

    page = Math.max(1, parseInt(page, 10) || 1);
    limit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));

    const offset = (page - 1) * limit;

    const [emails] = await db.query(
        `SELECT
            email_log_id,
            recipient_email,
            subject,
            email_type,
            delivery_status,
            provider_message_id,
            error_message,
            sent_at,
            created_at
         FROM email_logs
         WHERE user_id = ?
         ORDER BY created_at DESC, email_log_id DESC
         LIMIT ? OFFSET ?`,
        [userId, limit, offset]
    );

    const [countResult] = await db.query(
        `SELECT COUNT(*) AS total
         FROM email_logs
         WHERE user_id = ?`,
        [userId]
    );

    const total = Number(countResult[0].total);

    return {
        emails,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}

/**
 * Retrieve platform-wide email delivery statistics.
 */
async function getEmailDeliveryStatistics() {
    const [statistics] = await db.query(
        `SELECT
            COUNT(*) AS total_emails,
            SUM(delivery_status = 'queued') AS queued_emails,
            SUM(delivery_status = 'sent') AS sent_emails,
            SUM(delivery_status = 'failed') AS failed_emails
         FROM email_logs`
    );

    return statistics[0];
}

/**
 * Retrieve recent email logs for administrators.
 */
async function getRecentEmailLogs({
    page = 1,
    limit = 50,
    deliveryStatus = null
} = {}) {
    page = Math.max(1, parseInt(page, 10) || 1);
    limit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    const offset = (page - 1) * limit;

    const conditions = [];
    const params = [];

    if (deliveryStatus) {
        const allowedStatuses = ['queued', 'sent', 'failed'];

        if (!allowedStatuses.includes(deliveryStatus)) {
            throw new Error('Invalid email delivery status.');
        }

        conditions.push('delivery_status = ?');
        params.push(deliveryStatus);
    }

    const whereClause = conditions.length
        ? `WHERE ${conditions.join(' AND ')}`
        : '';

    const [emails] = await db.query(
        `SELECT
            email_log_id,
            user_id,
            recipient_email,
            subject,
            email_type,
            delivery_status,
            provider_message_id,
            error_message,
            sent_at,
            created_at
         FROM email_logs
         ${whereClause}
         ORDER BY created_at DESC, email_log_id DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );

    const [countResult] = await db.query(
        `SELECT COUNT(*) AS total
         FROM email_logs
         ${whereClause}`,
        params
    );

    const total = Number(countResult[0].total);

    return {
        emails,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}

module.exports = {
    createEmailLog,
    markEmailAsSent,
    markEmailAsFailed,
    getUserEmailLogs,
    getEmailDeliveryStatistics,
    getRecentEmailLogs
};
