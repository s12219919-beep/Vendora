const db = require('../config/db');
const {
    isRetryableTransactionError,
    withTransactionRetry
} = require('../services/transactionRetry');

const { randomUUID } = require('crypto');

const fail = (status, message) => {
    const error = new Error(message);
    error.status = status;
    throw error;
};

const simulatePayment = withTransactionRetry('payment', async (req, res) => {
    let connection;
    let transactionStarted = false;
    let commitStarted = false;

    try {
        const accountId = req.customer.id;

        const {
            order_id,
            provider = 'card'
        } = req.body || {};

        const simulationMode =
            process.env.PAYMENT_SIMULATION_MODE || 'success';

        if (!/^[1-9]\d{0,19}$/.test(String(order_id || ''))) {
            fail(400, 'Invalid order ID');
        }

        if (!['card', 'paypal', 'wallet'].includes(provider)) {
            fail(400, 'Invalid payment provider');
        }

        if (!['success', 'failure'].includes(simulationMode)) {
            fail(503, 'Payment simulation is unavailable');
        }

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        const [orders] = await connection.query(
            `SELECT
                o.id,
                o.tenant_id,
                o.store_id,
                o.order_number,
                o.status,
                o.total,
                o.currency
             FROM orders o
             JOIN customer_order_links l
                ON l.order_id = o.id
             WHERE o.id = ?
             AND l.customer_account_id = ?
             FOR UPDATE`,
            [order_id, accountId]
        );

        if (orders.length === 0) {
            fail(404, 'Order not found');
        }

        const order = orders[0];

        const [existingPayments] = await connection.query(
            `SELECT
                id,
                order_id,
                provider,
                status,
                amount,
                currency,
                provider_ref,
                created_at
             FROM payments
             WHERE order_id = ?
             AND tenant_id = ?
             AND status = 'captured'
             ORDER BY id DESC
             LIMIT 1
             FOR UPDATE`,
            [order.id, order.tenant_id]
        );

        if (
            ['paid', 'fulfilled', 'shipped', 'delivered'].includes(
                order.status
            ) &&
            existingPayments.length > 0
        ) {
            commitStarted = true;
            await connection.commit();
            transactionStarted = false;

            return res.json({
                success: true,
                message: 'Order has already been paid',
                simulated: true,
                duplicate_payment: true,
                order_status: order.status,
                payment: existingPayments[0]
            });
        }

        if (order.status !== 'pending') {
            fail(409, 'Order is not eligible for payment');
        }

        if (existingPayments.length > 0) {
            fail(409, 'Order already has a captured payment');
        }

        const paymentStatus =
            simulationMode === 'success'
                ? 'captured'
                : 'failed';

        const providerRef = `SIM-${randomUUID()}`;

        const [paymentResult] = await connection.query(
            `INSERT INTO payments (
                tenant_id,
                order_id,
                provider,
                status,
                amount,
                currency,
                provider_ref,
                created_at
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, NOW())`,
            [
                order.tenant_id,
                order.id,
                provider,
                paymentStatus,
                order.total,
                order.currency,
                providerRef
            ]
        );

        let orderStatus = 'pending';

        if (paymentStatus === 'captured') {
            const [orderResult] = await connection.query(
                `UPDATE orders
                 SET status = 'paid',
                     updated_at = NOW()
                 WHERE id = ?
                 AND tenant_id = ?
                 AND store_id = ?
                 AND status = 'pending'`,
                [
                    order.id,
                    order.tenant_id,
                    order.store_id
                ]
            );

            if (orderResult.affectedRows !== 1) {
                fail(409, 'Order status has changed');
            }

            orderStatus = 'paid';
        }

        commitStarted = true;

        await connection.commit();
        transactionStarted = false;

        const payment = {
            id: paymentResult.insertId,
            order_id: order.id,
            order_number: order.order_number,
            provider,
            status: paymentStatus,
            amount: order.total,
            currency: order.currency,
            provider_ref: providerRef
        };

        if (paymentStatus === 'failed') {
            return res.status(402).json({
                success: false,
                message: 'Simulated payment failed',
                simulated: true,
                order_status: orderStatus,
                payment
            });
        }

        return res.status(201).json({
            success: true,
            message: 'Simulated payment completed successfully',
            simulated: true,
            order_status: orderStatus,
            payment
        });

    } catch (error) {
        let rolledBack = false;

        if (connection && transactionStarted) {
            try {
                await connection.rollback();
                rolledBack = true;
            } catch (rollbackError) {
                console.error(
                    'Transaction rollback failed:',
                    rollbackError.message
                );

                connection.destroy();
                connection = null;
            }
        }

        if (
            rolledBack &&
            !commitStarted &&
            isRetryableTransactionError(error)
        ) {
            error.transactionRolledBack = true;
            throw error;
        }

        console.error(
            'Payment error:',
            error.message
        );

        return res.status(error.status || 500).json({
            success: false,
            message: error.status
                ? error.message
                : 'Failed to process payment'
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

const getOrderPayments = async (req, res) => {
    try {
        const accountId = req.customer.id;
        const { orderId } = req.params;

        if (!/^[1-9]\d{0,19}$/.test(String(orderId))) {
            fail(400, 'Invalid order ID');
        }

        const [orders] = await db.query(
            `SELECT
                o.id,
                o.order_number,
                o.status
             FROM orders o
             JOIN customer_order_links l
                ON l.order_id = o.id
             WHERE o.id = ?
             AND l.customer_account_id = ?`,
            [orderId, accountId]
        );

        if (orders.length === 0) {
            fail(404, 'Order not found');
        }

        const [payments] = await db.query(
            `SELECT
                p.id,
                p.order_id,
                p.provider,
                p.status,
                p.amount,
                p.currency,
                p.provider_ref,
                p.created_at
             FROM payments p
             JOIN orders o
                ON o.id = p.order_id
                AND o.tenant_id = p.tenant_id
             JOIN customer_order_links l
                ON l.order_id = o.id
             WHERE p.order_id = ?
             AND l.customer_account_id = ?
             ORDER BY p.created_at DESC, p.id DESC`,
            [orderId, accountId]
        );

        return res.json({
            success: true,
            order: orders[0],
            payments
        });

    } catch (error) {
        console.error(
            'Get payments error:',
            error.message
        );

        return res.status(error.status || 500).json({
            success: false,
            message: error.status
                ? error.message
                : 'Failed to retrieve payments'
        });
    }
};

module.exports = {
    simulatePayment,
    getOrderPayments
};