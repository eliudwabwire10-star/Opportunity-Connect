
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const { requireRoles, SYSTEM_ROLES } = require('../middleware/permissions');
const categoryController = require('../controllers/categoryController');

// Public routes — fixed paths first
router.get('/', categoryController.getCategories);
router.get('/sectors', categoryController.getSectors);
router.get('/counties', categoryController.getCounties);
router.get('/opportunity-types', categoryController.getOpportunityTypes);
router.get('/sectors/:sectorId', categoryController.getSector);
router.get('/:categoryId', categoryController.getCategory);

// Super administrator routes
router.post(
    '/',
    authenticateUser,
    requireRoles(SYSTEM_ROLES.SUPER_ADMIN),
    categoryController.createCategory
);

router.patch(
    '/:categoryId',
    authenticateUser,
    requireRoles(SYSTEM_ROLES.SUPER_ADMIN),
    categoryController.updateCategory
);

router.post(
    '/sectors',
    authenticateUser,
    requireRoles(SYSTEM_ROLES.SUPER_ADMIN),
    categoryController.createSector
);

router.patch(
    '/sectors/:sectorId',
    authenticateUser,
    requireRoles(SYSTEM_ROLES.SUPER_ADMIN),
    categoryController.updateSector
);

module.exports = router;
