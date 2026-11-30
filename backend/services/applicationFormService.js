
const db = require('../config/db');

const ALLOWED_QUESTION_TYPES = [
    'short_text',
    'long_text',
    'number',
    'date',
    'single_choice',
    'multiple_choice',
    'file',
    'email'
];

const CHOICE_TYPES = ['single_choice', 'multiple_choice'];

function validateQuestionOptions(questionType, options) {
    if (CHOICE_TYPES.includes(questionType)) {
        if (!Array.isArray(options) || options.length === 0) {
            throw new Error('Choice questions require at least one answer option.');
        }

        const cleanedOptions = options.map(option =>
            String(option).trim()
        );

        if (cleanedOptions.some(option => !option)) {
            throw new Error('Answer options cannot be empty.');
        }

        if (new Set(cleanedOptions.map(option => option.toLowerCase())).size !== cleanedOptions.length) {
            throw new Error('Answer options must not contain duplicates.');
        }

        return cleanedOptions;
    }

    if (options !== null && options !== undefined) {
        throw new Error('Options are only permitted for choice questions.');
    }

    return null;
}

async function verifyOpportunityOwnership(connection, opportunityId, userId) {
    const [rows] = await connection.query(
        `SELECT opportunity_id
         FROM opportunities
         WHERE opportunity_id = ?
           AND publisher_user_id = ?
         LIMIT 1`,
        [opportunityId, userId]
    );

    if (!rows.length) {
        throw new Error('Opportunity not found or you do not have permission.');
    }
}

