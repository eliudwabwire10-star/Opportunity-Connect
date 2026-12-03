const crypto = require('crypto');
const sharp = require('sharp');
const service = require('../services/userService');
const photoStorage = require('../services/profilePhotoStorage');

async function getCurrentUser(req, res, next) {
    try {
        const user = await service.getUserById(req.user.userId);
        if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
        res.json({ success: true, user });
    } catch (error) { next(error); }
}

async function updateCurrentUser(req, res, next) {
    try {
        const user = await service.updateUser(req.user.userId, req.body);
        res.json({ success: true, message: 'Account updated.', user });
    } catch (error) { next(error); }
}

async function getCurrentProfile(req, res, next) {
    try {
        const profile = await service.getUserProfile(req.user.userId);
        res.json({ success: true, profile });
    } catch (error) { next(error); }
}

async function updateCurrentProfile(req, res, next) {
    try {
        const profile = await service.createOrUpdateProfile(req.user.userId, req.body);
        res.json({ success: true, message: 'Profile updated.', profile });
    } catch (error) { next(error); }
}

async function uploadProfilePhoto(req, res, next) {
    let uploadedKey;
    try {
        if (!req.file) return res.status(400).json({ success: false, message: 'Choose an image first.' });
        const image = sharp(req.file.buffer, { failOn: 'error' });
        const metadata = await image.metadata();
        if (!['jpeg', 'png', 'webp'].includes(metadata.format)) {
            return res.status(400).json({ success: false, message: 'Use a JPG, PNG or WebP image.' });
        }
        const processed = await image.rotate().resize(600, 600, {
            fit: 'cover', position: 'centre', withoutEnlargement: true
        }).webp({ quality: 84 }).toBuffer();
        const filename = `${req.user.userId}-${crypto.randomUUID()}.webp`;
        uploadedKey = `profile-photos/${filename}`;
        await photoStorage.save(uploadedKey, processed);
        const photoUrl = `/api/users/profile-photos/${filename}`;
        const previous = await service.getUserProfile(req.user.userId);
        await service.updateProfilePhoto(req.user.userId, photoUrl);
        if (previous?.profile_photo?.startsWith('/api/users/profile-photos/')) {
            const oldFilename = previous.profile_photo.split('/').pop();
            if (oldFilename && oldFilename !== filename && /^[0-9]+-[a-f0-9-]+\.webp$/i.test(oldFilename)) {
                photoStorage.remove(`profile-photos/${oldFilename}`).catch(error =>
                    console.error('Could not remove previous profile photo:', error.message)
                );
            }
        }
        res.json({ success: true, message: 'Profile photo updated.', profilePhoto: photoUrl });
    } catch (error) {
        if (uploadedKey) photoStorage.remove(uploadedKey).catch(() => {});
        next(error);
    }
}

async function getProfilePhoto(req, res, next) {
    try {
        const filename = req.params.filename;
        if (!/^[0-9]+-[a-f0-9-]+\.webp$/i.test(filename)) {
            return res.status(404).end();
        }
        const object = await photoStorage.get(`profile-photos/${filename}`);
        res.set({
            'Content-Type': 'image/webp',
            'Cache-Control': 'public, max-age=86400',
            'X-Content-Type-Options': 'nosniff'
        });
        object.Body.pipe(res);
    } catch (error) {
        if (error.name === 'NoSuchKey' || error.$metadata?.httpStatusCode === 404) {
            return res.status(404).end();
        }
        next(error);
    }
}

async function getCurrentUserRoles(req, res, next) {
    try {
        const roles = await service.getUserRoles(req.user.userId);
        res.json({ success: true, roles });
    } catch (error) { next(error); }
}

module.exports = {
    getCurrentUser, updateCurrentUser, getCurrentProfile, updateCurrentProfile,
    uploadProfilePhoto, getProfilePhoto, getCurrentUserRoles
};