
const express = require('express');
const router = express.Router();

const { sellerLogin } = require('../controllers/sellerController');

const {
    getSellerProducts,
    createSellerProduct,
    updateSellerProduct,
    deleteSellerProduct
} = require('../controllers/sellerProductController');

const sellerAuth = require('../middleware/sellerAuth');

router.post('/login', sellerLogin);

router.get('/profile', sellerAuth, (req, res) => {
    res.json({
        success: true,
        message: 'Seller authenticated successfully',
        seller: req.seller
    });
});

router.get('/products', sellerAuth, getSellerProducts);
router.post('/products', sellerAuth, createSellerProduct);
router.put('/products/:id', sellerAuth, updateSellerProduct);
router.delete('/products/:id', sellerAuth, deleteSellerProduct);

module.exports = router;
