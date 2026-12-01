
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const searchHistoryController = require('../controllers/searchHistoryController');

router.use(authenticateUser);

router.post('/', searchHistoryController.saveSearch);
router.get('/', searchHistoryController.getSearchHistory);
router.get('/recent', searchHistoryController.getRecentSearches);

router.delete('/clear', searchHistoryController.clearSearchHistory);
router.delete('/:searchId', searchHistoryController.deleteSearch);

module.exports = router;
