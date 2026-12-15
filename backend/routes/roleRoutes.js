
const express = require('express');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const { requireRoles, SYSTEM_ROLES } = require('../middleware/permissions');
const roleController = require('../controllers/roleController');

router.use(authenticateUser);

router.get('/my', roleController.getUserRoles);

router.use(requireRoles(SYSTEM_ROLES.SUPER_ADMIN));

router.get('/', roleController.getRoles);
router.get('/users/:userId', roleController.getUserRoles);
router.get('/:roleId', roleController.getRole);

router.post('/', roleController.createRole);
router.patch('/:roleId', roleController.updateRole);
router.delete('/:roleId', roleController.deleteRole);

router.post('/users/:userId/:roleId', roleController.assignRole);
router.delete('/users/:userId/:roleId', roleController.removeRole);

module.exports = router;
