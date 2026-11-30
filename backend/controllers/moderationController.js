const service = require('../services/moderationService');

async function recordAction(req, res, next) {
    try {
        const result = await service.recordModerationAction({
            moderatorUserId: req.user.userId,
            targetType: req.body.targetType,
            targetId: req.body.targetId,
            actionType: req.body.actionType,
            reason: req.body.reason
        });
        res.status(201).json({ success: true, result });
    } catch (error) { next(error); }
}

async function flagContent(req, res, next) {
    try {
        const result = await service.flagContent(req.body);
        res.status(201).json({ success: true, result });
    } catch (error) { next(error); }
}

async function updateContentFlag(req, res, next) {
    try {
        const result = await service.updateContentFlag({
            flagId: req.params.flagId,
            flagStatus: req.body.flagStatus
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function getContentFlags(req, res, next) {
    try {
        const flags = await service.getContentFlags(req.query);
        res.json({ success: true, flags });
    } catch (error) { next(error); }
}

async function getModerationHistory(req, res, next) {
    try {
        const history = await service.getModerationHistory({
            targetType: req.query.targetType,
            targetId: req.query.targetId
        });
        res.json({ success: true, history });
    } catch (error) { next(error); }
}

async function moderateComment(req, res, next) {
    try {
        const result = await service.moderateComment({
            commentId: req.params.commentId,
            moderatorUserId: req.user.userId,
            moderationStatus: req.body.moderationStatus,
            reason: req.body.reason
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

module.exports = {
    recordAction,
    flagContent,
    updateContentFlag,
    getContentFlags,
    getModerationHistory,
    moderateComment
};
