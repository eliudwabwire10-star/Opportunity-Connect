
const path = require('path');
const crypto = require('crypto');

const ALLOWED_FILE_TYPES = {
    image: ['image/jpeg', 'image/png', 'image/webp'],
    document: [
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ]
};

const MAX_FILE_SIZE = {
    image: 5 * 1024 * 1024,
    document: 10 * 1024 * 1024
};

function validateFile({ originalName, mimeType, size, category }) {
    if (!originalName || !mimeType || !Number.isFinite(Number(size))) {
        throw new Error('File name, MIME type and file size are required.');
    }

    if (!Object.prototype.hasOwnProperty.call(ALLOWED_FILE_TYPES, category)) {
        throw new Error('Unsupported file category.');
    }

    if (!ALLOWED_FILE_TYPES[category].includes(mimeType)) {
        throw new Error('This file type is not permitted.');
    }

    if (Number(size) <= 0 || Number(size) > MAX_FILE_SIZE[category]) {
        throw new Error('The file size is invalid or exceeds the permitted limit.');
    }

    return true;
}

function createSafeFileName(originalName) {
    const extension = path.extname(originalName).toLowerCase();
    const allowedExtensions = [
        '.jpg',
        '.jpeg',
        '.png',
        '.webp',
        '.pdf',
        '.doc',
        '.docx'
    ];

    if (!allowedExtensions.includes(extension)) {
        throw new Error('Unsupported file extension.');
    }

    return `${crypto.randomUUID()}${extension}`;
}

function prepareFileMetadata({
    originalName,
    mimeType,
    size,
    category
}) {
    validateFile({
        originalName,
        mimeType,
        size,
        category
    });

    return {
        originalName: path.basename(originalName),
        storedName: createSafeFileName(originalName),
        mimeType,
        size: Number(size),
        category
    };
}

function validateStoredFileUrl(fileUrl) {
    if (!fileUrl || typeof fileUrl !== 'string') {
        throw new Error('A stored file URL is required.');
    }

    let parsedUrl;

    try {
        parsedUrl = new URL(fileUrl);
    } catch {
        throw new Error('Invalid file URL.');
    }

    if (parsedUrl.protocol !== 'https:') {
        throw new Error('Stored file URLs must use HTTPS.');
    }

    return parsedUrl.toString();
}

module.exports = {
    validateFile,
    createSafeFileName,
    prepareFileMetadata,
    validateStoredFileUrl
};
