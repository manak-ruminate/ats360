const express = require('express');
const { protect } = require('../../middleware/authMiddleware');
const { getCompanies, createCompany, updateCompany, deleteCompany } = require('../../controllers/admin/companyController');

const router = express.Router();

router.use(protect);
router.get('/', getCompanies);
router.post('/add', createCompany);
router.put('/update', updateCompany);
router.put('/update/:id', updateCompany);
router.post('/update', updateCompany);
router.post('/update/:id', updateCompany);
router.delete('/delete/:id', deleteCompany);

module.exports = router;
