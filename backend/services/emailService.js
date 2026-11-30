
const nodemailer = require('nodemailer');

function getEmailConfiguration() {
    const requiredVariables = [
        'EMAIL_HOST',
        'EMAIL_USER',
        'EMAIL_PASSWORD',
        'EMAIL_FROM'
    ];

    const missing = requiredVariables.filter(
        name => !process.env[name]
    );

    if (missing.length > 0) {
        throw new Error(
            `Missing email configuration: ${missing.join(', ')}`
        );
    }

    const port = Number(process.env.EMAIL_PORT || 587);

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
        throw new Error('EMAIL_PORT must be a valid port number.');
    }

    return {
        host: process.env.EMAIL_HOST,
        port,
        secure: port === 465,
        auth: {
            user: process.env.EMAIL_USER,
            pass: process.env.EMAIL_PASSWORD
        }
    };
}

let transporter = null;

function getTransporter() {
    if (!transporter) {
        transporter = nodemailer.createTransport(
            getEmailConfiguration()
        );
    }

    return transporter;
}

async function verifyEmailConnection() {
    try {
        await getTransporter().verify();

        console.log('Email service connected successfully.');

        return true;

    } catch (error) {
        console.error(
            'Email service connection failed:',
            error.message
        );

        throw error;
    }
}

async function sendEmail({ to, subject, html, text }) {
    if (!to || !subject || (!html && !text)) {
        throw new Error(
            'Recipient, subject and email content are required.'
        );
    }

    try {
        const result = await getTransporter().sendMail({
            from: process.env.EMAIL_FROM,
            to,
            subject,
            html,
            text
        });

        return {
            success: true,
            messageId: result.messageId
        };

    } catch (error) {
        console.error('Email delivery failed:', error.message);

        throw new Error('Unable to deliver email.');
    }
}

async function sendVerificationEmail({
    to,
    name,
    verificationUrl
}) {
    if (!verificationUrl) {
        throw new Error('Verification URL is required.');
    }

    const safeName = escapeHtml(name);
    const safeUrl = escapeHtml(verificationUrl);

    return sendEmail({
        to,
        subject: 'Verify Your Opportunity Connect Account',

        text: `Hello ${name},

Thank you for registering with Opportunity Connect.

Please verify your email address using this link:

${verificationUrl}

If you did not create this account, you can ignore this email.`,

        html: `
            <div style="font-family:Arial,sans-serif;line-height:1.6;color:#333;">
                <h2>Welcome to Opportunity Connect</h2>

                <p>Hello ${safeName},</p>

                <p>
                    Thank you for registering.
                    Please verify your email address to activate your account.
                </p>

                <p>
                    <a href="${safeUrl}"
                       style="display:inline-block;background:#1a365d;color:#fff;padding:12px 20px;text-decoration:none;border-radius:5px;">
                       Verify Email Address
                    </a>
                </p>

                <p>
                    If you did not create this account, you can ignore this email.
                </p>

                <p>Opportunity Connect Team</p>
            </div>
        `
    });
}

async function sendPasswordResetEmail({
    to,
    name,
    resetUrl
}) {
    if (!resetUrl) {
        throw new Error('Password reset URL is required.');
    }

    const safeName = escapeHtml(name);
    const safeUrl = escapeHtml(resetUrl);

    return sendEmail({
        to,
        subject: 'Reset Your Opportunity Connect Password',

        text: `Hello ${name},

We received a request to reset your Opportunity Connect password.

Use this link to reset your password:

${resetUrl}

If you did not request this, you can ignore this email.`,

        html: `
            <div style="font-family:Arial,sans-serif;line-height:1.6;color:#333;">
                <h2>Password Reset</h2>

                <p>Hello ${safeName},</p>

                <p>
                    We received a request to reset your password.
                </p>

                <p>
                    <a href="${safeUrl}"
                       style="display:inline-block;background:#1a365d;color:#fff;padding:12px 20px;text-decoration:none;border-radius:5px;">
                       Reset Password
                    </a>
                </p>

                <p>
                    If you did not request this, you can ignore this email.
                </p>

                <p>Opportunity Connect Team</p>
            </div>
        `
    });
}

async function sendNotificationEmail({
    to,
    name,
    subject,
    message
}) {
    return sendEmail({
        to,
        subject,

        text: `Hello ${name},\n\n${message}`,

        html: `
            <div style="font-family:Arial,sans-serif;line-height:1.6;color:#333;">
                <h2>Opportunity Connect</h2>

                <p>Hello ${escapeHtml(name)},</p>

                <p>${escapeHtml(message)}</p>

                <p>Opportunity Connect Team</p>
            </div>
        `
    });
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[character]);
}

module.exports = {
    getTransporter,
    verifyEmailConnection,
    sendEmail,
    sendVerificationEmail,
    sendPasswordResetEmail,
    sendNotificationEmail
};
