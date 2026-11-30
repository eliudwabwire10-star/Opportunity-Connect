const service = require('../services/reportService');

async function submitReport(req, res, next) {
    try {
        const report = await service.submitReport({
            reporterUserId: req.user.userId,
            targetType: req.body.targetType,
            targetId: req.body.targetId,
            reason: req.body.reason,
            details: req.body.details || null
        });
        res.status(201).json({ success: true, report });
    } catch (error) { next(error); }
}

async function getMyReports(req, res, next) {
    try {
        const reports = await service.getUserReports(
            req.user.userId,
            Number(req.query.limit) || 50,
            Number(req.query.offset) || 0
        );
        res.json({ success: true, reports });
    } catch (error) { next(error); }
}

async function getReport(req, res, next) {
    try {
        const report = await service.getReportById(req.params.reportId);
        if (!report) return res.status(404).json({ success: false, message: 'Report not found.' });
        res.json({ success: true, report });
    } catch (error) { next(error); }
}

async function getReportsForModeration(req, res, next) {
    try {
        const reports = await service.getReportsForModeration(req.query);
        res.json({ success: true, reports });
    } catch (error) { next(error); }
}

async function updateReportStatus(req, res, next) {
    try {
        const result = await service.updateReportStatus({
            reportId: req.params.reportId,
            reportStatus: req.body.reportStatus
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

module.exports = {
    submitReport,
    getMyReports,
    getReport,
    getReportsForModeration,
    updateReportStatus
};
