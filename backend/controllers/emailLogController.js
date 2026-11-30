
const service = require('../services/emailLogService');

/**
 * GET /api/email-logs/me
 * Retrieve the authenticated user's email history.
 */
async function getMyEmailLogs(req, res, next) {
    try {
        const result = await service.getUserEmailLogs({
            userId: req.user.userId,
            page: req.query.page,
            limit: req.query.limit
        });

        res.json({
            success: true,
            ...result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/admin/email-logs
 * Retrieve platform-wide email delivery history.
 */
async function getRecentEmailLogs(req, res, next) {
    try {
        const result = await service.getRecentEmailLogs({
            page: req.query.page,
            limit: req.query.limit,
            deliveryStatus: req.query.deliveryStatus || null
        });

        res.json({
            success: true,
            ...result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/admin/email-logs/statistics
 * Retrieve email delivery statistics.
 */
async function getEmailDeliveryStatistics(req, res, next) {
    try {
        const statistics = await service.getEmailDeliveryStatistics();

        res.json({
            success: true,
            statistics
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getMyEmailLogs,
    getRecentEmailLogs,
    getEmailDeliveryStatistics
};
