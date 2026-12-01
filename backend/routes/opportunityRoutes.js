
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const opportunityController = require('../controllers/opportunityController');

// Public opportunity discovery
router.get('/search', opportunityController.searchOpportunities);
router.get('/featured', opportunityController.getFeaturedOpportunities);
router.get('/latest', opportunityController.getLatestOpportunities);
router.get('/:opportunityId/similar', opportunityController.getSimilarOpportunities);
router.get('/:opportunityId', opportunityController.getOpportunity);

// Authenticated opportunity management
router.post('/', authenticateUser, opportunityController.createOpportunity);
router.get('/my/list', authenticateUser, opportunityController.listMyOpportunities);
router.patch('/:opportunityId', authenticateUser, opportunityController.updateOpportunity);
router.patch('/:opportunityId/publication-status', authenticateUser, opportunityController.changePublicationStatus);
router.delete('/:opportunityId', authenticateUser, opportunityController.deleteOpportunity);

// Opportunity interactions
router.post('/:opportunityId/like', authenticateUser, opportunityController.likeOpportunity);
router.delete('/:opportunityId/like', authenticateUser, opportunityController.unlikeOpportunity);

router.post('/:opportunityId/save', authenticateUser, opportunityController.saveOpportunity);
router.delete('/:opportunityId/save', authenticateUser, opportunityController.unsaveOpportunity);

router.get('/user/saved', authenticateUser, opportunityController.getSavedOpportunities);

router.post('/:opportunityId/share', authenticateUser, opportunityController.shareOpportunity);
router.get('/:opportunityId/interactions', opportunityController.getInteractionCounts);

module.exports = router;
