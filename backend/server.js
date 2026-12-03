
require('dotenv').config();

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');

const { validateEnvironment } = require('./config/env');
const db = require('./config/db');
const { verifyEmailConnection } = require('./services/emailService');

const errorHandler = require('./middleware/errorHandler');
const notFound = require('./middleware/notFound');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const opportunityRoutes = require('./routes/opportunityRoutes');
const applicationRoutes = require('./routes/applicationRoutes');
const applicationFormRoutes = require('./routes/applicationFormRoutes');
const organisationRoutes = require('./routes/organisationRoutes');
const publisherRoutes = require('./routes/publisherRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const activityRoutes = require('./routes/activityRoutes');
const engagementRoutes = require('./routes/engagementRoutes');
const moderationRoutes = require('./routes/moderationRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const pushNotificationRoutes = require('./routes/pushNotificationRoutes');
const reportRoutes = require('./routes/reportRoutes');
const roleRoutes = require('./routes/roleRoutes');
const searchHistoryRoutes = require('./routes/searchHistoryRoutes');
const emailLogRoutes = require('./routes/emailLogRoutes');
const adminRoutes = require('./routes/adminRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const mpesaRoutes = require('./routes/mpesaRoutes');

const app = express();
const PORT = Number(process.env.PORT) || 5000;

const allowedOrigins = (process.env.FRONTEND_URL || '')
    .split(',')
    .map(origin => origin.trim().replace(/\/$/, ''))
    .filter(Boolean);

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet());

app.use(cors({
    origin(origin, callback) {
        if (!origin) return callback(null, true);

        const normalizedOrigin = origin.replace(/\/$/, '');
        const localDevelopmentOrigin =
            process.env.NODE_ENV === 'development' &&
            /^http:\/\/localhost(:\d+)?$/.test(normalizedOrigin);

        if (
            allowedOrigins.includes(normalizedOrigin) ||
            localDevelopmentOrigin
        ) {
            return callback(null, true);
        }

        return callback(new Error('This origin is not permitted by the API CORS policy.'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
    maxAge: 86400
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many requests. Please try again later.' }
});

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many authentication attempts. Please try again later.' }
});

app.get('/health', (req, res) => {
    res.status(200).json({
        success: true,
        service: 'Opnect API',
        status: 'running',
        timestamp: new Date().toISOString()
    });
});

app.use('/api', apiLimiter);
app.use('/api/mpesa', mpesaRoutes);
app.use('/api/auth', authLimiter, authRoutes);

app.use('/api/users', userRoutes);
app.use('/api/opportunities', opportunityRoutes);
app.use('/api/applications', applicationRoutes);
app.use('/api/application-forms', applicationFormRoutes);
app.use('/api/organisations', organisationRoutes);
app.use('/api/publishers', publisherRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/engagement', engagementRoutes);
app.use('/api/moderation', moderationRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/push-notifications', pushNotificationRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/roles', roleRoutes);
app.use('/api/search-history', searchHistoryRoutes);
app.use('/api/email-logs', emailLogRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/payments', paymentRoutes);

app.use(notFound);
app.use(errorHandler);

async function ensurePlatformOwner() {
    const ownerEmail = String(process.env.OWNER_EMAIL || '').trim().toLowerCase();

    if (!ownerEmail) {
        throw new Error('OWNER_EMAIL must be configured before the API can start.');
    }

    const [users] = await db.query(
        `SELECT user_id, email
         FROM users
         WHERE LOWER(email) = ?
         LIMIT 1`,
        [ownerEmail]
    );

    if (users.length === 0) {
        throw new Error('The configured platform owner account was not found. Register and verify OWNER_EMAIL before startup.');
    }

    const [roles] = await db.query(
        `SELECT role_id
         FROM roles
         WHERE LOWER(REPLACE(role_name, '_', ' ')) = 'super admin'
         LIMIT 1`
    );

    if (roles.length === 0) {
        throw new Error('The Super Admin system role is missing from the database.');
    }

    await db.query(
        `INSERT IGNORE INTO user_roles (user_id, role_id)
         VALUES (?, ?)`,
        [users[0].user_id, roles[0].role_id]
    );

    const [publisherRoles] = await db.query(
        `SELECT role_id
         FROM roles
         WHERE LOWER(REPLACE(role_name, '_', ' ')) = 'individual publisher'
         LIMIT 1`
    );

    if (publisherRoles.length === 0) {
        throw new Error('The Individual Publisher system role is missing from the database.');
    }

    await db.query(
        `INSERT IGNORE INTO user_roles (user_id, role_id)
         VALUES (?, ?)`,
        [users[0].user_id, publisherRoles[0].role_id]
    );

    console.log('Platform owner account verified with Super Admin and Individual Publisher roles ensured.');
}

async function startServer() {
    try {
        validateEnvironment();

        const databaseConnected = await db.testDatabaseConnection();
        if (!databaseConnected) {
            throw new Error('The database connection could not be established.');
        }

        // Ensure only the configured owner account receives the Super Admin role.
        await ensurePlatformOwner();

        // Verify Gmail API authentication before starting the server.
        console.log('Checking Gmail API authentication...');

        await verifyEmailConnection();

        console.log('Gmail API connection verified successfully.');

        const server = app.listen(PORT, '0.0.0.0', () => {
            console.log('OPPORTUNITY CONNECT API STARTED');
            console.log(`Port: ${PORT}`);
            console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
            console.log('Health endpoint: /health');
        });

        const shutdown = signal => {
            console.log(`${signal} received. Shutting down gracefully.`);

            server.close(async () => {
                try {
                    await db.closeDatabaseConnection();
                    process.exit(0);
                } catch (error) {
                    console.error('Error while closing database:', error.message);
                    process.exit(1);
                }
            });
        };

        process.on('SIGTERM', () => shutdown('SIGTERM'));
        process.on('SIGINT', () => shutdown('SIGINT'));

    } catch (error) {
        console.error('SERVER STARTUP FAILED:', error.message);
        process.exit(1);
    }
}

if (require.main === module) {
    startServer();
}

module.exports = { app, startServer };
