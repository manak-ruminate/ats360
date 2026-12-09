const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { agentUpload } = require('../config/uploads');
const { validate } = require('../middleware/validateMiddleware');
const { validateCreateAgent } = require('../validators/agentValidator');
const { getAgents, createAgent, updateAgent, deleteAgent } = require('../controllers/agentController');

const router = express.Router();

router.use(protect);
router.get('/', getAgents);
router.post('/add', agentUpload, validate(validateCreateAgent), createAgent);
router.put('/update/:id', agentUpload, updateAgent);
router.delete('/delete/:id', deleteAgent);

module.exports = router;
