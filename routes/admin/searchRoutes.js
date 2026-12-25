const express = require('express');
const { protect } = require('../../middleware/authMiddleware');
const { globalSearch } = require('../../controllers/admin/searchController');

const router = express.Router();

router.use(protect);
router.get('/', globalSearch);

module.exports = router;
