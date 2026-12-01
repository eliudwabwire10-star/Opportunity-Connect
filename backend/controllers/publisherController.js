const service = require('../services/publisherService');
const verificationService = require('../services/publisherVerificationService');

async function createPublisherProfile(req, res, next) {
    try {
        const profile = await service.createPublisherProfile({
            userId: req.user.userId,
            ...req.body
        });
        res.status(201).json({ success: true, profile });
    } catch (error) { next(error); }
}

async function getMyPublisherProfile(req, res, next) {
    try {
        const profile = await service.getPublisherByUserId(req.user.userId);
        res.json({ success: true, profile });
    } catch (error) { next(error); }
}

async function getPublisherProfile(req, res, next) {
    try {
        const profile = await service.getPublisherProfile(req.params.publisherProfileId);
        if (!profile) return res.status(404).json({ success: false, message: 'Publisher not found.' });
        res.json({ success: true, profile });
    } catch (error) { next(error); }
}

async function updatePublisherProfile(req, res, next) {
    try {
        const profile = await service.updatePublisherProfile(req.user.userId, req.body);
        res.json({ success: true, profile });
    } catch (error) { next(error); }
}

async function listPublishers(req, res, next) {
    try {
        const publishers = await service.listPublishers(req.query);
        res.json({ success: true, publishers });
    } catch (error) { next(error); }
}

async function submitDocument(req, res, next) {
    try {
        const profile = await service.getPublisherByUserId(req.user.userId);

        if (!profile) {
            return res.status(404).json({
                success: false,
                message: 'Create a publisher profile before submitting verification documents.'
            });
        }

        const result = await verificationService.submitDocument({
            publisherProfileId: profile.publisher_profile_id,
            userId: req.user.userId,
            documentType: req.body.documentType,
            documentUrl: req.body.documentUrl
        });

        res.status(201).json({ success: true, result });
    } catch (error) { next(error); }
}

async function getPublisherDocuments(req, res, next) {
    try {
        const profile = await service.getPublisherByUserId(req.user.userId);

        if (!profile) {
            return res.status(404).json({
                success: false,
                message: 'Publisher profile not found.'
            });
        }

        const documents = await verificationService.getPublisherDocuments(
            profile.publisher_profile_id,
            req.user.userId
        );

        res.json({ success: true, documents });
    } catch (error) { next(error); }
}

async function getPendingDocuments(req, res, next) {
    try {
        const documents = await verificationService.getPendingDocuments(req.query);
        res.json({ success: true, documents });
    } catch (error) { next(error); }
}

async function reviewDocument(req, res, next) {
    try {
        const result = await verificationService.reviewDocument({
            documentId: req.params.documentId,
            reviewerId: req.user.userId,
            verificationStatus: req.body.verificationStatus
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

module.exports = {
    createPublisherProfile,
    getMyPublisherProfile,
    getPublisherProfile,
    updatePublisherProfile,
    listPublishers,
    submitDocument,
    getPublisherDocuments,
    getPendingDocuments,
    reviewDocument
};
