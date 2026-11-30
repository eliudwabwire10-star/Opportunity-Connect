
const db = require('../config/db');

const ALLOWED_STATUSES = [
    'submitted',
    'under_review',
    'shortlisted',
    'accepted',
    'rejected',
    'withdrawn'
];

async function verifyOpportunityOwnership(opportunityId, publisherUserId) {
    const [rows] = await db.query(
        `SELECT opportunity_id
         FROM opportunities
         WHERE opportunity_id = ?
           AND publisher_user_id = ?
         LIMIT 1`,
        [opportunityId, publisherUserId]
    );

    if (!rows.length) {
        throw new Error('Opportunity not found or access denied.');
    }
}

async function listReceivedApplications(
    opportunityId,
    publisherUserId,
    {
        status = null,
        limit = 20,
        offset = 0
    } = {}
) {
    await verifyOpportunityOwnership(opportunityId, publisherUserId);

    const conditions = ['a.opportunity_id = ?'];
    const values = [opportunityId];

    if (status) {
        if (!ALLOWED_STATUSES.includes(status)) {
            throw new Error('Invalid application status filter.');
        }

        conditions.push('a.application_status = ?');
        values.push(status);
    }

    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT
            a.application_id,
            a.application_reference,
            a.application_status,
            a.cover_letter,
            a.submitted_at,
            a.updated_at,
            u.user_id AS applicant_user_id,
            u.full_name AS applicant_name,
            u.email AS applicant_email,
            u.phone AS applicant_phone
         FROM applications a
         INNER JOIN users u ON u.user_id = a.applicant_user_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY a.submitted_at DESC
         LIMIT ? OFFSET ?`,
        [...values, safeLimit, safeOffset]
    );

    return rows;
}

async function updateApplicationStatus({
    applicationId,
    publisherUserId,
    newStatus,
    notes = null
}) {
    if (!ALLOWED_STATUSES.includes(newStatus)) {
        throw new Error('Invalid application status.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT
                a.application_id,
                a.application_status,
                a.applicant_user_id,
                a.opportunity_id
             FROM applications a
             INNER JOIN opportunities o
                ON o.opportunity_id = a.opportunity_id
             WHERE a.application_id = ?
               AND o.publisher_user_id = ?
             LIMIT 1
             FOR UPDATE`,
            [applicationId, publisherUserId]
        );

        if (!rows.length) {
            throw new Error('Application not found or access denied.');
        }

        const application = rows[0];
        const previousStatus = application.application_status;

        if (previousStatus === 'withdrawn') {
            throw new Error('A withdrawn application cannot be changed.');
        }

        if (previousStatus === 'accepted' || previousStatus === 'rejected') {
            throw new Error('This application has already received a final decision.');
        }

        if (previousStatus === newStatus) {
            throw new Error('The application already has this status.');
        }

        await connection.query(
            `UPDATE applications
             SET application_status = ?,
                 updated_at = NOW()
             WHERE application_id = ?`,
            [newStatus, applicationId]
        );

        await connection.query(
            `INSERT INTO application_status_history
                (
                    application_id,
                    previous_status,
                    new_status,
                    changed_by,
                    notes,
                    changed_at
                )
             VALUES (?, ?, ?, ?, ?, NOW())`,
            [
                applicationId,
                previousStatus,
                newStatus,
                publisherUserId,
                notes
            ]
        );

        await connection.commit();

        return {
            success: true,
            applicationId,
            previousStatus,
            newStatus
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

async function getApplicationStatusHistory(applicationId, publisherUserId) {
    const [permission] = await db.query(
        `SELECT a.application_id
         FROM applications a
         INNER JOIN opportunities o
            ON o.opportunity_id = a.opportunity_id
         WHERE a.application_id = ?
           AND (
                o.publisher_user_id = ?
                OR a.applicant_user_id = ?
           )
         LIMIT 1`,
        [applicationId, publisherUserId, publisherUserId]
    );

    if (!permission.length) {
        throw new Error('Application not found or access denied.');
    }

    const [rows] = await db.query(
        `SELECT
            ash.*,
            u.full_name AS changed_by_name
         FROM application_status_history ash
         LEFT JOIN users u ON u.user_id = ash.changed_by
         WHERE ash.application_id = ?
         ORDER BY ash.changed_at DESC`,
        [applicationId]
    );

    return rows;
}

async function addApplicationNote({
    applicationId,
    authorUserId,
    noteText,
    visibility = 'private'
}) {
    if (!noteText || !String(noteText).trim()) {
        throw new Error('Note content is required.');
    }

    if (!['private', 'shared'].includes(visibility)) {
        throw new Error('Invalid note visibility.');
    }

    const [rows] = await db.query(
        `SELECT
            a.application_id,
            a.applicant_user_id,
            o.publisher_user_id
         FROM applications a
         INNER JOIN opportunities o
            ON o.opportunity_id = a.opportunity_id
         WHERE a.application_id = ?
         LIMIT 1`,
        [applicationId]
    );

    if (!rows.length) {
        throw new Error('Application not found.');
    }

    const application = rows[0];

    const isPublisher =
        Number(application.publisher_user_id) === Number(authorUserId);

    const isApplicant =
        Number(application.applicant_user_id) === Number(authorUserId);

    if (!isPublisher && !isApplicant) {
        throw new Error('You do not have permission to add a note to this application.');
    }

    if (isApplicant && visibility === 'private') {
        throw new Error('Applicants cannot create private publisher notes.');
    }

    const [result] = await db.query(
        `INSERT INTO application_notes
            (
                application_id,
                author_user_id,
                note_text,
                visibility,
                created_at
            )
         VALUES (?, ?, ?, ?, NOW())`,
        [
            applicationId,
            authorUserId,
            noteText.trim(),
            visibility
        ]
    );

    return {
        noteId: result.insertId,
        applicationId,
        visibility
    };
}

async function getApplicationNotes(applicationId, requesterUserId) {
    const [permission] = await db.query(
        `SELECT
            a.applicant_user_id,
            o.publisher_user_id
         FROM applications a
         INNER JOIN opportunities o
            ON o.opportunity_id = a.opportunity_id
         WHERE a.application_id = ?
         LIMIT 1`,
        [applicationId]
    );

    if (!permission.length) {
        throw new Error('Application not found.');
    }

    const application = permission[0];

    const isPublisher =
        Number(application.publisher_user_id) === Number(requesterUserId);

    const isApplicant =
        Number(application.applicant_user_id) === Number(requesterUserId);

    if (!isPublisher && !isApplicant) {
        throw new Error('You do not have permission to view these notes.');
    }

    const visibilityCondition = isPublisher
        ? ''
        : "AND an.visibility = 'shared'";

    const [rows] = await db.query(
        `SELECT
            an.*,
            u.full_name AS author_name
         FROM application_notes an
         INNER JOIN users u ON u.user_id = an.author_user_id
         WHERE an.application_id = ?
         ${visibilityCondition}
         ORDER BY an.created_at DESC`,
        [applicationId]
    );

    return rows;
}

async function getApplicationStatistics(opportunityId, publisherUserId) {
    await verifyOpportunityOwnership(opportunityId, publisherUserId);

    const [rows] = await db.query(
        `SELECT
            COUNT(*) AS total_applications,
            SUM(application_status = 'submitted') AS submitted,
            SUM(application_status = 'under_review') AS under_review,
            SUM(application_status = 'shortlisted') AS shortlisted,
            SUM(application_status = 'accepted') AS accepted,
            SUM(application_status = 'rejected') AS rejected,
            SUM(application_status = 'withdrawn') AS withdrawn
         FROM applications
         WHERE opportunity_id = ?`,
        [opportunityId]
    );

    const statistics = rows[0];

    for (const key of Object.keys(statistics)) {
        statistics[key] = Number(statistics[key] || 0);
    }

    return statistics;
}

module.exports = {
    listReceivedApplications,
    updateApplicationStatus,
    getApplicationStatusHistory,
    addApplicationNote,
    getApplicationNotes,
    getApplicationStatistics
};
