
const express = require('express');
const router = express.Router();

const customerAuth = require('../middleware/customerAuth');

const {
    simulatePayment,
    getOrderPayments
} = require('../controllers/paymentController');

router.use(customerAuth);

router.post('/', simulatePayment);
router.get('/:orderId', getOrderPayments);

module.exports = router;
