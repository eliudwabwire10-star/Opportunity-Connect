
const userService = require('../services/userService');
const emailLogService = require('../services/emailLogService');
const activityService = require('../services/activityLogService');
const reportService = require('../services/reportService');
const moderationService = require('../services/moderationService');
const organisationVerificationService = require('../services/organisationVerificationService');
const publisherVerificationService = require('../services/publisherVerificationService');

/**
 * GET /api/admin/dashboard
 * Retrieve an overview of important platform activity.
 */
async function getDashboardOverview(req, res, next) {
    try {
        const [
            emailStatistics,
            recentActivity,
            reports,
            contentFlags,
            pendingOrganisationVerifications,
            pendingPublisherDocuments
        ] = await Promise.all([
            emailLogService.getEmailDeliveryStatistics(),

            activityService.getRecentPlatformActivity({
                page: 1,
                limit: 10
            }),

            reportService.getReportsForModeration({
                limit: 10,
                offset: 0
            }),

            moderationService.getContentFlags({
                limit: 10,
                offset: 0
            }),

            organisationVerificationService.getPendingVerifications({
                limit: 10,
                offset: 0
            }),

            publisherVerificationService.getPendingDocuments({
                limit: 10,
                offset: 0
            })
        ]);

        res.json({
            success: true,
            dashboard: {
                emailStatistics,
                recentActivity,
                reports,
                contentFlags,
                pendingOrganisationVerifications,
                pendingPublisherDocuments
            }
        });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/admin/users
 * Retrieve registered platform users.
 */
async function getUsers(req, res, next) {
    try {
        const result = await userService.listUsers({
            search: req.query.search || '',
            status: req.query.status || null,
            limit: req.query.limit,
            offset: req.query.offset
        });

        res.json({
            success: true,
            result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * PATCH /api/admin/users/:userId/status
 * Change a user's account status.
 */
async function updateUserAccountStatus(req, res, next) {
    try {
        const { status } = req.body;

        const allowedStatuses = [
            'active',
            'pending',
            'suspended',
            'disabled'
        ];

        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid account status.'
            });
        }

        if (String(req.params.userId) === String(req.user.userId)) {
            return res.status(400).json({
                success: false,
                message: 'You cannot change your own account status through this endpoint.'
            });
        }

        await userService.updateAccountStatus(
            req.params.userId,
            status
        );

        res.json({
            success: true,
            message: 'User account status updated successfully.'
        });
    } catch (error) {
        next(error);
    }
}

/**
 * DELETE /api/admin/users/:userId
 * Permanently delete a non-Super-Admin user account.
 */
async function deleteUser(req, res, next) {
    try {
        if (String(req.params.userId) === String(req.user.userId)) {
            return res.status(400).json({ success: false, message: 'You cannot delete your own account.' });
        }
        await userService.deleteUserPermanently(req.params.userId);
        return res.json({ success: true, message: 'The user account was permanently deleted.' });
    } catch (error) {
        if (error.statusCode) return res.status(error.statusCode).json({ success: false, message: error.message });
        next(error);
    }
}

/**
 * GET /api/admin/activity
 * Retrieve recent activity across the platform.
 */
async function getPlatformActivity(req, res, next) {
    try {
        const result = await activityService.getRecentPlatformActivity({
            page: req.query.page,
            limit: req.query.limit,
            activityType: req.query.activityType || null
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
 * GET /api/admin/reports
 * Retrieve reports awaiting moderation.
 */
async function getReports(req, res, next) {
    try {
        const result = await reportService.getReportsForModeration({
            limit: req.query.limit,
            offset: req.query.offset
        });

        res.json({
            success: true,
            result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/admin/content-flags
 * Retrieve flagged content.
 */
async function getContentFlags(req, res, next) {
    try {
        const result = await moderationService.getContentFlags({
            limit: req.query.limit,
            offset: req.query.offset
        });

        res.json({
            success: true,
            result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/admin/organisation-verifications
 * Retrieve pending organisation verification requests.
 */
async function getPendingOrganisationVerifications(req, res, next) {
    try {
        const result =
            await organisationVerificationService.getPendingVerifications({
                limit: req.query.limit,
                offset: req.query.offset
            });

        res.json({
            success: true,
            result
        });
    } catch (error) {
        next(error);
    }
}

/**
 * GET /api/admin/publisher-verifications
 * Retrieve pending publisher documents.
 */
async function getPendingPublisherVerifications(req, res, next) {
    try {
        const result =
            await publisherVerificationService.getPendingDocuments({
                limit: req.query.limit,
                offset: req.query.offset
            });

        res.json({
            success: true,
            result
        });
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getDashboardOverview,
    getUsers,
    updateUserAccountStatus,
    deleteUser,
    getPlatformActivity,
    getReports,
    getContentFlags,
    getPendingOrganisationVerifications,
    getPendingPublisherVerifications
};
