const express = require('express');
const router = express.Router();

const { sellerLogin } = require('../controllers/sellerController');

const {
    registerSellerStore
} = require('../controllers/sellerRegisterController');

const { logout } = require('../controllers/sessionController');

const {
    getSellerProducts,
    createSellerProduct,
    updateSellerProduct,
    deleteSellerProduct
} = require('../controllers/sellerProductController');

const {
    getSellerOrders,
    getSellerOrderDetails,
    updateSellerOrderStatus
} = require('../controllers/sellerOrderController');

const {
    getSellerStore,
    updateSellerStore
} = require('../controllers/sellerStoreController');

const { getSellerSales } = require('../controllers/sellerSalesController');

const sellerAuth = require('../middleware/sellerAuth');

router.post('/register', registerSellerStore);

router.post('/login', sellerLogin);

router.post('/logout', sellerAuth, logout);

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

router.get('/sales', sellerAuth, getSellerSales);

router.get('/orders', sellerAuth, getSellerOrders);

router.get('/orders/:id', sellerAuth, getSellerOrderDetails);

router.patch(
    '/orders/:id/status',
    sellerAuth,
    updateSellerOrderStatus
);

router.get('/store', sellerAuth, getSellerStore);

router.put('/store', sellerAuth, updateSellerStore);


const {
    getShardedSellerCatalog,
    getShardedSellerProduct
} = require('../controllers/shardingController');

router.get(
    '/sharding/catalog',
    sellerAuth,
    getShardedSellerCatalog
);

router.get(
    '/sharding/catalog/:id',
    sellerAuth,
    getShardedSellerProduct
);

module.exports = router;