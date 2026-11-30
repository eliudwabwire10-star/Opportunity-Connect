
const SYSTEM_ROLES = Object.freeze({
    MEMBER: 'Member',
    INDIVIDUAL_PUBLISHER: 'Individual Publisher',
    ORGANISATION_PUBLISHER: 'Organisation Publisher',
    MODERATOR: 'Moderator',
    SUPER_ADMIN: 'Super Admin'
});

function normalizeRole(role) {
    return String(role || '')
        .trim()
        .toLowerCase()
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ');
}

function requireRoles(...allowedRoles) {
    const permittedRoles = allowedRoles.map(normalizeRole);

    return function (req, res, next) {
        if (!req.user) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required.'
            });
        }

        const assignedRoles = Array.isArray(req.user.roles)
            ? req.user.roles
            : req.user.role
                ? [req.user.role]
                : [];

        const userRoles = assignedRoles.map(normalizeRole);

        const hasPermission = userRoles.some(role =>
            permittedRoles.includes(role)
        );

        if (!hasPermission) {
            return res.status(403).json({
                success: false,
                message: 'You do not have permission to perform this action.'
            });
        }

        next();
    };
}

module.exports = {
    SYSTEM_ROLES,
    requireRoles
};
