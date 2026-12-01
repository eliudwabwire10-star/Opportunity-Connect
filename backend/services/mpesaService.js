
const MPESA_TIMEOUT_MS = 30000;

let cachedAccessToken = null;
let accessTokenExpiresAt = 0;

/**
 * Return the correct Daraja API base URL.
 */
function getBaseUrl() {
    const environment = String(
        process.env.MPESA_ENVIRONMENT || 'sandbox'
    ).trim().toLowerCase();

    if (environment === 'sandbox') {
        return 'https://sandbox.safaricom.co.ke';
    }

    if (environment === 'production') {
        return 'https://api.safaricom.co.ke';
    }

    throw new Error(
        'MPESA_ENVIRONMENT must be sandbox or production.'
    );
}

/**
 * Check that the required Daraja configuration exists.
 */
function getMpesaConfiguration() {
    const requiredVariables = [
        'MPESA_CONSUMER_KEY',
        'MPESA_CONSUMER_SECRET',
        'MPESA_SHORTCODE',
        'MPESA_PASSKEY',
        'MPESA_CALLBACK_URL'
    ];

    const missingVariables = requiredVariables.filter(
        variable => !process.env[variable]
    );

    if (missingVariables.length > 0) {
        throw new Error(
            `Missing M-Pesa configuration: ${missingVariables.join(', ')}`
        );
    }

    const callbackUrl = process.env.MPESA_CALLBACK_URL.trim();

    let parsedCallbackUrl;

    try {
        parsedCallbackUrl = new URL(callbackUrl);
    } catch {
        throw new Error('MPESA_CALLBACK_URL is not a valid URL.');
    }

    if (parsedCallbackUrl.protocol !== 'https:') {
        throw new Error(
            'MPESA_CALLBACK_URL must use HTTPS.'
        );
    }

    return {
        consumerKey: process.env.MPESA_CONSUMER_KEY,
        consumerSecret: process.env.MPESA_CONSUMER_SECRET,
        shortcode: process.env.MPESA_SHORTCODE.trim(),
        passkey: process.env.MPESA_PASSKEY,
        callbackUrl,
        transactionType:
            process.env.MPESA_TRANSACTION_TYPE ||
            'CustomerPayBillOnline'
    };
}

/**
 * Create the Daraja STK password.
 *
 * Password format:
 * Base64(Shortcode + Passkey + Timestamp)
 */
function createStkPassword(shortcode, passkey, timestamp) {
    return Buffer.from(
        `${shortcode}${passkey}${timestamp}`
    ).toString('base64');
}

/**
 * Generate the timestamp required by Daraja.
 * Safaricom expects YYYYMMDDHHmmss in East Africa Time.
 */
function getMpesaTimestamp() {
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Africa/Nairobi',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
    }).formatToParts(new Date());

    const values = {};

    for (const part of parts) {
        if (part.type !== 'literal') {
            values[part.type] = part.value;
        }
    }

    return (
        values.year +
        values.month +
        values.day +
        values.hour +
        values.minute +
        values.second
    );
}

/**
 * Convert a Kenyan mobile number to 254XXXXXXXXX.
 */
function normalizeKenyanPhoneNumber(phoneNumber) {
    if (!phoneNumber) {
        throw new Error('M-Pesa phone number is required.');
    }

    let phone = String(phoneNumber)
        .trim()
        .replace(/[\s\-()+]/g, '');

    if (phone.startsWith('0')) {
        phone = `254${phone.substring(1)}`;
    } else if (phone.startsWith('+254')) {
        phone = phone.substring(1);
    } else if (
        phone.length === 9 &&
        /^[71]/.test(phone)
    ) {
        phone = `254${phone}`;
    }

    if (!/^254[17]\d{8}$/.test(phone)) {
        throw new Error(
            'Enter a valid Kenyan mobile number beginning with 07, 01 or 254.'
        );
    }

    return phone;
}

/**
 * Make a request to Daraja and return parsed JSON.
 */
async function makeDarajaRequest(
    endpoint,
    options = {}
) {
    const response = await fetch(
        `${getBaseUrl()}${endpoint}`,
        {
            ...options,
            signal: AbortSignal.timeout(MPESA_TIMEOUT_MS)
        }
    );

    const responseText = await response.text();

    let responseData;

    try {
        responseData = responseText
            ? JSON.parse(responseText)
            : {};
    } catch {
        throw new Error(
            'Safaricom returned an invalid response.'
        );
    }

    if (!response.ok) {
        const message =
            responseData.errorMessage ||
            responseData.error_description ||
            responseData.message ||
            'Daraja request failed.';

        throw new Error(
            `M-Pesa API error (${response.status}): ${message}`
        );
    }

    return responseData;
}

