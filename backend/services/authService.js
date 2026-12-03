
const db = require('../config/db');

const {
    hashPassword,
    verifyPassword
} = require('./passwordService');

const {
    generateTokenWithExpiry
} = require('./tokenService');

const {
    createSession,
    revokeSessionByToken,
    revokeAllUserSessions
} = require('./sessionService');

const {
    getUserByEmail,
    getUserById,
    getUserRoles
} = require('./userService');

const EMAIL_VERIFICATION_EXPIRY_MINUTES = 60 * 24;
const PASSWORD_RESET_EXPIRY_MINUTES = 30;
const MAX_FAILED_LOGIN_ATTEMPTS = 10;
const LOGIN_ATTEMPT_WINDOW_MINUTES = 15;

function createError(message, statusCode = 400) {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
}

function normalizeEmail(email) {
    if (typeof email !== 'string') {
        throw createError('A valid email address is required.');
    }

    const normalized = email.trim().toLowerCase();

    if (
        normalized.length > 190 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
    ) {
        throw createError('Please provide a valid email address.');
    }

    return normalized;
}

function validatePassword(password) {
    if (
        typeof password !== 'string' ||
        password.length < 12 ||
        password.length > 128 ||
        !/[a-z]/.test(password) ||
        !/[A-Z]/.test(password) ||
        !/[0-9]/.test(password) ||
        !/[^A-Za-z0-9]/.test(password)
    ) {
        throw createError(
            'Password must contain at least 12 characters, including uppercase and lowercase letters, a number and a special character.'
        );
    }
}

function getApplicationUrl() {
    // FRONTEND_URL may contain a comma-separated CORS allowlist.
    // Email links must use one canonical frontend origin only.
    const configuredUrl =
        process.env.FRONTEND_APP_URL ||
        (process.env.FRONTEND_URL || '').split(',')[0];

    const url = configuredUrl.trim();

    if (!url) {
        throw createError(
            'The application email-link address has not been configured.',
            503
        );
    }

    return url.replace(/\/+$/, '');
}

async function sendVerificationEmail(user, token) {
    const verificationUrl =
        `${getApplicationUrl()}/verify-email?token=${encodeURIComponent(token)}`;

    const emailService = require('./emailService');

    return emailService.sendVerificationEmail({
        to: user.email,
        name: user.full_name,
        verificationUrl
    });
}

async function sendPasswordResetEmail(user, token) {
    const resetUrl =
        `${getApplicationUrl()}/reset-password?token=${encodeURIComponent(token)}`;

    const emailService = require('./emailService');

    return emailService.sendPasswordResetEmail({
        to: user.email,
        name: user.full_name,
        resetUrl
    });
}

async function recordLoginAttempt(email, ipAddress, successful) {
    await db.query(
        `INSERT INTO login_attempts
            (email, ip_address, successful, attempted_at)
         VALUES (?, ?, ?, NOW())`,
        [email || null, ipAddress || null, Boolean(successful)]
    );
}

