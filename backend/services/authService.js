
const db = require('../config/db');

const {
    hashPassword,
    comparePassword
} = require('./passwordService');

const {
    generateToken,
    hashToken
} = require('./tokenService');

const {
    createSession,
    revokeSessionByToken
} = require('./sessionService');

const {
    sendVerificationEmail,
    sendPasswordResetEmail
} = require('./emailService');

const VERIFICATION_EXPIRY_HOURS = 24;
const PASSWORD_RESET_EXPIRY_MINUTES = 30;
const MAX_LOGIN_ATTEMPTS = 10;

const FRONTEND_URL = process.env.FRONTEND_URL;

class AuthError extends Error {
    constructor(message, statusCode = 400) {
        super(message);
        this.name = 'AuthError';
        this.statusCode = statusCode;
    }
}

function normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
}

function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateRequired(value, fieldName) {
    if (!value || !String(value).trim()) {
        throw new AuthError(`${fieldName} is required.`);
    }
}

function getVerificationUrl(token) {
    if (!FRONTEND_URL) {
        throw new Error('FRONTEND_URL is not configured.');
    }

    return `${FRONTEND_URL.replace(/\/$/, '')}/verify-email.html?token=${encodeURIComponent(token)}`;
}

function getPasswordResetUrl(token) {
    if (!FRONTEND_URL) {
        throw new Error('FRONTEND_URL is not configured.');
    }

    return `${FRONTEND_URL.replace(/\/$/, '')}/reset-password.html?token=${encodeURIComponent(token)}`;
}

/**
 * Records a login attempt.
 */
async function recordLoginAttempt(email, ipAddress, successful) {
    await db.query(
        `INSERT INTO login_attempts
            (email, ip_address, successful, attempted_at)
         VALUES (?, ?, ?, NOW())`,
        [
            email,
            ipAddress || null,
            successful ? 1 : 0
        ]
    );
}

/**
 * Registers a new user and sends an email verification link.
 */
async function registerUser({
    fullName,
    email,
    phone,
    password,
    ipAddress = null
}) {
    validateRequired(fullName, 'Full name');
    validateRequired(email, 'Email address');
    validateRequired(phone, 'Phone number');
    validateRequired(password, 'Password');

    const normalizedEmail = normalizeEmail(email);
    const normalizedName = String(fullName).trim();
    const normalizedPhone = String(phone).trim();

    if (!validateEmail(normalizedEmail)) {
        throw new AuthError('Please provide a valid email address.');
    }

    if (normalizedName.length < 2 || normalizedName.length > 150) {
        throw new AuthError('Full name must be between 2 and 150 characters.');
    }

    if (normalizedPhone.length < 7 || normalizedPhone.length > 25) {
        throw new AuthError('Please provide a valid phone number.');
    }

    const [existingUsers] = await db.query(
        `SELECT user_id, email, phone
         FROM users
         WHERE email = ? OR phone = ?
         LIMIT 1`,
        [normalizedEmail, normalizedPhone]
    );

    if (existingUsers.length > 0) {
        if (existingUsers[0].email === normalizedEmail) {
            throw new AuthError('An account with this email address already exists.', 409);
        }

        throw new AuthError('An account with this phone number already exists.', 409);
    }

    const passwordHash = await hashPassword(password);

    const verificationToken = generateToken(32);
    const verificationTokenHash = hashToken(verificationToken);

    const expiresAt = new Date(
        Date.now() + VERIFICATION_EXPIRY_HOURS * 60 * 60 * 1000
    );

    const connection = await db.getConnection();

    let userId;

    try {
        await connection.beginTransaction();

        const [userResult] = await connection.query(
            `INSERT INTO users
                (
                    full_name,
                    email,
                    phone,
                    password_hash,
                    account_status,
                    created_at,
                    updated_at
                )
             VALUES (?, ?, ?, ?, 'pending', NOW(), NOW())`,
            [
                normalizedName,
                normalizedEmail,
                normalizedPhone,
                passwordHash
            ]
        );

        userId = userResult.insertId;

        await connection.query(
            `INSERT INTO email_verifications
                (
                    user_id,
                    token_hash,
                    expires_at,
                    created_at
                )
             VALUES (?, ?, ?, NOW())`,
            [
                userId,
                verificationTokenHash,
                expiresAt
            ]
        );

        await connection.query(
            `INSERT INTO notification_preferences
                (
                    user_id,
                    email_notifications,
                    platform_notifications,
                    application_updates,
                    opportunity_alerts,
                    marketing_emails,
                    updated_at
                )
             VALUES (?, 1, 1, 1, 1, 0, NOW())`,
            [userId]
        );

        await connection.commit();

    } catch (error) {
        await connection.rollback();

        if (error.code === 'ER_DUP_ENTRY') {
            throw new AuthError(
                'An account with these details already exists.',
                409
            );
        }

        throw error;

    } finally {
        connection.release();
    }

    let emailSent = false;

    try {
        await sendVerificationEmail({
            to: normalizedEmail,
            name: normalizedName,
            verificationUrl: getVerificationUrl(verificationToken)
        });

        emailSent = true;

    } catch (error) {
        console.error(
            'Registration verification email failed:',
            error.message
        );
    }

    return {
        success: true,
        userId,
        email: normalizedEmail,
        emailSent,
        message: emailSent
            ? 'Registration successful. Please verify your email address.'
            : 'Your account has been created, but the verification email could not be sent.'
    };
}