/**
 * Get a Daraja OAuth access token.
 *
 * The token is cached in memory until shortly before expiry.
 */
async function getAccessToken() {
    const now = Date.now();

    if (
        cachedAccessToken &&
        now < accessTokenExpiresAt
    ) {
        return cachedAccessToken;
    }

    const configuration = getMpesaConfiguration();

    const credentials = Buffer.from(
        `${configuration.consumerKey}:${configuration.consumerSecret}`
    ).toString('base64');

    const response = await makeDarajaRequest(
        '/oauth/v1/generate?grant_type=client_credentials',
        {
            method: 'GET',
            headers: {
                Authorization: `Basic ${credentials}`,
                Accept: 'application/json'
            }
        }
    );

    if (!response.access_token) {
        throw new Error(
            'Safaricom did not return an access token.'
        );
    }

    const expiresIn = Number(response.expires_in) || 3599;

    cachedAccessToken = response.access_token;

    accessTokenExpiresAt =
        Date.now() + Math.max(60, expiresIn - 60) * 1000;

    return cachedAccessToken;
}

/**
 * Send an M-Pesa STK Push request.
 *
 * This requests payment from the customer's phone.
 * It does not confirm that payment has been completed.
 */
async function initiateStkPush({
    phoneNumber,
    amount,
    accountReference,
    transactionDescription
}) {
    const configuration = getMpesaConfiguration();

    const numericAmount = Number(amount);

    if (
        !Number.isInteger(numericAmount) ||
        numericAmount <= 0
    ) {
        throw new Error(
            'M-Pesa STK amount must be a positive whole number in KES.'
        );
    }

    const phone = normalizeKenyanPhoneNumber(phoneNumber);

    if (!accountReference) {
        throw new Error('Payment account reference is required.');
    }

    const reference = String(accountReference)
        .replace(/[^a-zA-Z0-9]/g, '')
        .substring(0, 12);

    if (!reference) {
        throw new Error(
            'Payment account reference is invalid.'
        );
    }

    const description = String(
        transactionDescription || 'Opportunity Connect'
    )
        .replace(/[^a-zA-Z0-9 ._-]/g, '')
        .substring(0, 13);

    const timestamp = getMpesaTimestamp();

    const password = createStkPassword(
        configuration.shortcode,
        configuration.passkey,
        timestamp
    );

    const accessToken = await getAccessToken();

    const requestBody = {
        BusinessShortCode: configuration.shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: configuration.transactionType,
        Amount: numericAmount,
        PartyA: phone,
        PartyB: configuration.shortcode,
        PhoneNumber: phone,
        CallBackURL: configuration.callbackUrl,
        AccountReference: reference,
        TransactionDesc: description
    };

    const response = await makeDarajaRequest(
        '/mpesa/stkpush/v1/processrequest',
        {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                Accept: 'application/json'
            },
            body: JSON.stringify(requestBody)
        }
    );

    return {
        merchantRequestId:
            response.MerchantRequestID || null,

        checkoutRequestId:
            response.CheckoutRequestID || null,

        responseCode:
            response.ResponseCode || null,

        responseDescription:
            response.ResponseDescription || null,

        customerMessage:
            response.CustomerMessage || null,

        accepted:
            String(response.ResponseCode) === '0'
    };
}

/**
 * Query the status of an STK Push request.
 *
 * A query result is not automatically treated as a verified
 * payment. The payment verification service must interpret it.
 */
async function queryStkPushStatus(checkoutRequestId) {
    if (!checkoutRequestId) {
        throw new Error(
            'Checkout request ID is required.'
        );
    }

    const configuration = getMpesaConfiguration();

    const timestamp = getMpesaTimestamp();

    const password = createStkPassword(
        configuration.shortcode,
        configuration.passkey,
        timestamp
    );

    const accessToken = await getAccessToken();

    const requestBody = {
        BusinessShortCode: configuration.shortcode,
        Password: password,
        Timestamp: timestamp,
        CheckoutRequestID: String(checkoutRequestId)
    };

    return makeDarajaRequest(
        '/mpesa/stkpushquery/v1/query',
        {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
                Accept: 'application/json'
            },
            body: JSON.stringify(requestBody)
        }
    );
}

/**
 * Clear the cached access token.
 * Useful for tests or controlled credential changes.
 */
function clearAccessTokenCache() {
    cachedAccessToken = null;
    accessTokenExpiresAt = 0;
}

module.exports = {
    getAccessToken,
    normalizeKenyanPhoneNumber,
    initiateStkPush,
    queryStkPushStatus,
    clearAccessTokenCache
};