async function registerUser({
    fullName,
    email,
    phone = null,
    password,
    accountType = 'seeker',
    publisherType = null,
    ipAddress = null
}) {
    if (
        typeof fullName !== 'string' ||
        fullName.trim().length < 2 ||
        fullName.trim().length > 150
    ) {
        throw createError('Please provide a valid full name.');
    }

    const normalizedEmail = normalizeEmail(email);
    validatePassword(password);

    const normalizedAccountType = String(accountType || 'seeker')
        .trim()
        .toLowerCase();

    if (!['seeker', 'publisher', 'both'].includes(normalizedAccountType)) {
        throw createError('Please choose whether you are registering as a seeker, publisher or both.');
    }

    const isPublisherRegistration = ['publisher', 'both'].includes(normalizedAccountType);
    const normalizedPublisherType = isPublisherRegistration
        ? String(publisherType || '').trim().toLowerCase()
        : null;

    if (
        isPublisherRegistration &&
        !['individual', 'organisation'].includes(normalizedPublisherType)
    ) {
        throw createError('Please choose an individual or organisation publisher account.');
    }

    const requestedRoleNames = ['member'];

    if (isPublisherRegistration) {
        requestedRoleNames.push(
            normalizedPublisherType === 'individual'
                ? 'individual_publisher'
                : 'organisation_publisher'
        );
    }

    const normalizedPhone = phone
        ? String(phone).trim()
        : null;

    if (normalizedPhone && normalizedPhone.length > 30) {
        throw createError('Phone number cannot exceed 30 characters.');
    }

    const existingUser = await getUserByEmail(normalizedEmail);

    if (existingUser) {
        throw createError(
            'An account with this email address already exists.',
            409
        );
    }

    if (normalizedPhone) {
        const [phoneRows] = await db.query(
            `SELECT user_id
             FROM users
             WHERE phone = ?
             LIMIT 1`,
            [normalizedPhone]
        );

        if (phoneRows.length > 0) {
            throw createError(
                'An account with this phone number already exists.',
                409
            );
        }
    }

    const passwordHash = await hashPassword(password);

    const verification = generateTokenWithExpiry(
        EMAIL_VERIFICATION_EXPIRY_MINUTES
    );

    const connection = await db.getConnection();
    let userId;

    try {
        await connection.beginTransaction();

        const [userResult] = await connection.query(
            `INSERT INTO users (
                full_name,
                email,
                phone,
                password_hash,
                account_status,
                created_at,
                updated_at
            ) VALUES (?, ?, ?, ?, 'pending', NOW(), NOW())`,
            [
                fullName.trim(),
                normalizedEmail,
                normalizedPhone,
                passwordHash
            ]
        );

        userId = userResult.insertId;

        await connection.query(
            `INSERT INTO email_verifications (
                user_id,
                token_hash,
                expires_at,
                created_at
            ) VALUES (?, ?, ?, NOW())`,
            [
                userId,
                verification.tokenHash,
                verification.expiresAt
            ]
        );

        // Assign the standard member role and the selected publisher role
        // (if applicable) within the same registration transaction.
        for (const roleName of requestedRoleNames) {
            const [roles] = await connection.query(
                `SELECT role_id, role_name
                 FROM roles
                 WHERE LOWER(role_name) = ?
                 LIMIT 1`,
                [roleName]
            );

            if (roles.length === 0) {
                const error = createError(
                    `The required account role "${roleName}" is not configured.`,
                    503
                );
                throw error;
            }

            await connection.query(
                `INSERT IGNORE INTO user_roles (user_id, role_id)
                 VALUES (?, ?)`,
                [userId, roles[0].role_id]
            );
        }

        await connection.query(
            `INSERT INTO login_attempts
                (email, ip_address, successful, attempted_at)
             VALUES (?, ?, FALSE, NOW())`,
            [normalizedEmail, ipAddress]
        );

        await connection.commit();

    } catch (error) {
        await connection.rollback();

        if (error.code === 'ER_DUP_ENTRY') {
            throw createError(
                'An account with these details already exists.',
                409
            );
        }

        throw error;

    } finally {
        connection.release();
    }

    const user = await getUserById(userId);

    // The account remains pending until its email address is verified.
    await sendVerificationEmail(user, verification.token);

    return {
        success: true,
        message: 'Registration successful. Please check your email to verify your account.',
        user: {
            userId: user.user_id,
            fullName: user.full_name,
            email: user.email,
            accountStatus: user.account_status,
            accountType: normalizedAccountType,
            publisherType: normalizedPublisherType,
            roles: requestedRoleNames
        }
    };
}


