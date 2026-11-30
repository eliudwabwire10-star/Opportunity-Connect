
const bcrypt = require('bcryptjs');

const SALT_ROUNDS = 12;

// =====================================
// HASH PASSWORD
// =====================================

async function hashPassword(password) {
    if (typeof password !== 'string' || !password) {
        throw new Error('A valid password is required.');
    }

    if (password.length > 128) {
        throw new Error('Password exceeds the maximum allowed length.');
    }

    return await bcrypt.hash(password, SALT_ROUNDS);
}


// =====================================
// VERIFY PASSWORD
// =====================================

async function verifyPassword(password, hashedPassword) {
    if (
        typeof password !== 'string' ||
        typeof hashedPassword !== 'string' ||
        !password ||
        !hashedPassword
    ) {
        return false;
    }

    return await bcrypt.compare(password, hashedPassword);
}


// =====================================
// EXPORT FUNCTIONS
// =====================================

module.exports = {
    hashPassword,
    verifyPassword
};
