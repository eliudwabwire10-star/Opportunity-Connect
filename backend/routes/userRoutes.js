const express = require('express');
const multer = require('multer');
const router = express.Router();

const authenticateUser = require('../middleware/auth');
const userController = require('../controllers/userController');

const profilePhotoUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter(req, file, callback) {
        const allowed = ['image/jpeg', 'image/png', 'image/webp'];
        if (!allowed.includes(file.mimetype)) {
            return callback(new Error('Choose a JPG, PNG or WebP image.'));
        }
        callback(null, true);
    }
});

// Profile pictures are public profile assets; upload remains authenticated.
router.get('/profile-photos/:filename', userController.getProfilePhoto);

router.use(authenticateUser);

router.get('/me', userController.getCurrentUser);
router.patch('/me', userController.updateCurrentUser);
router.get('/me/profile', userController.getCurrentProfile);
router.patch('/me/profile', userController.updateCurrentProfile);
router.post('/me/profile/photo', profilePhotoUpload.single('profilePhoto'), userController.uploadProfilePhoto);
router.get('/me/roles', userController.getCurrentUserRoles);

module.exports = router;