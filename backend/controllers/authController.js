
const authService = require('../services/authService');

/**
 * Extracts the session token from the Authorization header.
 */
function getSessionToken(req) {
    const authorization = req.headers.authorization;

    if (authorization && authorization.startsWith('Bearer ')) {
        return authorization.substring(7).trim();
    }

    return req.body?.sessionToken || null;
}

/**
 * Register a new user.
 * POST /api/auth/register
 */
async function register(req, res, next) {
    try {
        const {
            fullName,
            email,
            phone,
            password,
            accountType = 'seeker',
            publisherType = null
        } = req.body;

        const result = await authService.registerUser({
            fullName,
            email,
            phone,
            password,
            accountType,
            publisherType,
            ipAddress: req.ip
        });

        return res.status(201).json(result);

    } catch (error) {
        next(error);
    }
}


/**
 * Resend an email verification link.
 * POST /api/auth/resend-verification
 */
async function resendVerification(req, res, next) {
    try {
        const { email } = req.body;

        const result = await authService.resendVerificationEmail(email);

        return res.status(200).json(result);

    } catch (error) {
        next(error);
    }
}

/**
 * Verify a user's email address.
 * GET /api/auth/verify-email?token=...
 */
async function verifyEmail(req, res, next) {
    try {
        const token = req.query.token || req.body?.token;

        const result = await authService.verifyEmail(token);

        return res.status(200).json(result);

    } catch (error) {
        next(error);
    }
}

/**
 * Log in a user.
 * POST /api/auth/login
 */
async function login(req, res, next) {
    try {
        const {
            email,
            password
        } = req.body;

        const result = await authService.loginUser({
            email,
            password,
            ipAddress: req.ip,
            userAgent: req.get('user-agent')
        });

        return res.status(200).json({
            success: true,
            message: 'Login successful.',
            sessionToken: result.sessionToken,
            expiresAt: result.expiresAt,
            user: result.user
        });

    } catch (error) {
        next(error);
    }
}

/**
 * Log out the currently authenticated session.
 * POST /api/auth/logout
 */
async function logout(req, res, next) {
    try {
        const sessionToken = getSessionToken(req);

        const result = await authService.logoutUser(sessionToken);

        return res.status(200).json(result);

    } catch (error) {
        next(error);
    }
}

/**
 * Request a password reset.
 * POST /api/auth/forgot-password
 */
async function forgotPassword(req, res, next) {
    try {
        const { email } = req.body;

        const result = await authService.requestPasswordReset(email);

        return res.status(200).json(result);

    } catch (error) {
        next(error);
    }
}

/**
 * Complete a password reset.
 * POST /api/auth/reset-password
 */
async function resetPassword(req, res, next) {
    try {
        const {
            token,
            newPassword
        } = req.body;

        const result = await authService.resetPassword({
            token,
            newPassword
        });

        return res.status(200).json(result);

    } catch (error) {
        next(error);
    }
}

module.exports = {
    register,
    resendVerification,
    verifyEmail,
    login,
    logout,
    forgotPassword,
    resetPassword
};
