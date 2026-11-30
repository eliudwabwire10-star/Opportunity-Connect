
const crypto = require('crypto');

/**
 * Generate a cryptographically secure random token.
 */
function generateToken(bytes = 32) {
    if (!Number.isInteger(bytes) || bytes < 16 || bytes > 128) {
        throw new Error('Token length must be between 16 and 128 bytes.');
    }

    return crypto.randomBytes(bytes).toString('hex');
}

/**
 * Hash a token before storing it in the database.
 * Never store raw verification or reset tokens.
 */
function hashToken(token) {
    if (!token || typeof token !== 'string') {
        throw new Error('A valid token is required.');
    }

    return crypto
        .createHash('sha256')
        .update(token)
        .digest('hex');
}

/**
 * Compare a supplied token with its stored hash.
 */
function verifyToken(token, storedHash) {
    if (
        typeof token !== 'string' ||
        typeof storedHash !== 'string' ||
        !/^[a-f0-9]{64}$/i.test(storedHash)
    ) {
        return false;
    }

    const suppliedHash = hashToken(token);

    const suppliedBuffer = Buffer.from(suppliedHash, 'hex');
    const storedBuffer = Buffer.from(storedHash, 'hex');

    return crypto.timingSafeEqual(
        suppliedBuffer,
        storedBuffer
    );
}

/**
 * Generate a token with an expiration date.
 */
function generateTokenWithExpiry(expiryMinutes = 30) {
    if (
        !Number.isFinite(expiryMinutes) ||
        expiryMinutes <= 0 ||
        expiryMinutes > 10080
    ) {
        throw new Error('Invalid token expiration period.');
    }

    const token = generateToken();

    const expiresAt = new Date(
        Date.now() + expiryMinutes * 60 * 1000
    );

    return {
        token,
        tokenHash: hashToken(token),
        expiresAt
    };
}

/**
 * Check whether a token has expired.
 */
function isTokenExpired(expiresAt) {
    if (!expiresAt) {
        return true;
    }

    const expiryDate = new Date(expiresAt);

    if (Number.isNaN(expiryDate.getTime())) {
        return true;
    }

    return Date.now() >= expiryDate.getTime();
}

/**
 * Validate a token and its expiration.
 */
function validateToken(token, storedHash, expiresAt) {
    if (isTokenExpired(expiresAt)) {
        return {
            valid: false,
            reason: 'TOKEN_EXPIRED'
        };
    }

    if (!verifyToken(token, storedHash)) {
        return {
            valid: false,
            reason: 'INVALID_TOKEN'
        };
    }

    return {
        valid: true,
        reason: null
    };
}

module.exports = {
    generateToken,
    hashToken,
    verifyToken,
    generateTokenWithExpiry,
    isTokenExpired,
    validateToken
};
