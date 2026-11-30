
const {
    validateSession
} = require('../services/sessionService');

const {
    getUserById,
    getUserRoles
} = require('../services/userService');

async function authenticateUser(req, res, next) {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                success: false,
                message: 'Authentication required. Please log in.'
            });
        }

        const sessionToken = authHeader.slice(7).trim();

        if (!sessionToken) {
            return res.status(401).json({
                success: false,
                message: 'Authentication token is missing.'
            });
        }

        const session = await validateSession(sessionToken);

        if (!session) {
            return res.status(401).json({
                success: false,
                message: 'Your session is invalid or has expired. Please log in again.'
            });
        }

        const user = await getUserById(session.user_id);

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'The account associated with this session could not be found.'
            });
        }

        if (user.account_status !== 'active') {
            return res.status(403).json({
                success: false,
                message: 'Your account is not currently permitted to access this service.'
            });
        }

        const assignedRoles = await getUserRoles(session.user_id);

        req.user = {
            userId: user.user_id,
            fullName: user.full_name,
            email: user.email,
            phone: user.phone,
            accountStatus: user.account_status,
            emailVerifiedAt: user.email_verified_at,
            roles: assignedRoles.map(role => role.role_name),
            roleDetails: assignedRoles,
            sessionId: session.session_id
        };

        req.sessionToken = sessionToken;

        req.session = {
            sessionId: session.session_id,
            expiresAt: session.expires_at
        };

        next();

    } catch (error) {
        next(error);
    }
}

module.exports = authenticateUser;
