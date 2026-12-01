const service = require('../services/roleService');

async function getRoles(req, res, next) {
    try {
        const roles = await service.getAllRoles();
        res.json({ success: true, roles });
    } catch (error) { next(error); }
}

async function getRole(req, res, next) {
    try {
        const role = await service.getRoleById(req.params.roleId);
        if (!role) return res.status(404).json({ success: false, message: 'Role not found.' });
        res.json({ success: true, role });
    } catch (error) { next(error); }
}

async function createRole(req, res, next) {
    try {
        const role = await service.createRole(req.body);
        res.status(201).json({ success: true, role });
    } catch (error) { next(error); }
}

async function updateRole(req, res, next) {
    try {
        const role = await service.updateRole({
            roleId: req.params.roleId,
            ...req.body
        });
        res.json({ success: true, role });
    } catch (error) { next(error); }
}

async function deleteRole(req, res, next) {
    try {
        await service.deleteRole(req.params.roleId);
        res.json({ success: true, message: 'Role deleted.' });
    } catch (error) { next(error); }
}

async function assignRole(req, res, next) {
    try {
        const result = await service.assignRole({
            userId: req.params.userId,
            roleId: req.params.roleId
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function removeRole(req, res, next) {
    try {
        const result = await service.removeRole({
            userId: req.params.userId,
            roleId: req.params.roleId
        });
        res.json({ success: true, result });
    } catch (error) { next(error); }
}

async function getUserRoles(req, res, next) {
    try {
        const userId = req.params.userId || req.user.userId;
        const roles = await service.getUserRoles(userId);
        res.json({ success: true, roles });
    } catch (error) { next(error); }
}

module.exports = {
    getRoles,
    getRole,
    createRole,
    updateRole,
    deleteRole,
    assignRole,
    removeRole,
    getUserRoles
};
