const express = require('express');
const { protect, requireAdmin } = require('../../middleware/authMiddleware');
const { validate } = require('../../middleware/validateMiddleware');
const { validateUpsertPermission } = require('../../validators/permissionValidator');
const {
  getPermissions,
  getMyPermissions,
  getAppPermissions,
  getPermissionByUser,
  createOrUpdatePermission,
  deletePermission,
} = require('../../controllers/admin/permissionController');

const router = express.Router();

router.use(protect);
router.get('/me', getMyPermissions);
router.get('/app', getAppPermissions);

router.use(requireAdmin);
router.get('/', getPermissions);
router.get('/list', getPermissions);
router.get('/user/:userId', getPermissionByUser);
// router.get('/:userId', getPermissionByUser);
router.post('/add', validate(validateUpsertPermission), createOrUpdatePermission);
router.post('/', validate(validateUpsertPermission), createOrUpdatePermission);
router.post('/update', validate(validateUpsertPermission), createOrUpdatePermission);
router.put('/update', validate(validateUpsertPermission), createOrUpdatePermission);
// router.put('/update/:userId', validate(validateUpsertPermission), createOrUpdatePermission);
// router.put('/:userId', validate(validateUpsertPermission), createOrUpdatePermission);
// router.get('/delete/:userId', deletePermission);
// router.delete('/delete', deletePermission);
router.delete('/delete/:userId', deletePermission);

module.exports = router;