async function createForm(userId, opportunityId, {
    formTitle,
    instructions = null
}) {
    if (!formTitle || !String(formTitle).trim()) {
        throw new Error('Application form title is required.');
    }

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        await verifyOpportunityOwnership(connection, opportunityId, userId);

        const [existing] = await connection.query(
            `SELECT form_id
             FROM application_forms
             WHERE opportunity_id = ?
               AND is_active = 1
             LIMIT 1
             FOR UPDATE`,
            [opportunityId]
        );

        if (existing.length) {
            throw new Error('This opportunity already has an active application form.');
        }

        const [result] = await connection.query(
            `INSERT INTO application_forms
                (opportunity_id, form_title, instructions, is_active, created_at)
             VALUES (?, ?, ?, 1, NOW())`,
            [opportunityId, String(formTitle).trim(), instructions]
        );

        await connection.commit();

        return getFormById(result.insertId);

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

async function getFormById(formId) {
    const [forms] = await db.query(
        `SELECT *
         FROM application_forms
         WHERE form_id = ?
         LIMIT 1`,
        [formId]
    );

    if (!forms.length) return null;

    const [questions] = await db.query(
        `SELECT *
         FROM application_questions
         WHERE form_id = ?
         ORDER BY display_order ASC, question_id ASC`,
        [formId]
    );

    return {
        ...forms[0],
        questions: questions.map(question => ({
            ...question,
            options: typeof question.options === 'string'
                ? JSON.parse(question.options)
                : question.options
        }))
    };
}

async function getActiveFormForOpportunity(opportunityId) {
    const [rows] = await db.query(
        `SELECT form_id
         FROM application_forms
         WHERE opportunity_id = ?
           AND is_active = 1
         LIMIT 1`,
        [opportunityId]
    );

    if (!rows.length) return null;

    return getFormById(rows[0].form_id);
}

async function addQuestion(userId, formId, {
    questionText,
    questionType,
    options = null,
    isRequired = true,
    displayOrder = 0
}) {
    if (!questionText || !String(questionText).trim()) {
        throw new Error('Question text is required.');
    }

    if (!ALLOWED_QUESTION_TYPES.includes(questionType)) {
        throw new Error('Invalid application question type.');
    }

    const cleanedOptions = validateQuestionOptions(questionType, options);

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [forms] = await connection.query(
            `SELECT af.form_id
             FROM application_forms af
             INNER JOIN opportunities o
                ON o.opportunity_id = af.opportunity_id
             WHERE af.form_id = ?
               AND o.publisher_user_id = ?
             LIMIT 1
             FOR UPDATE`,
            [formId, userId]
        );

        if (!forms.length) {
            throw new Error('Application form not found or access denied.');
        }

        const [result] = await connection.query(
            `INSERT INTO application_questions
                (
                    form_id,
                    question_text,
                    question_type,
                    options,
                    is_required,
                    display_order
                )
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                formId,
                String(questionText).trim(),
                questionType,
                cleanedOptions ? JSON.stringify(cleanedOptions) : null,
                isRequired ? 1 : 0,
                Math.max(0, Number.parseInt(displayOrder, 10) || 0)
            ]
        );

        await connection.commit();

        return {
            questionId: result.insertId,
            formId,
            questionText: String(questionText).trim(),
            questionType,
            options: cleanedOptions,
            isRequired: Boolean(isRequired)
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

async function updateQuestion(userId, questionId, data) {
    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [existingRows] = await connection.query(
            `SELECT aq.*
             FROM application_questions aq
             INNER JOIN application_forms af ON af.form_id = aq.form_id
             INNER JOIN opportunities o ON o.opportunity_id = af.opportunity_id
             WHERE aq.question_id = ?
               AND o.publisher_user_id = ?
             LIMIT 1
             FOR UPDATE`,
            [questionId, userId]
        );

        if (!existingRows.length) {
            throw new Error('Question not found or access denied.');
        }

        const existing = existingRows[0];
        const newType = data.questionType !== undefined
            ? data.questionType
            : existing.question_type;

        if (!ALLOWED_QUESTION_TYPES.includes(newType)) {
            throw new Error('Invalid question type.');
        }

        const currentOptions = typeof existing.options === 'string'
            ? JSON.parse(existing.options)
            : existing.options;

        const newOptions = data.options !== undefined
            ? data.options
            : currentOptions;

        const cleanedOptions = validateQuestionOptions(newType, newOptions);

        const updates = [];
        const values = [];

        if (data.questionText !== undefined) {
            if (!String(data.questionText).trim()) {
                throw new Error('Question text cannot be empty.');
            }

            updates.push('question_text = ?');
            values.push(String(data.questionText).trim());
        }

        if (data.questionType !== undefined) {
            updates.push('question_type = ?');
            values.push(newType);
        }

        if (data.options !== undefined || data.questionType !== undefined) {
            updates.push('options = ?');
            values.push(cleanedOptions ? JSON.stringify(cleanedOptions) : null);
        }

        if (data.isRequired !== undefined) {
            updates.push('is_required = ?');
            values.push(data.isRequired ? 1 : 0);
        }

        if (data.displayOrder !== undefined) {
            updates.push('display_order = ?');
            values.push(Math.max(0, Number.parseInt(data.displayOrder, 10) || 0));
        }

        if (!updates.length) {
            throw new Error('No question changes were provided.');
        }

        await connection.query(
            `UPDATE application_questions
             SET ${updates.join(', ')}
             WHERE question_id = ?`,
            [...values, questionId]
        );

        await connection.commit();

        return { success: true };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

async function deleteQuestion(userId, questionId) {
    const [result] = await db.query(
        `DELETE aq
         FROM application_questions aq
         INNER JOIN application_forms af ON af.form_id = aq.form_id
         INNER JOIN opportunities o ON o.opportunity_id = af.opportunity_id
         WHERE aq.question_id = ?
           AND o.publisher_user_id = ?`,
        [questionId, userId]
    );

    if (!result.affectedRows) {
        throw new Error('Question not found or access denied.');
    }

    return { success: true };
}

async function deactivateForm(userId, formId) {
    const [result] = await db.query(
        `UPDATE application_forms af
         INNER JOIN opportunities o ON o.opportunity_id = af.opportunity_id
         SET af.is_active = 0
         WHERE af.form_id = ?
           AND o.publisher_user_id = ?`,
        [formId, userId]
    );

    if (!result.affectedRows) {
        throw new Error('Application form not found or access denied.');
    }

    return { success: true };
}

module.exports = {
    createForm,
    getFormById,
    getActiveFormForOpportunity,
    addQuestion,
    updateQuestion,
    deleteQuestion,
    deactivateForm
};
