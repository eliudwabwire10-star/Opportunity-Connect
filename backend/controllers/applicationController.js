const applicationService = require('../services/applicationService');
const managementService = require('../services/applicationManagementService');

async function submitApplication(req, res, next) {
    try {
        const application = await applicationService.submitApplication({
            opportunityId: req.params.opportunityId,
            applicantUserId: req.user.userId,
            coverLetter: req.body.coverLetter || null,
            answers: req.body.answers || [],
            documents: req.body.documents || []
        });
        res.status(201).json({ success: true, message: 'Application submitted.', application });
    } catch (error) { next(error); }
}

async function getMyApplications(req, res, next) {
    try {
        const applications = await applicationService.listMyApplications(
            req.user.userId,
            req.query
        );
        res.json({ success: true, applications });
    } catch (error) { next(error); }
}

async function getApplication(req, res, next) {
    try {
        const application = await applicationService.getApplicationById(
            req.params.applicationId,
            req.user.userId
        );
        res.json({ success: true, application });
    } catch (error) { next(error); }
}

async function withdrawApplication(req, res, next) {
    try {
        const result = await applicationService.withdrawApplication(
            req.params.applicationId,
            req.user.userId
        );
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function listReceivedApplications(req, res, next) {
    try {
        const applications = await managementService.listReceivedApplications(
            req.params.opportunityId,
            req.user.userId,
            req.query
        );
        res.json({ success: true, applications });
    } catch (error) { next(error); }
}

async function updateApplicationStatus(req, res, next) {
    try {
        const result = await managementService.updateApplicationStatus({
            applicationId: req.params.applicationId,
            publisherUserId: req.user.userId,
            newStatus: req.body.newStatus,
            notes: req.body.notes || null
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function getApplicationStatusHistory(req, res, next) {
    try {
        const history = await managementService.getApplicationStatusHistory(
            req.params.applicationId,
            req.user.userId
        );
        res.json({ success: true, history });
    } catch (error) { next(error); }
}

async function addApplicationNote(req, res, next) {
    try {
        const note = await managementService.addApplicationNote({
            applicationId: req.params.applicationId,
            authorUserId: req.user.userId,
            noteText: req.body.noteText,
            visibility: req.body.visibility || 'internal'
        });
        res.status(201).json({ success: true, note });
    } catch (error) { next(error); }
}

async function getApplicationNotes(req, res, next) {
    try {
        const notes = await managementService.getApplicationNotes(
            req.params.applicationId,
            req.user.userId
        );
        res.json({ success: true, notes });
    } catch (error) { next(error); }
}

async function getApplicationStatistics(req, res, next) {
    try {
        const statistics = await managementService.getApplicationStatistics(
            req.params.opportunityId,
            req.user.userId
        );
        res.json({ success: true, statistics });
    } catch (error) { next(error); }
}

module.exports = {
    submitApplication,
    getMyApplications,
    getApplication,
    withdrawApplication,
    listReceivedApplications,
    updateApplicationStatus,
    getApplicationStatusHistory,
    addApplicationNote,
    getApplicationNotes,
    getApplicationStatistics
};
