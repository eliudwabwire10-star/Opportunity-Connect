
const fs = require('fs');
const path = require('path');

const logDirectory = path.join(__dirname, '..', 'logs');

if (!fs.existsSync(logDirectory)) {
    fs.mkdirSync(logDirectory, { recursive: true });
}

function writeLog(level, message, details = {}) {
    const timestamp = new Date().toISOString();

    const logEntry = {
        timestamp,
        level,
        message,
        details
    };

    const formattedLog = JSON.stringify(logEntry);

    const logFile = path.join(
        logDirectory,
        `${level.toLowerCase()}.log`
    );

    if (process.env.NODE_ENV !== 'production') {
        console.log(formattedLog);
    }

    try {
        fs.appendFileSync(logFile, formattedLog + '\n');
    } catch (error) {
        console.error('Unable to write log:', error.message);
    }
}

const logger = {
    info(message, details = {}) {
        writeLog('INFO', message, details);
    },

    warn(message, details = {}) {
        writeLog('WARN', message, details);
    },

    error(message, details = {}) {
        writeLog('ERROR', message, details);
    },

    security(message, details = {}) {
        writeLog('SECURITY', message, details);
    }
};

module.exports = logger;
