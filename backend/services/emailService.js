
const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',

    auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASSWORD
    }
});

/**
 * Verify email server configuration and connection.
 */
async function verifyEmailConnection() {
    try {
        await transporter.verify();
        console.log('Email service connected successfully.');
        return true;
    } catch (error) {
        console.error('Email service connection failed:', error.message);
        throw error;
    }
}

/**
 * General email sending function.
 */
async function sendEmail({
    to,
    subject,
    html,
    text
}) {
    if (!to || !subject || (!html && !text)) {
        throw new Error('Recipient, subject and email content are required.');
    }

    const mailOptions = {
        from: process.env.EMAIL_FROM,
        to,
        subject,
        html,
        text
    };

    try {
        const result = await transporter.sendMail(mailOptions);

        return {
            success: true,
            messageId: result.messageId
        };
    } catch (error) {
        console.error('Email delivery failed:', error.message);
        throw new Error('Unable to deliver email.');
    }
}

/**
 * Email verification.
 */
async function sendVerificationEmail({
    to,
    name,
    verificationUrl
}) {
    return sendEmail({
        to,
        subject: 'Verify Your Opportunity Connect Account',

        text: `Hello ${name},

Please verify your email address using this link:

${verificationUrl}

If you did not create this account, you can ignore this email.`,

        html: `
            <div style="font-family: Arial, sans-serif; line-height: 1.6;">
                <h2>Welcome to Opportunity Connect</h2>

                <p>Hello ${escapeHtml(name)},</p>

                <p>
                    Thank you for registering.
                    Please verify your email address to activate
                    your account.
                </p>

                <p>
                    <a href="${escapeHtml(verificationUrl)}"
                       style="background:#1a365d;
                       color:white;
                       padding:12px 20px;
                       text-decoration:none;
                       border-radius:5px;">
                       Verify Email Address
                    </a>
                </p>

                <p>
                    If you did not create this account,
                    you can ignore this email.
                </p>

                <p>Opportunity Connect Team</p>
            </div>
        `
    });
}

/**
 * Password reset email.
 */
async function sendPasswordResetEmail({
    to,
    name,
    resetUrl
}) {
    return sendEmail({
        to,
        subject: 'Reset Your Opportunity Connect Password',

        text: `Hello ${name},

Use the following link to reset your password:

${resetUrl}

If you did not request a password reset, ignore this email.`,

        html: `
            <div style="font-family: Arial, sans-serif; line-height: 1.6;">
                <h2>Password Reset</h2>

                <p>Hello ${escapeHtml(name)},</p>

                <p>
                    We received a request to reset your password.
                </p>

                <p>
                    <a href="${escapeHtml(resetUrl)}"
                       style="background:#1a365d;
                       color:white;
                       padding:12px 20px;
                       text-decoration:none;
                       border-radius:5px;">
                       Reset Password
                    </a>
                </p>

                <p>
                    If you did not request this,
                    you can ignore this email.
                </p>

                <p>Opportunity Connect Team</p>
            </div>
        `
    });
}

/**
 * General account and platform notifications.
 */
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
            <div style="font-family: Arial, sans-serif; line-height: 1.6;">
                <h2>Opportunity Connect</h2>

                <p>Hello ${escapeHtml(name)},</p>

                <p>${escapeHtml(message)}</p>

                <p>Opportunity Connect Team</p>
            </div>
        `
    });
}

/**
 * Escape HTML characters in dynamic content.
 */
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
    transporter,
    verifyEmailConnection,
    sendEmail,
    sendVerificationEmail,
    sendPasswordResetEmail,
    sendNotificationEmail
};