/**
 * Verifies a user's email address.
 */
async function verifyEmail(token) {
    validateRequired(token, 'Verification token');

    const tokenHash = hashToken(token);

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [verifications] = await connection.query(
            `SELECT
                verification_id,
                user_id,
                expires_at,
                verified_at
             FROM email_verifications
             WHERE token_hash = ?
             LIMIT 1
             FOR UPDATE`,
            [tokenHash]
        );

        if (verifications.length === 0) {
            throw new AuthError('Invalid verification link.');
        }

        const verification = verifications[0];

        if (verification.verified_at) {
            throw new AuthError('This email address has already been verified.');
        }

        if (new Date(verification.expires_at).getTime() <= Date.now()) {
            throw new AuthError('This verification link has expired.');
        }

        const [users] = await connection.query(
            `SELECT user_id, account_status, email_verified_at
             FROM users
             WHERE user_id = ?
             LIMIT 1
             FOR UPDATE`,
            [verification.user_id]
        );

        if (users.length === 0) {
            throw new AuthError('The account associated with this link was not found.', 404);
        }

        if (users[0].account_status === 'suspended' ||
            users[0].account_status === 'disabled') {
            throw new AuthError('This account cannot be activated.', 403);
        }

        await connection.query(
            `UPDATE email_verifications
             SET verified_at = NOW()
             WHERE verification_id = ?`,
            [verification.verification_id]
        );

        await connection.query(
            `UPDATE users
             SET
                email_verified_at = NOW(),
                account_status = 'active',
                updated_at = NOW()
             WHERE user_id = ?`,
            [verification.user_id]
        );

        await connection.commit();

        return {
            success: true,
            message: 'Your email address has been verified successfully.'
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

/**
 * Authenticates a user and creates a session.
 */
async function loginUser({
    email,
    password,
    ipAddress = null,
    userAgent = null
}) {
    validateRequired(email, 'Email address');
    validateRequired(password, 'Password');

    const normalizedEmail = normalizeEmail(email);

    if (!validateEmail(normalizedEmail)) {
        throw new AuthError('Invalid email address or password.', 401);
    }

    const [attempts] = await db.query(
        `SELECT COUNT(*) AS failed_attempts
         FROM login_attempts
         WHERE email = ?
           AND successful = 0
           AND attempted_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)`,
        [normalizedEmail]
    );

    if (Number(attempts[0].failed_attempts) >= MAX_LOGIN_ATTEMPTS) {
        throw new AuthError(
            'Too many unsuccessful login attempts. Please try again later.',
            429
        );
    }

    const [users] = await db.query(
        `SELECT
            user_id,
            full_name,
            email,
            phone,
            password_hash,
            account_status,
            email_verified_at
         FROM users
         WHERE email = ?
         LIMIT 1`,
        [normalizedEmail]
    );

    if (users.length === 0) {
        await recordLoginAttempt(normalizedEmail, ipAddress, false);

        throw new AuthError('Invalid email address or password.', 401);
    }

    const user = users[0];

    const passwordMatches = await comparePassword(
        password,
        user.password_hash
    );

    if (!passwordMatches) {
        await recordLoginAttempt(normalizedEmail, ipAddress, false);

        throw new AuthError('Invalid email address or password.', 401);
    }

    if (user.account_status === 'pending' || !user.email_verified_at) {
        await recordLoginAttempt(normalizedEmail, ipAddress, false);

        throw new AuthError(
            'Please verify your email address before logging in.',
            403
        );
    }

    if (user.account_status === 'suspended') {
        await recordLoginAttempt(normalizedEmail, ipAddress, false);

        throw new AuthError(
            'Your account has been suspended. Contact support.',
            403
        );
    }

    if (user.account_status === 'disabled') {
        await recordLoginAttempt(normalizedEmail, ipAddress, false);

        throw new AuthError(
            'Your account has been disabled.',
            403
        );
    }

    const session = await createSession({
        userId: user.user_id,
        ipAddress,
        userAgent,
        sessionDays: 7
    });

    await db.query(
        `UPDATE users
         SET last_login_at = NOW(),
             updated_at = NOW()
         WHERE user_id = ?`,
        [user.user_id]
    );

    await recordLoginAttempt(normalizedEmail, ipAddress, true);

    return {
        success: true,
        sessionToken: session.sessionToken,
        expiresAt: session.expiresAt,
        user: {
            userId: user.user_id,
            fullName: user.full_name,
            email: user.email,
            phone: user.phone,
            accountStatus: user.account_status
        }
    };
}

/**
 * Requests a password reset.
 *
 * Always returns a general response so the service
 * does not reveal whether an email is registered.
 */
async function requestPasswordReset(email) {
    validateRequired(email, 'Email address');

    const normalizedEmail = normalizeEmail(email);

    if (!validateEmail(normalizedEmail)) {
        throw new AuthError('Please provide a valid email address.');
    }

    const [users] = await db.query(
        `SELECT user_id, full_name, email, account_status
         FROM users
         WHERE email = ?
         LIMIT 1`,
        [normalizedEmail]
    );

    const generalResponse = {
        success: true,
        message: 'If an eligible account exists, password reset instructions will be sent to its email address.'
    };

    if (users.length === 0) {
        return generalResponse;
    }

    const user = users[0];

    if (user.account_status !== 'active') {
        return generalResponse;
    }

    const resetToken = generateToken(32);
    const resetTokenHash = hashToken(resetToken);

    const expiresAt = new Date(
        Date.now() + PASSWORD_RESET_EXPIRY_MINUTES * 60 * 1000
    );

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        // Invalidate previous unused reset links.
        await connection.query(
            `UPDATE password_resets
             SET used_at = NOW()
             WHERE user_id = ?
               AND used_at IS NULL`,
            [user.user_id]
        );

        await connection.query(
            `INSERT INTO password_resets
                (
                    user_id,
                    token_hash,
                    expires_at,
                    created_at
                )
             VALUES (?, ?, ?, NOW())`,
            [
                user.user_id,
                resetTokenHash,
                expiresAt
            ]
        );

        await connection.commit();

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }

    try {
        await sendPasswordResetEmail({
            to: user.email,
            name: user.full_name,
            resetUrl: getPasswordResetUrl(resetToken)
        });

    } catch (error) {
        console.error(
            'Password reset email failed:',
            error.message
        );
    }

    return generalResponse;
}

/**
 * Resets a user's password using a valid reset token.
 */
async function resetPassword({
    token,
    newPassword
}) {
    validateRequired(token, 'Password reset token');
    validateRequired(newPassword, 'New password');

    const newPasswordHash = await hashPassword(newPassword);
    const tokenHash = hashToken(token);

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [resets] = await connection.query(
            `SELECT
                reset_id,
                user_id,
                expires_at,
                used_at
             FROM password_resets
             WHERE token_hash = ?
             LIMIT 1
             FOR UPDATE`,
            [tokenHash]
        );

        if (resets.length === 0) {
            throw new AuthError('Invalid password reset link.');
        }

        const reset = resets[0];

        if (reset.used_at) {
            throw new AuthError('This password reset link has already been used.');
        }

        if (new Date(reset.expires_at).getTime() <= Date.now()) {
            throw new AuthError('This password reset link has expired.');
        }

        await connection.query(
            `UPDATE users
             SET password_hash = ?,
                 updated_at = NOW()
             WHERE user_id = ?`,
            [
                newPasswordHash,
                reset.user_id
            ]
        );

        await connection.query(
            `UPDATE password_resets
             SET used_at = NOW()
             WHERE reset_id = ?`,
            [reset.reset_id]
        );

        // Invalidate all other unused reset links.
        await connection.query(
            `UPDATE password_resets
             SET used_at = NOW()
             WHERE user_id = ?
               AND used_at IS NULL`,
            [reset.user_id]
        );

        // Revoke all existing sessions for this user.
        await connection.query(
            `DELETE FROM user_sessions
             WHERE user_id = ?`,
            [reset.user_id]
        );

        await connection.commit();

        return {
            success: true,
            message: 'Your password has been changed successfully. Please log in again.'
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

/**
 * Logs out a user by revoking their current session.
 */
async function logoutUser(sessionToken) {
    validateRequired(sessionToken, 'Session token');

    const result = await revokeSessionByToken(sessionToken);

    return {
        success: Boolean(result.success),
        message: result.success
            ? 'You have been logged out successfully.'
            : 'The session could not be revoked.'
    };
}

module.exports = {
    AuthError,
    registerUser,
    verifyEmail,
    loginUser,
    requestPasswordReset,
    resetPassword,
    logoutUser
};
