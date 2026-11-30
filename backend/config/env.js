
require('dotenv').config();

const requiredVariables = [
    'MYSQLHOST',
    'MYSQLUSER',
    'MYSQLPASSWORD',
    'MYSQLDATABASE',
    'JWT_SECRET'
];

function validateEnvironment() {
    const missingVariables = requiredVariables.filter(
        variable => !process.env[variable]
    );

    if (missingVariables.length > 0) {
        console.error(
            'Missing required environment variables:',
            missingVariables.join(', ')
        );

        process.exit(1);
    }

    if (process.env.JWT_SECRET.length < 32) {
        console.error(
            'JWT_SECRET must contain at least 32 characters.'
        );

        process.exit(1);
    }

    console.log('Environment configuration validated.');
}

module.exports = {
    validateEnvironment
};
