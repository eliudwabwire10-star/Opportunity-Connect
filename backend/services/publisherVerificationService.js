
const db = require('../config/db');

async function submitDocument({
    publisherProfileId,
    userId,
    documentType,
    documentUrl
}) {
    if (!publisherProfileId || !documentType || !documentUrl) {
        throw new Error('Publisher profile, document type and document URL are required.');
    }

    const [profiles] = await db.query(
        `SELECT publisher_profile_id
         FROM publisher_profiles
         WHERE publisher_profile_id = ?
           AND user_id = ?
         LIMIT 1`,
        [publisherProfileId, userId]
    );

    if (profiles.length === 0) {
        throw new Error('Publisher profile not found or access denied.');
    }

    const [result] = await db.query(
        `INSERT INTO publisher_documents
            (
                publisher_profile_id,
                document_type,
                document_url,
                verification_status,
                uploaded_at
            )
         VALUES (?, ?, ?, 'pending', NOW())`,
        [publisherProfileId, documentType, documentUrl]
    );

    return {
        documentId: result.insertId,
        publisherProfileId,
        verificationStatus: 'pending'
    };
}

async function getPublisherDocuments(publisherProfileId, userId) {
    const [profiles] = await db.query(
        `SELECT publisher_profile_id
         FROM publisher_profiles
         WHERE publisher_profile_id = ?
           AND user_id = ?
         LIMIT 1`,
        [publisherProfileId, userId]
    );

    if (profiles.length === 0) {
        throw new Error('Publisher profile not found or access denied.');
    }

    const [rows] = await db.query(
        `SELECT *
         FROM publisher_documents
         WHERE publisher_profile_id = ?
         ORDER BY uploaded_at DESC`,
        [publisherProfileId]
    );

    return rows;
}

async function getPendingDocuments({ limit = 20, offset = 0 } = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT
            pd.*,
            pp.user_id,
            pp.display_name,
            pp.publisher_type,
            u.full_name,
            u.email
         FROM publisher_documents pd
         INNER JOIN publisher_profiles pp
            ON pp.publisher_profile_id = pd.publisher_profile_id
         INNER JOIN users u ON u.user_id = pp.user_id
         WHERE pd.verification_status = 'pending'
         ORDER BY pd.uploaded_at ASC
         LIMIT ? OFFSET ?`,
        [safeLimit, safeOffset]
    );

    return rows;
}

async function reviewDocument({
    documentId,
    reviewerId,
    verificationStatus
}) {
    if (!['approved', 'rejected'].includes(verificationStatus)) {
        throw new Error('Verification status must be approved or rejected.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [documents] = await connection.query(
            `SELECT document_id, publisher_profile_id, verification_status
             FROM publisher_documents
             WHERE document_id = ?
             LIMIT 1
             FOR UPDATE`,
            [documentId]
        );

        if (documents.length === 0) {
            throw new Error('Publisher document not found.');
        }

        if (documents[0].verification_status !== 'pending') {
            throw new Error('This document has already been reviewed.');
        }

        await connection.query(
            `UPDATE publisher_documents
             SET verification_status = ?
             WHERE document_id = ?`,
            [verificationStatus, documentId]
        );

        const [remaining] = await connection.query(
            `SELECT COUNT(*) AS pending_count
             FROM publisher_documents
             WHERE publisher_profile_id = ?
               AND verification_status = 'pending'`,
            [documents[0].publisher_profile_id]
        );

        const [rejected] = await connection.query(
            `SELECT COUNT(*) AS rejected_count
             FROM publisher_documents
             WHERE publisher_profile_id = ?
               AND verification_status = 'rejected'`,
            [documents[0].publisher_profile_id]
        );

        let profileStatus = 'pending';

        if (
            Number(remaining[0].pending_count) === 0 &&
            Number(rejected[0].rejected_count) === 0
        ) {
            profileStatus = 'approved';
        } else if (Number(rejected[0].rejected_count) > 0) {
            profileStatus = 'rejected';
        }

        await connection.query(
            `UPDATE publisher_profiles
             SET verification_status = ?
             WHERE publisher_profile_id = ?`,
            [profileStatus, documents[0].publisher_profile_id]
        );

        await connection.commit();

        return {
            success: true,
            documentId,
            verificationStatus,
            publisherVerificationStatus: profileStatus
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

module.exports = {
    submitDocument,
    getPublisherDocuments,
    getPendingDocuments,
    reviewDocument
};
