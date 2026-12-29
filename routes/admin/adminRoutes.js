const express = require('express');
const { protect, requireAdmin } = require('../../middleware/authMiddleware');
const { validate } = require('../../middleware/validateMiddleware');
const { validateCreateUser, validateUpdateUser } = require('../../validators/userValidator');
const {
  getUsers,
  createUser,
  updateUser,
  deleteUser,
  deactivateAllUsers,
  activateAllUsers,
} = require('../../controllers/admin/userController');

const router = express.Router();

// Mounted at /api/admin/users in routes/index.js
router.use(protect, requireAdmin);
router.get('/', getUsers);
router.get('/list', getUsers);
router.post('/add', validate(validateCreateUser), createUser);
router.post('/', validate(validateCreateUser), createUser);
router.post('/update', validate(validateUpdateUser), updateUser);
router.put('/update', validate(validateUpdateUser), updateUser);
router.post('/deactivate-all', deactivateAllUsers);
router.put('/deactivate-all', deactivateAllUsers);
router.post('/activate-all', activateAllUsers);
router.put('/activate-all', activateAllUsers);
router.get('/delete/:id', deleteUser);
router.get('/delete', deleteUser);
router.delete('/delete', deleteUser);
router.delete('/delete/:id', deleteUser);

module.exports = router;
