const service = require('../services/categoryService');

async function getCategories(req, res, next) {
    try {
        const categories = await service.getCategories({
            includeInactive: req.query.includeInactive === 'true'
        });
        res.json({ success: true, categories });
    } catch (error) { next(error); }
}

async function getCategory(req, res, next) {
    try {
        const category = await service.getCategoryById(req.params.categoryId);
        if (!category) return res.status(404).json({ success: false, message: 'Category not found.' });
        res.json({ success: true, category });
    } catch (error) { next(error); }
}

async function createCategory(req, res, next) {
    try {
        const category = await service.createCategory(req.body);
        res.status(201).json({ success: true, message: 'Category created.', category });
    } catch (error) { next(error); }
}

async function updateCategory(req, res, next) {
    try {
        const category = await service.updateCategory(req.params.categoryId, req.body);
        res.json({ success: true, message: 'Category updated.', category });
    } catch (error) { next(error); }
}

async function getSectors(req, res, next) {
    try {
        const sectors = await service.getSectors({
            includeInactive: req.query.includeInactive === 'true'
        });
        res.json({ success: true, sectors });
    } catch (error) { next(error); }
}

async function getOpportunityTypes(req, res) {
    const opportunityTypes = [
        { value: 'job', label: 'Jobs' },
        { value: 'internship', label: 'Internships' },
        { value: 'scholarship', label: 'Scholarships' },
        { value: 'volunteering', label: 'Volunteering' },
        { value: 'fellowship', label: 'Fellowships' },
        { value: 'grant', label: 'Grants' },
        { value: 'tender', label: 'Tenders' },
        { value: 'training', label: 'Training' },
        { value: 'competition', label: 'Competitions' },
        { value: 'event', label: 'Events' },
        { value: 'other', label: 'Other opportunities' }
    ];

    res.json({ success: true, opportunityTypes });
}

async function getCounties(req, res, next) {
    try {
        const counties = await service.getCounties();
        res.json({ success: true, counties });
    } catch (error) { next(error); }
}

async function getSector(req, res, next) {
    try {
        const sector = await service.getSectorById(req.params.sectorId);
        if (!sector) return res.status(404).json({ success: false, message: 'Sector not found.' });
        res.json({ success: true, sector });
    } catch (error) { next(error); }
}

async function createSector(req, res, next) {
    try {
        const sector = await service.createSector(req.body);
        res.status(201).json({ success: true, message: 'Sector created.', sector });
    } catch (error) { next(error); }
}

async function updateSector(req, res, next) {
    try {
        const sector = await service.updateSector(req.params.sectorId, req.body);
        res.json({ success: true, message: 'Sector updated.', sector });
    } catch (error) { next(error); }
}

module.exports = {
    getCategories,
    getCategory,
    createCategory,
    updateCategory,
    getSectors,
    getCounties,
    getOpportunityTypes,
    getSector,
    createSector,
    updateSector
};
