const service = require('../services/searchHistoryService');

async function saveSearch(req, res, next) {
    try {
        const result = await service.saveSearch({
            userId: req.user.userId,
            searchQuery: req.body.searchQuery,
            filters: req.body.filters || null
        });
        res.status(201).json({ success: true, result });
    } catch (error) { next(error); }
}

async function getSearchHistory(req, res, next) {
    try {
        const history = await service.getSearchHistory(
            req.user.userId,
            Number(req.query.limit) || 30,
            Number(req.query.offset) || 0
        );
        res.json({ success: true, history });
    } catch (error) { next(error); }
}

async function deleteSearch(req, res, next) {
    try {
        const result = await service.deleteSearch({
            userId: req.user.userId,
            searchId: req.params.searchId
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function clearSearchHistory(req, res, next) {
    try {
        const result = await service.clearSearchHistory(req.user.userId);
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function getRecentSearches(req, res, next) {
    try {
        const searches = await service.getRecentSearches(
            req.user.userId,
            Number(req.query.limit) || 10
        );
        res.json({ success: true, searches });
    } catch (error) { next(error); }
}

module.exports = {
    saveSearch,
    getSearchHistory,
    deleteSearch,
    clearSearchHistory,
    getRecentSearches
};