async function resendVerificationEmail(email) {
    const normalizedEmail = normalizeEmail(email);

    const genericResponse = {
        success: true,
        message: 'If an unverified account exists with that email address, a new verification email will be sent.'
    };

    const user = await getUserByEmail(normalizedEmail);

    // Keep the response identical for unknown, already verified and inactive
    // accounts so this endpoint cannot be used to enumerate registered users.
    if (
        !user ||
        user.email_verified_at ||
        user.account_status !== 'pending'
    ) {
        return genericResponse;
    }

    const verification = generateTokenWithExpiry(
        EMAIL_VERIFICATION_EXPIRY_MINUTES
    );

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        // Invalidate older unused links before issuing a fresh one.
        await connection.query(
            `UPDATE email_verifications
             SET verified_at = NOW()
             WHERE user_id = ?
               AND verified_at IS NULL`,
            [user.user_id]
        );

        await connection.query(
            `INSERT INTO email_verifications (
                user_id,
                token_hash,
                expires_at,
                created_at
            ) VALUES (?, ?, ?, NOW())`,
            [
                user.user_id,
                verification.tokenHash,
                verification.expiresAt
            ]
        );

        await connection.commit();

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }

    await sendVerificationEmail(user, verification.token);

    return genericResponse;
}

async function verifyEmail(token) {
    if (
        typeof token !== 'string' ||
        token.length < 32 ||
        token.length > 256
    ) {
        throw createError('A valid verification token is required.');
    }

    const crypto = require('crypto');

    const tokenHash = crypto
        .createHash('sha256')
        .update(token)
        .digest('hex');

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT verification_id, user_id
             FROM email_verifications
             WHERE token_hash = ?
               AND verified_at IS NULL
               AND expires_at > NOW()
             LIMIT 1
             FOR UPDATE`,
            [tokenHash]
        );

        if (rows.length === 0) {
            throw createError(
                'This verification link is invalid, expired or has already been used.',
                400
            );
        }

        const verification = rows[0];

        await connection.query(
            `UPDATE email_verifications
             SET verified_at = NOW()
             WHERE verification_id = ?`,
            [verification.verification_id]
        );

        await connection.query(
            `UPDATE users
             SET email_verified_at = NOW(),
                 account_status = 'active',
                 updated_at = NOW()
             WHERE user_id = ?
               AND account_status = 'pending'`,
            [verification.user_id]
        );

        await connection.commit();

        return {
            success: true,
            message: 'Your email address has been verified. Your account is now active.'
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

async function loginUser({
    email,
    password,
    ipAddress = null,
    userAgent = null
}) {
    const normalizedEmail = normalizeEmail(email);

    if (
        typeof password !== 'string' ||
        password.length === 0 ||
        password.length > 128
    ) {
        throw createError('Email address or password is incorrect.', 401);
    }

    const [attemptRows] = await db.query(
        `SELECT COUNT(*) AS failed_attempts
         FROM login_attempts
         WHERE email = ?
           AND successful = FALSE
           AND attempted_at >= DATE_SUB(
               NOW(),
               INTERVAL ? MINUTE
           )`,
        [
            normalizedEmail,
            LOGIN_ATTEMPT_WINDOW_MINUTES
        ]
    );

    if (
        Number(attemptRows[0].failed_attempts) >=
        MAX_FAILED_LOGIN_ATTEMPTS
    ) {
        throw createError(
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

    const user = users[0];

    if (!user) {
        await recordLoginAttempt(
            normalizedEmail,
            ipAddress,
            false
        );

        throw createError(
            'Email address or password is incorrect.',
            401
        );
    }

    const passwordIsValid = await verifyPassword(
        password,
        user.password_hash
    );

    if (!passwordIsValid) {
        await recordLoginAttempt(
            normalizedEmail,
            ipAddress,
            false
        );

        throw createError(
            'Email address or password is incorrect.',
            401
        );
    }

    if (!user.email_verified_at) {
        await recordLoginAttempt(
            normalizedEmail,
            ipAddress,
            false
        );

        throw createError(
            'Please verify your email address before logging in.',
            403
        );
    }

    if (user.account_status !== 'active') {
        await recordLoginAttempt(
            normalizedEmail,
            ipAddress,
            false
        );

        throw createError(
            'Your account is not currently active. Please contact support.',
            403
        );
    }

    await recordLoginAttempt(
        normalizedEmail,
        ipAddress,
        true
    );

    await db.query(
        `UPDATE users
         SET last_login_at = NOW(),
             updated_at = NOW()
         WHERE user_id = ?`,
        [user.user_id]
    );

    const session = await createSession({
        userId: user.user_id,
        ipAddress,
        userAgent
    });

    const roles = await getUserRoles(user.user_id);

    return {
        sessionToken: session.sessionToken,
        expiresAt: session.expiresAt,
        user: {
            userId: user.user_id,
            fullName: user.full_name,
            email: user.email,
            phone: user.phone,
            accountStatus: user.account_status,
            roles: roles.map(role => role.role_name)
        }
    };
}

async function logoutUser(sessionToken) {
    if (
        typeof sessionToken !== 'string' ||
        !sessionToken
    ) {
        throw createError('A valid session token is required.', 401);
    }

    const result = await revokeSessionByToken(sessionToken);

    return {
        success: true,
        message: result.success
            ? 'You have been logged out successfully.'
            : 'This session is already logged out or has expired.'
    };
}

async function requestPasswordReset(email) {
    const normalizedEmail = normalizeEmail(email);

    const genericResponse = {
        success: true,
        message: 'If an account exists with that email address, password reset instructions will be sent.'
    };

    const user = await getUserByEmail(normalizedEmail);

    if (!user || user.account_status === 'disabled') {
        return genericResponse;
    }

    const reset = generateTokenWithExpiry(
        PASSWORD_RESET_EXPIRY_MINUTES
    );

    await db.query(
        `UPDATE password_resets
         SET used_at = NOW()
         WHERE user_id = ?
           AND used_at IS NULL`,
        [user.user_id]
    );

    await db.query(
        `INSERT INTO password_resets (
            user_id,
            token_hash,
            expires_at,
            created_at
        ) VALUES (?, ?, ?, NOW())`,
        [
            user.user_id,
            reset.tokenHash,
            reset.expiresAt
        ]
    );

    await sendPasswordResetEmail(user, reset.token);

    return genericResponse;
}

async function resetPassword({
    token,
    newPassword
}) {
    if (
        typeof token !== 'string' ||
        token.length < 32 ||
        token.length > 256
    ) {
        throw createError('A valid password reset token is required.');
    }

    validatePassword(newPassword);

    const crypto = require('crypto');

    const tokenHash = crypto
        .createHash('sha256')
        .update(token)
        .digest('hex');

    const passwordHash = await hashPassword(newPassword);

    const connection = await db.getConnection();

    try {
        await connection.beginTransaction();

        const [rows] = await connection.query(
            `SELECT reset_id, user_id
             FROM password_resets
             WHERE token_hash = ?
               AND used_at IS NULL
               AND expires_at > NOW()
             LIMIT 1
             FOR UPDATE`,
            [tokenHash]
        );

        if (rows.length === 0) {
            throw createError(
                'This password reset link is invalid, expired or has already been used.',
                400
            );
        }

        const reset = rows[0];

        await connection.query(
            `UPDATE users
             SET password_hash = ?,
                 updated_at = NOW()
             WHERE user_id = ?`,
            [passwordHash, reset.user_id]
        );

        await connection.query(
            `UPDATE password_resets
             SET used_at = NOW()
             WHERE user_id = ?
               AND used_at IS NULL`,
            [reset.user_id]
        );

        // Revoke all existing sessions after a password change.
        await connection.query(
            `DELETE FROM user_sessions
             WHERE user_id = ?`,
            [reset.user_id]
        );

        await connection.commit();

        return {
            success: true,
            message: 'Your password has been changed. Please log in again.'
        };

    } catch (error) {
        await connection.rollback();
        throw error;

    } finally {
        connection.release();
    }
}

module.exports = {
    registerUser,
    resendVerificationEmail,
    verifyEmail,
    loginUser,
    logoutUser,
    requestPasswordReset,
    resetPassword
};
