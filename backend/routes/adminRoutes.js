const express = require('express');
const adminAuth = require('../middleware/adminAuth');

const {
    getStats,
    getCustomers,
    getStores,
    getProducts,
    getOrders,
    getPayments
} = require('../controllers/adminController');

const router = express.Router();

router.use(adminAuth);

router.get('/stats', getStats);
router.get('/customers', getCustomers);
router.get('/stores', getStores);
router.get('/products', getProducts);
router.get('/orders', getOrders);
router.get('/payments', getPayments);


const {
    getShardedCatalogSummary
} = require('../controllers/shardingController');

router.get(
    '/sharding/catalog-summary',
    getShardedCatalogSummary
);

module.exports = router;