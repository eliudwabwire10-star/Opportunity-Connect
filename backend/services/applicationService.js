
const crypto = require('crypto');
const db = require('../config/db');

function generateApplicationReference() {
    return `OC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

async function submitApplication({
    opportunityId,
    applicantUserId,
    coverLetter = null,
    answers = [],
    documents = []
}) {
    if (!opportunityId || !applicantUserId) {
        throw new Error('Opportunity and applicant are required.');
    }

    if (!Array.isArray(answers) || !Array.isArray(documents)) {
        throw new Error('Answers and documents must be arrays.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [opportunities] = await connection.query(
            `SELECT opportunity_id, application_deadline, publication_status
             FROM opportunities
             WHERE opportunity_id = ?
             LIMIT 1
             FOR UPDATE`,
            [opportunityId]
        );

        if (!opportunities.length ||
            opportunities[0].publication_status !== 'published') {
            throw new Error('This opportunity is not available for applications.');
        }

        const opportunity = opportunities[0];

        if (
            opportunity.application_deadline &&
            new Date(opportunity.application_deadline).getTime() <
                new Date().setHours(0, 0, 0, 0)
        ) {
            throw new Error('The application deadline has passed.');
        }

        const [existing] = await connection.query(
            `SELECT application_id
             FROM applications
             WHERE opportunity_id = ?
               AND applicant_user_id = ?
             LIMIT 1`,
            [opportunityId, applicantUserId]
        );

        if (existing.length) {
            throw new Error('You have already submitted an application for this opportunity.');
        }

        const [forms] = await connection.query(
            `SELECT form_id
             FROM application_forms
             WHERE opportunity_id = ?
               AND is_active = 1
             LIMIT 1`,
            [opportunityId]
        );

        const formId = forms.length ? forms[0].form_id : null;

        const reference = generateApplicationReference();

        const [applicationResult] = await connection.query(
            `INSERT INTO applications
                (
                    opportunity_id,
                    applicant_user_id,
                    form_id,
                    application_reference,
                    application_status,
                    cover_letter,
                    submitted_at,
                    updated_at
                )
             VALUES (?, ?, ?, ?, 'submitted', ?, NOW(), NOW())`,
            [
                opportunityId,
                applicantUserId,
                formId,
                reference,
                coverLetter
            ]
        );

        const applicationId = applicationResult.insertId;

        if (formId) {
            const [questions] = await connection.query(
                `SELECT question_id, question_type, is_required
                 FROM application_questions
                 WHERE form_id = ?`,
                [formId]
            );

            const questionMap = new Map(
                questions.map(question => [
                    Number(question.question_id),
                    question
                ])
            );

            const submittedIds = new Set();

            for (const answer of answers) {
                const questionId = Number(answer.questionId);
                const question = questionMap.get(questionId);

                if (!question || submittedIds.has(questionId)) {
                    throw new Error('An answer refers to an invalid or repeated question.');
                }

                submittedIds.add(questionId);

                const answerValue = answer.answer;

                if (question.is_required &&
                    (answerValue === undefined ||
                     answerValue === null ||
                     answerValue === '')) {
                    throw new Error('A required application question has not been answered.');
                }

                await connection.query(
                    `INSERT INTO application_answers
                        (application_id, question_id, answer_text, answer_json)
                     VALUES (?, ?, ?, ?)`,
                    [
                        applicationId,
                        questionId,
                        typeof answerValue === 'string' ? answerValue : null,
                        typeof answerValue === 'string'
                            ? null
                            : JSON.stringify(answerValue ?? null)
                    ]
                );
            }

            for (const question of questions) {
                if (
                    question.is_required &&
                    !submittedIds.has(Number(question.question_id))
                ) {
                    throw new Error('Please answer all required application questions.');
                }
            }
        } else if (answers.length > 0) {
            throw new Error('This opportunity does not have an active application form.');
        }

        for (const document of documents) {
            if (!document.documentName || !document.documentUrl) {
                throw new Error('Each application document needs a name and URL.');
            }

            await connection.query(
                `INSERT INTO application_documents
                    (
                        application_id,
                        document_name,
                        document_type,
                        document_url,
                        uploaded_at
                    )
                 VALUES (?, ?, ?, ?, NOW())`,
                [
                    applicationId,
                    document.documentName,
                    document.documentType || null,
                    document.documentUrl
                ]
            );
        }

        await connection.commit();

        return {
            applicationId,
            applicationReference: reference,
            applicationStatus: 'submitted',
            message: 'Application submitted successfully.'
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

async function getApplicationById(applicationId, requesterUserId) {
    const [rows] = await db.query(
        `SELECT
            a.*,
            o.title AS opportunity_title,
            o.publisher_user_id,
            u.full_name AS applicant_name,
            u.email AS applicant_email
         FROM applications a
         INNER JOIN opportunities o ON o.opportunity_id = a.opportunity_id
         INNER JOIN users u ON u.user_id = a.applicant_user_id
         WHERE a.application_id = ?
           AND (
                a.applicant_user_id = ?
                OR o.publisher_user_id = ?
           )
         LIMIT 1`,
        [applicationId, requesterUserId, requesterUserId]
    );

    if (!rows.length) return null;

    const application = rows[0];

    const [answers] = await db.query(
        `SELECT
            aa.answer_id,
            aa.question_id,
            aa.answer_text,
            aa.answer_json,
            aq.question_text,
            aq.question_type
         FROM application_answers aa
         LEFT JOIN application_questions aq
            ON aq.question_id = aa.question_id
         WHERE aa.application_id = ?`,
        [applicationId]
    );

    const [documents] = await db.query(
        `SELECT *
         FROM application_documents
         WHERE application_id = ?
         ORDER BY uploaded_at ASC`,
        [applicationId]
    );

    return {
        ...application,
        answers: answers.map(answer => ({
            ...answer,
            answer_json: typeof answer.answer_json === 'string'
                ? JSON.parse(answer.answer_json)
                : answer.answer_json
        })),
        documents
    };
}

async function listMyApplications(userId, {
    limit = 20,
    offset = 0
} = {}) {
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);
    const safeOffset = Math.max(Number(offset) || 0, 0);

    const [rows] = await db.query(
        `SELECT
            a.application_id,
            a.application_reference,
            a.application_status,
            a.submitted_at,
            a.updated_at,
            o.opportunity_id,
            o.title AS opportunity_title,
            o.application_deadline,
            org.organisation_name
         FROM applications a
         INNER JOIN opportunities o ON o.opportunity_id = a.opportunity_id
         LEFT JOIN organisations org
            ON org.organisation_id = o.organisation_id
         WHERE a.applicant_user_id = ?
         ORDER BY a.submitted_at DESC
         LIMIT ? OFFSET ?`,
        [userId, safeLimit, safeOffset]
    );

    return rows;
}

async function withdrawApplication(applicationId, userId) {
    const [rows] = await db.query(
        `SELECT application_status
         FROM applications
         WHERE application_id = ?
           AND applicant_user_id = ?
         LIMIT 1`,
        [applicationId, userId]
    );

    if (!rows.length) {
        throw new Error('Application not found.');
    }

    if (['withdrawn', 'rejected', 'accepted'].includes(rows[0].application_status)) {
        throw new Error('This application can no longer be withdrawn.');
    }

    await db.query(
        `UPDATE applications
         SET application_status = 'withdrawn',
             updated_at = NOW()
         WHERE application_id = ?
           AND applicant_user_id = ?`,
        [applicationId, userId]
    );

    return { success: true, message: 'Application withdrawn successfully.' };
}

module.exports = {
    submitApplication,
    getApplicationById,
    listMyApplications,
    withdrawApplication
};
