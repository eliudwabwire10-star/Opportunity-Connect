
const db = require('../config/db');

async function submitDocument({
    publisherProfileId,
    userId,
    documentType,
    documentUrl
}) {
    if (!publisherProfileId || !userId || !documentType || !documentUrl) {
        throw new Error('Publisher profile, user, document type and document URL are required.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [profiles] = await connection.query(
            `SELECT publisher_profile_id, verification_status
             FROM publisher_profiles
             WHERE publisher_profile_id = ?
               AND user_id = ?
             LIMIT 1
             FOR UPDATE`,
            [publisherProfileId, userId]
        );

        if (!profiles.length) {
            throw new Error('Publisher profile not found or access denied.');
        }

        const [result] = await connection.query(
            `INSERT INTO publisher_documents
                (
                    publisher_profile_id,
                    document_type,
                    document_url,
                    verification_status,
                    uploaded_at
                )
             VALUES (?, ?, ?, 'pending', NOW())`,
            [
                publisherProfileId,
                String(documentType).trim(),
                String(documentUrl).trim()
            ]
        );

        await connection.query(
            `UPDATE publisher_profiles
             SET verification_status = 'pending'
             WHERE publisher_profile_id = ?`,
            [publisherProfileId]
        );

        await connection.commit();

        return {
            documentId: result.insertId,
            publisherProfileId,
            verificationStatus: 'pending'
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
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

    if (!profiles.length) {
        throw new Error('Publisher profile not found or access denied.');
    }

    const [rows] = await db.query(
        `SELECT
            document_id,
            publisher_profile_id,
            document_type,
            document_url,
            verification_status,
            uploaded_at
         FROM publisher_documents
         WHERE publisher_profile_id = ?
         ORDER BY uploaded_at DESC`,
        [publisherProfileId]
    );

    return rows;
}

async function getPendingDocuments({
    limit = 20,
    offset = 0
} = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT
            pd.*,
            pp.user_id,
            pp.display_name,
            pp.publisher_type,
            pp.verification_status AS profile_verification_status,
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
        throw new Error('Document verification status must be approved or rejected.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [documents] = await connection.query(
            `SELECT
                document_id,
                publisher_profile_id,
                verification_status
             FROM publisher_documents
             WHERE document_id = ?
             LIMIT 1
             FOR UPDATE`,
            [documentId]
        );

        if (!documents.length) {
            throw new Error('Publisher document not found.');
        }

        const document = documents[0];

        if (document.verification_status !== 'pending') {
            throw new Error('This document has already been reviewed.');
        }

        await connection.query(
            `UPDATE publisher_documents
             SET verification_status = ?
             WHERE document_id = ?`,
            [verificationStatus, documentId]
        );

        const [counts] = await connection.query(
            `SELECT
                COUNT(*) AS total_documents,
                SUM(verification_status = 'pending') AS pending_count,
                SUM(verification_status = 'rejected') AS rejected_count,
                SUM(verification_status = 'approved') AS approved_count
             FROM publisher_documents
             WHERE publisher_profile_id = ?`,
            [document.publisher_profile_id]
        );

        const total = Number(counts[0].total_documents || 0);
        const pending = Number(counts[0].pending_count || 0);
        const rejected = Number(counts[0].rejected_count || 0);
        const approved = Number(counts[0].approved_count || 0);

        let profileStatus = 'pending';

        if (rejected > 0) {
            profileStatus = 'rejected';
        } else if (total > 0 && pending === 0 && approved === total) {
            // The publisher profile ENUM uses "verified", not "approved".
            profileStatus = 'verified';
        }

        await connection.query(
            `UPDATE publisher_profiles
             SET verification_status = ?
             WHERE publisher_profile_id = ?`,
            [profileStatus, document.publisher_profile_id]
        );

        await connection.commit();

        return {
            success: true,
            documentId,
            documentVerificationStatus: verificationStatus,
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
