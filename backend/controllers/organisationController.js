const service = require('../services/organisationService');
const verificationService = require('../services/organisationVerificationService');

async function createOrganisation(req, res, next) {
    try {
        const organisation = await service.createOrganisation(req.body, req.user.userId);
        res.status(201).json({ success: true, organisation });
    } catch (error) { next(error); }
}

async function getOrganisation(req, res, next) {
    try {
        const organisation = await service.getOrganisationById(req.params.organisationId);
        if (!organisation) return res.status(404).json({ success: false, message: 'Organisation not found.' });
        res.json({ success: true, organisation });
    } catch (error) { next(error); }
}

async function updateOrganisation(req, res, next) {
    try {
        const organisation = await service.updateOrganisation(
            req.params.organisationId, req.user.userId, req.body
        );
        res.json({ success: true, organisation });
    } catch (error) { next(error); }
}

async function addMember(req, res, next) {
    try {
        const result = await service.addMember(
            req.params.organisationId,
            req.user.userId,
            req.body.memberUserId,
            req.body.memberRole || 'member'
        );
        res.status(201).json({ success: true, result });
    } catch (error) { next(error); }
}

async function getMembers(req, res, next) {
    try {
        const members = await service.getOrganisationMembers(
            req.params.organisationId, req.user.userId
        );
        res.json({ success: true, members });
    } catch (error) { next(error); }
}

async function updateMemberRole(req, res, next) {
    try {
        const result = await service.updateMemberRole(
            req.params.organisationId,
            req.user.userId,
            req.params.memberUserId,
            req.body.memberRole
        );
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function removeMember(req, res, next) {
    try {
        const result = await service.removeMember(
            req.params.organisationId,
            req.user.userId,
            req.params.memberUserId
        );
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function getMyOrganisations(req, res, next) {
    try {
        const organisations = await service.listUserOrganisations(req.user.userId);
        res.json({ success: true, organisations });
    } catch (error) { next(error); }
}

async function submitVerification(req, res, next) {
    try {
        const result = await verificationService.submitVerification({
            organisationId: req.params.organisationId,
            userId: req.user.userId,
            documentUrl: req.body.documentUrl,
            documentType: req.body.documentType
        });
        res.status(201).json({ success: true, result });
    } catch (error) { next(error); }
}

async function getVerificationHistory(req, res, next) {
    try {
        const history = await verificationService.getVerificationHistory(
            req.params.organisationId, req.user.userId
        );
        res.json({ success: true, history });
    } catch (error) { next(error); }
}

async function getPendingVerifications(req, res, next) {
    try {
        const verifications = await verificationService.getPendingVerifications(req.query);
        res.json({ success: true, verifications });
    } catch (error) { next(error); }
}

async function reviewVerification(req, res, next) {
    try {
        const result = await verificationService.reviewVerification({
            verificationId: req.params.verificationId,
            reviewerId: req.user.userId,
            reviewStatus: req.body.reviewStatus,
            reviewNotes: req.body.reviewNotes || null
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

module.exports = {
    createOrganisation,
    getOrganisation,
    updateOrganisation,
    addMember,
    getMembers,
    updateMemberRole,
    removeMember,
    getMyOrganisations,
    submitVerification,
    getVerificationHistory,
    getPendingVerifications,
    reviewVerification
};
