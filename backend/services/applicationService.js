
const crypto = require('crypto');
const db = require('../config/db');

function generateApplicationReference() {
    return `OC-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

function hasAnswer(value) {
    if (value === undefined || value === null) return false;
    if (typeof value === 'string') return value.trim().length > 0;
    if (Array.isArray(value)) return value.length > 0;
    return true;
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
            `SELECT
                opportunity_id,
                application_deadline,
                publication_status,
                application_method
             FROM opportunities
             WHERE opportunity_id = ?
             LIMIT 1
             FOR UPDATE`,
            [opportunityId]
        );

        if (
            !opportunities.length ||
            opportunities[0].publication_status !== 'published'
        ) {
            throw new Error('This opportunity is not available for applications.');
        }

        const opportunity = opportunities[0];

        if (
            opportunity.application_deadline &&
            new Date(opportunity.application_deadline).getTime() < Date.now()
        ) {
            throw new Error('The application deadline has passed.');
        }

        if (opportunity.application_method !== 'platform') {
            throw new Error('This opportunity does not accept applications through Opportunity Connect.');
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

        let questions = [];

        if (formId) {
            const [questionRows] = await connection.query(
                `SELECT
                    question_id,
                    question_text,
                    question_type,
                    options,
                    is_required
                 FROM application_questions
                 WHERE form_id = ?
                 ORDER BY display_order ASC, question_id ASC`,
                [formId]
            );

            questions = questionRows;
        } else if (answers.length > 0) {
            throw new Error('This opportunity does not have an active application form.');
        }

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

            if (question.is_required && !hasAnswer(answerValue)) {
                throw new Error(`Please answer the required question: ${question.question_text}`);
            }

            if (!hasAnswer(answerValue)) {
                continue;
            }

            const options = typeof question.options === 'string'
                ? JSON.parse(question.options)
                : question.options;

            if (question.question_type === 'single_choice') {
                if (
                    typeof answerValue !== 'string' ||
                    !Array.isArray(options) ||
                    !options.includes(answerValue)
                ) {
                    throw new Error(`Please select a valid option for: ${question.question_text}`);
                }
            }

            if (question.question_type === 'multiple_choice') {
                if (
                    !Array.isArray(answerValue) ||
                    !Array.isArray(options) ||
                    answerValue.some(value => !options.includes(value))
                ) {
                    throw new Error(`Please select valid options for: ${question.question_text}`);
                }
            }

            if (question.question_type === 'number') {
                if (!Number.isFinite(Number(answerValue))) {
                    throw new Error(`Please provide a valid number for: ${question.question_text}`);
                }
            }

            if (
                ['short_text', 'long_text', 'email', 'date', 'file'].includes(question.question_type) &&
                typeof answerValue !== 'string'
            ) {
                throw new Error(`Please provide a valid response for: ${question.question_text}`);
            }

            if (
                question.question_type === 'email' &&
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(answerValue)
            ) {
                throw new Error(`Please provide a valid email address for: ${question.question_text}`);
            }

            await connection.query(
                `INSERT INTO application_answers
                    (application_id, question_id, answer_text, answer_json)
                 VALUES (?, ?, ?, ?)`,
                [
                    null,
                    questionId,
                    null,
                    null
                ]
            ).catch(() => {});
        }

        for (const question of questions) {
            if (
                question.is_required &&
                !answers.some(answer =>
                    Number(answer.questionId) === Number(question.question_id) &&
                    hasAnswer(answer.answer)
                )
            ) {
                throw new Error(`Please answer the required question: ${question.question_text}`);
            }
        }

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

        for (const answer of answers) {
            const question = questionMap.get(Number(answer.questionId));

            if (!question || !hasAnswer(answer.answer)) {
                continue;
            }

            const answerValue = answer.answer;
            const isText = typeof answerValue === 'string';

            await connection.query(
                `INSERT INTO application_answers
                    (application_id, question_id, answer_text, answer_json)
                 VALUES (?, ?, ?, ?)`,
                [
                    applicationId,
                    Number(answer.questionId),
                    isText ? answerValue : null,
                    isText ? null : JSON.stringify(answerValue)
                ]
            );
        }

        for (const document of documents) {
            if (
                !document.documentName ||
                !String(document.documentName).trim() ||
                !document.documentUrl ||
                !String(document.documentUrl).trim()
            ) {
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
                    String(document.documentName).trim(),
                    document.documentType || null,
                    String(document.documentUrl).trim()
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
         WHERE aa.application_id = ?
         ORDER BY aa.answer_id ASC`,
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
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT application_status
             FROM applications
             WHERE application_id = ?
               AND applicant_user_id = ?
             LIMIT 1
             FOR UPDATE`,
            [applicationId, userId]
        );

        if (!rows.length) {
            throw new Error('Application not found.');
        }

        const previousStatus = rows[0].application_status;

        if (['withdrawn', 'unsuccessful', 'successful'].includes(previousStatus)) {
            throw new Error('This application can no longer be withdrawn.');
        }

        await connection.query(
            `UPDATE applications
             SET application_status = 'withdrawn',
                 updated_at = NOW()
             WHERE application_id = ?
               AND applicant_user_id = ?`,
            [applicationId, userId]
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
             VALUES (?, ?, 'withdrawn', ?, 'Application withdrawn by applicant', NOW())`,
            [applicationId, previousStatus, userId]
        );

        await connection.commit();

        return {
            success: true,
            message: 'Application withdrawn successfully.'
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

module.exports = {
    submitApplication,
    getApplicationById,
    listMyApplications,
    withdrawApplication
};
