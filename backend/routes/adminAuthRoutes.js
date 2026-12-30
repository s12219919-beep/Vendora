const express = require('express');

const { logout } = require('../controllers/sessionController');

const {
    loginAdmin,
    getAdminProfile
} = require('../controllers/adminAuthController');

const {
    getAdminSellers,
    createAdminSeller,
    updateAdminSellerStatus
} = require('../controllers/adminSellerController');

const adminAuth = require('../middleware/adminAuth');

const adminLoginLimiter = require('../middleware/adminLoginLimiter');

const router = express.Router();

router.post('/login', adminLoginLimiter, loginAdmin);

router.get('/profile', adminAuth, getAdminProfile);

router.post('/logout', adminAuth, logout);

router.get('/sellers', adminAuth, getAdminSellers);

router.post('/sellers', adminAuth, createAdminSeller);

router.patch(
    '/sellers/:id/status',
    adminAuth,
    updateAdminSellerStatus
);

module.exports = router;