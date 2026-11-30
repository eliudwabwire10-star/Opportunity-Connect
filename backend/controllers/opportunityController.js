const service = require('../services/opportunityService');
const searchService = require('../services/opportunitySearchService');
const interactionService = require('../services/opportunityInteractionService');

async function searchOpportunities(req, res, next) {
    try {
        const results = await searchService.searchOpportunities(req.query);
        res.json({ success: true, ...results });
    } catch (error) { next(error); }
}

async function getFeaturedOpportunities(req, res, next) {
    try {
        const opportunities = await searchService.getFeaturedOpportunities(
            Number(req.query.limit) || 10
        );
        res.json({ success: true, opportunities });
    } catch (error) { next(error); }
}

async function getLatestOpportunities(req, res, next) {
    try {
        const opportunities = await searchService.getLatestOpportunities(
            Number(req.query.limit) || 10
        );
        res.json({ success: true, opportunities });
    } catch (error) { next(error); }
}

async function getSimilarOpportunities(req, res, next) {
    try {
        const opportunities = await searchService.getSimilarOpportunities(
            req.params.opportunityId,
            Number(req.query.limit) || 5
        );
        res.json({ success: true, opportunities });
    } catch (error) { next(error); }
}

async function getOpportunity(req, res, next) {
    try {
        const opportunity = await service.getOpportunityById(req.params.opportunityId);
        if (!opportunity) return res.status(404).json({ success: false, message: 'Opportunity not found.' });

        await interactionService.recordView(
            req.params.opportunityId,
            req.user?.userId || null,
            req.ip
        );

        res.json({ success: true, opportunity });
    } catch (error) { next(error); }
}

async function createOpportunity(req, res, next) {
    try {
        const opportunity = await service.createOpportunity(req.user.userId, req.body);
        res.status(201).json({ success: true, message: 'Opportunity created.', opportunity });
    } catch (error) { next(error); }
}

async function updateOpportunity(req, res, next) {
    try {
        const opportunity = await service.updateOpportunity(
            req.params.opportunityId,
            req.user.userId,
            req.body
        );
        res.json({ success: true, message: 'Opportunity updated.', opportunity });
    } catch (error) { next(error); }
}

async function changePublicationStatus(req, res, next) {
    try {
        const result = await service.changePublicationStatus({
            opportunityId: req.params.opportunityId,
            userId: req.user.userId,
            ...req.body
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function listMyOpportunities(req, res, next) {
    try {
        const opportunities = await service.listPublisherOpportunities(
            req.user.userId,
            req.query
        );
        res.json({ success: true, opportunities });
    } catch (error) { next(error); }
}

async function deleteOpportunity(req, res, next) {
    try {
        await service.deleteOpportunity(req.params.opportunityId, req.user.userId);
        res.json({ success: true, message: 'Opportunity deleted.' });
    } catch (error) { next(error); }
}

async function likeOpportunity(req, res, next) {
    try {
        const result = await interactionService.likeOpportunity(
            req.params.opportunityId, req.user.userId
        );
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function unlikeOpportunity(req, res, next) {
    try {
        const result = await interactionService.unlikeOpportunity(
            req.params.opportunityId, req.user.userId
        );
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function saveOpportunity(req, res, next) {
    try {
        const result = await interactionService.saveOpportunity(
            req.params.opportunityId, req.user.userId
        );
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function unsaveOpportunity(req, res, next) {
    try {
        const result = await interactionService.unsaveOpportunity(
            req.params.opportunityId, req.user.userId
        );
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function getSavedOpportunities(req, res, next) {
    try {
        const opportunities = await interactionService.getSavedOpportunities(
            req.user.userId,
            req.query
        );
        res.json({ success: true, opportunities });
    } catch (error) { next(error); }
}

async function shareOpportunity(req, res, next) {
    try {
        const result = await interactionService.recordShare(
            req.params.opportunityId,
            req.user?.userId || null,
            req.body.platform || 'other'
        );
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function getInteractionCounts(req, res, next) {
    try {
        const counts = await interactionService.getInteractionCounts(
            req.params.opportunityId
        );
        res.json({ success: true, counts });
    } catch (error) { next(error); }
}

module.exports = {
    searchOpportunities,
    getFeaturedOpportunities,
    getLatestOpportunities,
    getSimilarOpportunities,
    getOpportunity,
    createOpportunity,
    updateOpportunity,
    changePublicationStatus,
    listMyOpportunities,
    deleteOpportunity,
    likeOpportunity,
    unlikeOpportunity,
    saveOpportunity,
    unsaveOpportunity,
    getSavedOpportunities,
    shareOpportunity,
    getInteractionCounts
};
