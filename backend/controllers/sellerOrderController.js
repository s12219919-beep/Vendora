const db = require('../config/db');

const validStatuses = [
    'pending',
    'paid',
    'fulfilled',
    'shipped',
    'delivered',
    'cancelled',
    'refunded'
];

const allowedTransitions = {
    paid: 'fulfilled',
    fulfilled: 'shipped',
    shipped: 'delivered'
};

const isValidId = value =>
    /^[1-9]\d{0,19}$/.test(String(value));

const getSellerOrders = async (req, res) => {
    try {
        const { tenant_id, store_id } = req.seller;

        const {
            search = '',
            status = 'all',
            page = '1',
            limit = '20'
        } = req.query;

        if (
            typeof search !== 'string' ||
            search.length > 190 ||
            !['all', ...validStatuses].includes(status) ||
            !/^[1-9]\d{0,5}$/.test(String(page)) ||
            !/^[1-9]\d{0,2}$/.test(String(limit)) ||
            Number(limit) > 100
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid filters'
            });
        }

        const currentPage = Number(page);
        const pageSize = Number(limit);
        const offset = (currentPage - 1) * pageSize;

        let conditions = `
            WHERE o.tenant_id = ?
            AND o.store_id = ?
        `;

        const params = [
            tenant_id,
            store_id
        ];

        if (status !== 'all') {
            conditions += ' AND o.status = ?';
            params.push(status);
        }

        if (search.trim()) {
            const value = `%${search.trim()}%`;

            conditions += `
                AND (
                    o.order_number LIKE ?
                    OR c.first_name LIKE ?
                    OR c.last_name LIKE ?
                    OR c.email LIKE ?
                )
            `;

            params.push(
                value,
                value,
                value,
                value
            );
        }

        const joins = `
            FROM orders o
            JOIN customers c
                ON c.id = o.customer_id
                AND c.tenant_id = o.tenant_id
                AND c.store_id = o.store_id
        `;

        const [counts] = await db.query(
            `SELECT COUNT(*) AS total
             ${joins}
             ${conditions}`,
            params
        );

        const [orders] = await db.query(
            `SELECT
                o.id,
                o.order_number,
                o.status,
                o.currency,
                o.subtotal,
                o.shipping_fee,
                o.discount,
                o.total,
                o.item_count,
                o.shipping_city,
                o.shipping_country,
                o.created_at,
                o.updated_at,
                c.first_name,
                c.last_name,
                c.email
             ${joins}
             ${conditions}
             ORDER BY o.created_at DESC, o.id DESC
             LIMIT ? OFFSET ?`,
            [
                ...params,
                pageSize,
                offset
            ]
        );

        const total = Number(counts[0].total);

        return res.json({
            success: true,
            orders,
            pagination: {
                page: currentPage,
                limit: pageSize,
                total,
                total_pages: Math.ceil(total / pageSize)
            }
        });

    } catch (error) {
        console.error(
            'Seller orders error:',
            error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve orders'
        });
    }
};

const getSellerOrderDetails = async (req, res) => {
    try {
        const { tenant_id, store_id } = req.seller;
        const { id } = req.params;

        if (!isValidId(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid order ID'
            });
        }

        const [orders] = await db.query(
            `SELECT
                o.*,
                c.first_name,
                c.last_name,
                c.email
             FROM orders o
             JOIN customers c
                ON c.id = o.customer_id
                AND c.tenant_id = o.tenant_id
                AND c.store_id = o.store_id
             WHERE o.id = ?
             AND o.tenant_id = ?
             AND o.store_id = ?
             LIMIT 1`,
            [id, tenant_id, store_id]
        );

        if (orders.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Order not found'
            });
        }

        const [items] = await db.query(
            `SELECT
                oi.id,
                oi.product_id,
                p.title,
                p.sku,
                p.category,
                p.image_url,
                oi.quantity,
                oi.unit_price,
                oi.line_total
             FROM order_items oi
             JOIN products p
                ON p.id = oi.product_id
                AND p.tenant_id = oi.tenant_id
             WHERE oi.order_id = ?
             AND oi.tenant_id = ?
             AND p.store_id = ?
             ORDER BY oi.id`,
            [id, tenant_id, store_id]
        );

        const [payments] = await db.query(
            `SELECT
                id,
                provider,
                status,
                amount,
                currency,
                created_at
             FROM payments
             WHERE order_id = ?
             AND tenant_id = ?
             ORDER BY id DESC`,
            [id, tenant_id]
        );

        return res.json({
            success: true,
            order: {
                ...orders[0],
                items,
                payments
            }
        });

    } catch (error) {
        console.error(
            'Seller order details error:',
            error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve order details'
        });
    }
};

const updateSellerOrderStatus = async (req, res) => {
    try {
        const { tenant_id, store_id } = req.seller;
        const { id } = req.params;
        const { status } = req.body || {};

        if (
            !isValidId(id) ||
            !['fulfilled', 'shipped', 'delivered'].includes(status)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid order ID or status'
            });
        }

        const [orders] = await db.query(
            `SELECT id, status
             FROM orders
             WHERE id = ?
             AND tenant_id = ?
             AND store_id = ?
             LIMIT 1`,
            [id, tenant_id, store_id]
        );

        if (orders.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Order not found'
            });
        }

        const currentStatus = orders[0].status;

        if (currentStatus === status) {
            return res.json({
                success: true,
                message: 'Order already has this status',
                status
            });
        }

        if (allowedTransitions[currentStatus] !== status) {
            return res.status(409).json({
                success: false,
                message: 'Invalid order status transition'
            });
        }

        const [result] = await db.query(
            `UPDATE orders
             SET status = ?,
                 updated_at = NOW()
             WHERE id = ?
             AND tenant_id = ?
             AND store_id = ?
             AND status = ?`,
            [
                status,
                id,
                tenant_id,
                store_id,
                currentStatus
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(409).json({
                success: false,
                message: 'Order status changed. Please refresh'
            });
        }

        return res.json({
            success: true,
            message: 'Order status updated successfully',
            status
        });

    } catch (error) {
        console.error(
            'Update seller order error:',
            error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Failed to update order status'
        });
    }
};

module.exports = {
    getSellerOrders,
    getSellerOrderDetails,
    updateSellerOrderStatus
};