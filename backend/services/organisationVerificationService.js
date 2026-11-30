
const db = require('../config/db');

async function submitVerification({
    organisationId,
    userId,
    documentUrl,
    documentType
}) {
    if (!organisationId || !userId || !documentUrl || !documentType) {
        throw new Error('Organisation, user, document URL and document type are required.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [membership] = await connection.query(
            `SELECT organisation_member_id
             FROM organisation_members
             WHERE organisation_id = ?
               AND user_id = ?
               AND member_role IN ('owner', 'admin')
               AND membership_status = 'active'
             LIMIT 1
             FOR UPDATE`,
            [organisationId, userId]
        );

        if (!membership.length) {
            throw new Error('You are not authorised to submit verification for this organisation.');
        }

        const [result] = await connection.query(
            `INSERT INTO organisation_verifications
                (
                    organisation_id,
                    document_url,
                    document_type,
                    review_status,
                    submitted_at
                )
             VALUES (?, ?, ?, 'pending', NOW())`,
            [
                organisationId,
                String(documentUrl).trim(),
                String(documentType).trim()
            ]
        );

        await connection.query(
            `UPDATE organisations
             SET verification_status = 'pending'
             WHERE organisation_id = ?`,
            [organisationId]
        );

        await connection.commit();

        return {
            verificationId: result.insertId,
            organisationId,
            reviewStatus: 'pending'
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

async function getVerificationHistory(organisationId, userId) {
    const [membership] = await db.query(
        `SELECT organisation_member_id
         FROM organisation_members
         WHERE organisation_id = ?
           AND user_id = ?
           AND membership_status = 'active'
         LIMIT 1`,
        [organisationId, userId]
    );

    if (!membership.length) {
        throw new Error('You do not have access to this organisation.');
    }

    const [rows] = await db.query(
        `SELECT *
         FROM organisation_verifications
         WHERE organisation_id = ?
         ORDER BY submitted_at DESC`,
        [organisationId]
    );

    return rows;
}

async function getPendingVerifications({
    limit = 20,
    offset = 0
} = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT
            ov.*,
            o.organisation_name,
            o.organisation_type,
            o.email,
            o.phone
         FROM organisation_verifications ov
         INNER JOIN organisations o
            ON o.organisation_id = ov.organisation_id
         WHERE ov.review_status = 'pending'
         ORDER BY ov.submitted_at ASC
         LIMIT ? OFFSET ?`,
        [safeLimit, safeOffset]
    );

    return rows;
}

async function reviewVerification({
    verificationId,
    reviewerId,
    reviewStatus,
    reviewNotes = null
}) {
    if (!['approved', 'rejected'].includes(reviewStatus)) {
        throw new Error('Review status must be approved or rejected.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [records] = await connection.query(
            `SELECT
                verification_id,
                organisation_id,
                review_status
             FROM organisation_verifications
             WHERE verification_id = ?
             LIMIT 1
             FOR UPDATE`,
            [verificationId]
        );

        if (!records.length) {
            throw new Error('Verification record not found.');
        }

        if (records[0].review_status !== 'pending') {
            throw new Error('This verification has already been reviewed.');
        }

        const organisationId = records[0].organisation_id;

        await connection.query(
            `UPDATE organisation_verifications
             SET review_status = ?,
                 reviewed_by = ?,
                 reviewed_at = NOW(),
                 review_notes = ?
             WHERE verification_id = ?`,
            [
                reviewStatus,
                reviewerId,
                reviewNotes,
                verificationId
            ]
        );

        // The review table uses "approved"; the organisation table
        // uses "verified". These ENUMs intentionally differ.
        const organisationStatus = reviewStatus === 'approved'
            ? 'verified'
            : 'rejected';

        await connection.query(
            `UPDATE organisations
             SET verification_status = ?
             WHERE organisation_id = ?`,
            [organisationStatus, organisationId]
        );

        await connection.commit();

        return {
            success: true,
            verificationId,
            reviewStatus,
            organisationVerificationStatus: organisationStatus
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

module.exports = {
    submitVerification,
    getVerificationHistory,
    getPendingVerifications,
    reviewVerification
};
