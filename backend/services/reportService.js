
const db = require('../config/db');

async function submitReport({
    reporterUserId,
    targetType,
    targetId,
    reason,
    details = null
}) {
    if (!reporterUserId || !targetType?.trim() || !targetId || !reason?.trim()) {
        throw new Error('Reporter, target type, target ID and reason are required.');
    }

    const [result] = await db.query(
        `INSERT INTO reports
            (reporter_user_id, target_type, target_id, reason, details)
         VALUES (?, ?, ?, ?, ?)`,
        [
            reporterUserId,
            targetType.trim(),
            targetId,
            reason.trim(),
            details?.trim() || null
        ]
    );

    return result.insertId;
}

async function getReportById(reportId) {
    const [rows] = await db.query(
        `SELECT
            r.*,
            u.full_name AS reporter_name,
            u.email AS reporter_email
         FROM reports r
         JOIN users u ON u.user_id = r.reporter_user_id
         WHERE r.report_id = ?`,
        [reportId]
    );

    return rows[0] || null;
}

async function getUserReports(userId, limit = 50, offset = 0) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT *
         FROM reports
         WHERE reporter_user_id = ?
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`,
        [userId, safeLimit, safeOffset]
    );

    return rows;
}

async function getReportsForModeration({ limit = 50, offset = 0 } = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT
            r.*,
            u.full_name AS reporter_name,
            u.email AS reporter_email
         FROM reports r
         JOIN users u ON u.user_id = r.reporter_user_id
         ORDER BY r.created_at DESC
         LIMIT ? OFFSET ?`,
        [safeLimit, safeOffset]
    );

    return rows;
}

async function updateReportStatus({ reportId, reportStatus }) {
    if (!reportId || !reportStatus?.trim()) {
        throw new Error('Report ID and status are required.');
    }

    const [result] = await db.query(
        `UPDATE reports
         SET report_status = ?
         WHERE report_id = ?`,
        [reportStatus.trim(), reportId]
    );

    if (!result.affectedRows) {
        throw new Error('Report not found.');
    }

    return true;
}

module.exports = {
    submitReport,
    getReportById,
    getUserReports,
    getReportsForModeration,
    updateReportStatus
};
