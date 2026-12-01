
const { google } = require('googleapis');
const MailComposer = require('nodemailer/lib/mail-composer');

function getEmailConfiguration() {
    const requiredVariables = [
        'GMAIL_CLIENT_ID',
        'GMAIL_CLIENT_SECRET',
        'GMAIL_REFRESH_TOKEN',
        'GMAIL_USER',
        'EMAIL_FROM'
    ];

    const missing = requiredVariables.filter(
        name => !process.env[name]
    );

    if (missing.length > 0) {
        throw new Error(
            `Missing Gmail API configuration: ${missing.join(', ')}`
        );
    }

    return {
        clientId: process.env.GMAIL_CLIENT_ID,
        clientSecret: process.env.GMAIL_CLIENT_SECRET,
        redirectUri: process.env.GMAIL_REDIRECT_URI || undefined,
        refreshToken: process.env.GMAIL_REFRESH_TOKEN,
        user: process.env.GMAIL_USER,
        from: process.env.EMAIL_FROM
    };
}

function getGmailOAuth2Client() {
    const config = getEmailConfiguration();

    const oauth2Client = new google.auth.OAuth2(
        config.clientId,
        config.clientSecret,
        config.redirectUri
    );

    oauth2Client.setCredentials({
        refresh_token: config.refreshToken
    });

    return oauth2Client;
}

function getGmailClient() {
    return google.gmail({
        version: 'v1',
        auth: getGmailOAuth2Client()
    });
}

async function verifyEmailConnection() {
    try {
        const oauth2Client = getGmailOAuth2Client();

        const token = await oauth2Client.getAccessToken();

        if (!token || !token.token) {
            throw new Error('Unable to obtain Gmail access token.');
        }

        console.log('Gmail API authentication successful.');

        return true;

    } catch (error) {
        console.error(
            'Gmail API authentication failed:',
            error.message
        );

        throw error;
    }
}

async function sendViaGmailApi({
    to,
    subject,
    html,
    text,
    headers = {}
}) {
    if (!to || !subject || (!html && !text)) {
        throw new Error(
            'Recipient, subject and email content are required.'
        );
    }

    try {
        const config = getEmailConfiguration();

        const mail = new MailComposer({
            from: config.from,
            to,
            subject,
            text,
            html,
            headers
        });

        const message = await mail.compile().build();

        const rawMessage = Buffer
            .from(message)
            .toString('base64url');

        const gmail = getGmailClient();

        const result = await gmail.users.messages.send({
            userId: config.user,
            requestBody: {
                raw: rawMessage
            }
        });

        console.log('Email sent successfully through Gmail API.');

        return {
            success: true,
            messageId: result.data.id
        };

    } catch (error) {
        const googleError =
            error.response?.data?.error?.message ||
            error.message;

        console.error(
            'Gmail API email delivery failed:',
            googleError
        );

        throw new Error('Unable to deliver email.');
    }
}

async function sendEmail({
    to,
    subject,
    html,
    text
}) {
    return sendViaGmailApi({
        to,
        subject,
        html,
        text
    });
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
    getEmailConfiguration,
    getGmailOAuth2Client,
    getGmailClient,
    verifyEmailConnection,
    sendViaGmailApi,
    sendEmail,
    sendVerificationEmail,
    sendPasswordResetEmail,
    sendNotificationEmail
};
