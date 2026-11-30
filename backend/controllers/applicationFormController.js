const service = require('../services/applicationFormService');

async function createForm(req, res, next) {
    try {
        const form = await service.createForm(
            req.user.userId,
            req.params.opportunityId,
            req.body
        );
        res.status(201).json({ success: true, form });
    } catch (error) { next(error); }
}

async function getForm(req, res, next) {
    try {
        const form = await service.getFormById(req.params.formId);
        if (!form) return res.status(404).json({ success: false, message: 'Form not found.' });
        res.json({ success: true, form });
    } catch (error) { next(error); }
}

async function getActiveForm(req, res, next) {
    try {
        const form = await service.getActiveFormForOpportunity(req.params.opportunityId);
        res.json({ success: true, form });
    } catch (error) { next(error); }
}

async function addQuestion(req, res, next) {
    try {
        const question = await service.addQuestion(
            req.user.userId,
            req.params.formId,
            req.body
        );
        res.status(201).json({ success: true, question });
    } catch (error) { next(error); }
}

async function updateQuestion(req, res, next) {
    try {
        const question = await service.updateQuestion(
            req.user.userId,
            req.params.questionId,
            req.body
        );
        res.json({ success: true, question });
    } catch (error) { next(error); }
}

async function deleteQuestion(req, res, next) {
    try {
        await service.deleteQuestion(req.user.userId, req.params.questionId);
        res.json({ success: true, message: 'Question deleted.' });
    } catch (error) { next(error); }
}

async function deactivateForm(req, res, next) {
    try {
        await service.deactivateForm(req.user.userId, req.params.formId);
        res.json({ success: true, message: 'Form deactivated.' });
    } catch (error) { next(error); }
}

module.exports = {
    createForm,
    getForm,
    getActiveForm,
    addQuestion,
    updateQuestion,
    deleteQuestion,
    deactivateForm
};
