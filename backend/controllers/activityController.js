
const service = require('../services/activityLogService');

async function getMyActivity(req, res, next) {
    try {
        const activity = await service.getUserActivity({
            userId: req.user.userId,
            page: req.query.page,
            limit: req.query.limit,
            activityType: req.query.activityType || null
        });

        res.json({
            success: true,
            activity
        });
    } catch (error) {
        next(error);
    }
}

async function getRecentPlatformActivity(req, res, next) {
    try {
        const activity = await service.getRecentPlatformActivity({
            page: req.query.page,
            limit: req.query.limit,
            activityType: req.query.activityType || null
        });

        res.json({
            success: true,
            activity
        });
    } catch (error) {
        next(error);
    }
}

async function countMyActivities(req, res, next) {
    try {
        const count = await service.countUserActivities(req.user.userId);

        res.json({
            success: true,
            count
        });
    } catch (error) {
        next(error);
    }
}

async function logActivity(req, res, next) {
    try {
        const result = await service.logActivity({
            userId: req.user.userId,
            ...req.body
        });

        res.status(201).json({
            success: true,
            result
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getMyActivity,
    getRecentPlatformActivity,
    countMyActivities,
    logActivity
};
