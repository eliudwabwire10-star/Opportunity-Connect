const service = require('../services/userService');

async function getCurrentUser(req, res, next) {
    try {
        const user = await service.getUserById(req.user.userId);
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
        res.json({ success: true, user });
    } catch (error) { next(error); }
}

async function updateCurrentUser(req, res, next) {
    try {
        const user = await service.updateUser(req.user.userId, req.body);
        res.json({ success: true, message: 'Account updated.', user });
    } catch (error) { next(error); }
}

async function getCurrentProfile(req, res, next) {
    try {
        const profile = await service.getUserProfile(req.user.userId);
        res.json({ success: true, profile });
    } catch (error) { next(error); }
}

async function updateCurrentProfile(req, res, next) {
    try {
        const profile = await service.createOrUpdateProfile(req.user.userId, req.body);
        res.json({ success: true, message: 'Profile updated.', profile });
    } catch (error) { next(error); }
}

async function getCurrentUserRoles(req, res, next) {
    try {
        const roles = await service.getUserRoles(req.user.userId);
        res.json({ success: true, roles });
    } catch (error) { next(error); }
}

module.exports = {
    getCurrentUser,
    updateCurrentUser,
    getCurrentProfile,
    updateCurrentProfile,
    getCurrentUserRoles
};
