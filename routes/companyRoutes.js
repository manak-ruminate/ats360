const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const { validate } = require('../middleware/validateMiddleware');
const { validateCreateCompany } = require('../validators/companyValidator');
const { getCompanies, createCompany, updateCompany, deleteCompany } = require('../controllers/companyController');

const router = express.Router();

router.use(protect);
router.get('/', getCompanies);
router.post('/add', validate(validateCreateCompany), createCompany);
router.put('/update/:id', updateCompany);
router.delete('/delete/:id', deleteCompany);

module.exports = router;
