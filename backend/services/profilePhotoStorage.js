const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');

const required = ['S3_ENDPOINT', 'S3_BUCKET', 'S3_REGION', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'];
for (const name of required) {
    if (!process.env[name]) throw new Error(name + ' must be configured for profile photo storage.');
}

const client = new S3Client({
    region: process.env.S3_REGION,
    endpoint: process.env.S3_ENDPOINT,
    forcePathStyle: true,
    credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID,
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY
    }
});

async function save(key, buffer) {
    await client.send(new PutObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: key,
        Body: buffer,
        ContentType: 'image/webp',
        CacheControl: 'public, max-age=86400'
    }));
}

async function get(key) {
    return client.send(new GetObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: key
    }));
}

async function remove(key) {
    await client.send(new DeleteObjectCommand({
        Bucket: process.env.S3_BUCKET,
        Key: key
    }));
}

module.exports = { save, get, remove };