
const express = require('express');
const router = express.Router();

const customerAuth = require('../middleware/customerAuth');

const {
    createOrder,
    getMyOrders,
    getOrderDetails
} = require('../controllers/orderController');

router.use(customerAuth);

router.post('/', createOrder);
router.get('/', getMyOrders);
router.get('/:orderId', getOrderDetails);

module.exports = router;
