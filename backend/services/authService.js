
const {
    validateSession
} = require('../services/sessionService');

const {
    getUserById,
    getUserRoles
} = require('../services/userService');

/**
 * Authenticate a request using the database-backed session system.
 *
 * Expected request header:
 * Authorization: Bearer SESSION_TOKEN
 */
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

        // Validate the token against the hashed database session.
        const session = await validateSession(sessionToken);

        if (!session) {
            return res.status(401).json({
                success: false,
                message: 'Your session is invalid or has expired. Please log in again.'
            });
        }

        // Retrieve the account associated with this session.
        const user = await getUserById(session.user_id);

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'The account associated with this session could not be found.'
            });
        }

        // Prevent suspended, disabled or pending accounts from accessing protected routes.
        if (user.account_status !== 'active') {
            return res.status(403).json({
                success: false,
                message: 'Your account is not currently permitted to access this service.'
            });
        }

        // Retrieve the user's assigned database roles.
        const assignedRoles = await getUserRoles(session.user_id);

        // Standardise the authenticated user object for controllers and permissions middleware.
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

        // Keep the original token available for logout operations.
        req.sessionToken = sessionToken;

        // Keep session metadata available where needed.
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
