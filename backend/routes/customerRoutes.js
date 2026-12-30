const { logout } = require('../controllers/sessionController');
const express = require('express');
const router = express.Router();

const {
    customerRegister,
    customerLogin
} = require('../controllers/customerController');

const customerAuth = require('../middleware/customerAuth');

router.post('/register', customerRegister);
router.post('/login', customerLogin);

router.get('/profile', customerAuth, (req, res) => {
    res.json({
        success: true,
        message: 'Customer authenticated successfully',
        customer: req.customer
    });
});
router.post('/logout', customerAuth, logout);
module.exports = router;
