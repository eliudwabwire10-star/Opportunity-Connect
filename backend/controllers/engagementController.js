const service = require('../services/engagementService');

async function addComment(req, res, next) {
    try {
        const comment = await service.addComment({
            opportunityId: req.params.opportunityId,
            userId: req.user.userId,
            commentText: req.body.commentText,
            parentCommentId: req.body.parentCommentId || null
        });
        res.status(201).json({ success: true, comment });
    } catch (error) { next(error); }
}

async function getComments(req, res, next) {
    try {
        const comments = await service.getOpportunityComments(
            req.params.opportunityId,
            Number(req.query.limit) || 50,
            Number(req.query.offset) || 0
        );
        res.json({ success: true, comments });
    } catch (error) { next(error); }
}

async function updateComment(req, res, next) {
    try {
        const comment = await service.updateComment({
            commentId: req.params.commentId,
            userId: req.user.userId,
            commentText: req.body.commentText
        });
        res.json({ success: true, comment });
    } catch (error) { next(error); }
}

async function deleteComment(req, res, next) {
    try {
        await service.deleteComment({
            commentId: req.params.commentId,
            userId: req.user.userId
        });
        res.json({ success: true, message: 'Comment deleted.' });
    } catch (error) { next(error); }
}

async function reactToComment(req, res, next) {
    try {
        const result = await service.reactToComment({
            commentId: req.params.commentId,
            userId: req.user.userId,
            reactionType: req.body.reactionType || 'like'
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function removeCommentReaction(req, res, next) {
    try {
        const result = await service.removeCommentReaction({
            commentId: req.params.commentId,
            userId: req.user.userId
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function followUser(req, res, next) {
    try {
        const result = await service.followUser({
            followerUserId: req.user.userId,
            followedUserId: req.params.userId
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function unfollowUser(req, res, next) {
    try {
        const result = await service.unfollowUser({
            followerUserId: req.user.userId,
            followedUserId: req.params.userId
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function getFollowers(req, res, next) {
    try {
        const followers = await service.getFollowers(
            req.params.userId,
            Number(req.query.limit) || 50,
            Number(req.query.offset) || 0
        );
        res.json({ success: true, followers });
    } catch (error) { next(error); }
}

async function getFollowing(req, res, next) {
    try {
        const following = await service.getFollowing(
            req.params.userId,
            Number(req.query.limit) || 50,
            Number(req.query.offset) || 0
        );
        res.json({ success: true, following });
    } catch (error) { next(error); }
}

module.exports = {
    addComment,
    getComments,
    updateComment,
    deleteComment,
    reactToComment,
    removeCommentReaction,
    followUser,
    unfollowUser,
    getFollowers,
    getFollowing
};
