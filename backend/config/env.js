
require('dotenv').config();

const requiredVariables = [
    'MYSQLHOST',
    'MYSQLUSER',
    'MYSQLPASSWORD',
    'MYSQLDATABASE',
    'OWNER_EMAIL'
];

function validateEnvironment() {
    const missingVariables = requiredVariables.filter(
        variable => !process.env[variable]
    );

    if (missingVariables.length > 0) {
        throw new Error(
            `Missing required environment variables: ${missingVariables.join(', ')}`
        );
    }

    const port = Number(process.env.MYSQLPORT || 3306);

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('MYSQLPORT must be a valid port number.');
    }

    console.log('Environment configuration validated.');
}

module.exports = {
    validateEnvironment
};
