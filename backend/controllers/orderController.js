
const db = require('../config/db');
const {
    isRetryableTransactionError,
    withTransactionRetry
} = require('../services/transactionRetry');

const { redis } = require('../config/redis');
const { randomBytes, createHash } = require('crypto');
const {
    syncProductsSafely
} = require('../services/productSearchService');

const fail = (status, message) => {
    const error = new Error(message);
    error.status = status;
    throw error;
};

const formatMoney = cents => (cents / 100).toFixed(2);

const parseResponse = value => {
    return typeof value === 'string'
        ? JSON.parse(value)
        : value;
};

const createOrder = withTransactionRetry('checkout', async (req, res) => {
    let connection;
    let transactionStarted = false;
    let commitStarted = false;

    try {
        const accountId = req.customer.id;

        const {
            shipping_city,
            shipping_country,
            request_key,
            items
        } = req.body || {};

        const city = String(shipping_city || '').trim();
        const country = String(shipping_country || '')
            .trim()
            .toUpperCase();

        if (!city || city.length > 80) {
            fail(400, 'Please enter a valid shipping city');
        }

        if (!/^[A-Z]{2}$/.test(country)) {
            fail(400, 'Please enter a valid country code');
        }

        if (
            typeof request_key !== 'string' ||
            !/^[a-zA-Z0-9_-]{16,64}$/.test(request_key)
        ) {
            fail(400, 'Invalid checkout request key');
        }

        if (
            !Array.isArray(items) ||
            items.length === 0 ||
            items.length > 100
        ) {
            fail(400, 'Invalid shopping bag');
        }

        const seen = new Set();

        const requestedItems = items.map(item => {
            const id = String(item?.product_id || '');
            const quantity = item?.quantity;

            if (
                !/^[1-9]\d{0,19}$/.test(id) ||
                !Number.isSafeInteger(quantity) ||
                quantity < 1 ||
                quantity > 999 ||
                seen.has(id)
            ) {
                fail(400, 'Invalid product or quantity');
            }

            seen.add(id);

            return {
                product_id: id,
                quantity
            };
        }).sort((a, b) =>
            a.product_id.localeCompare(b.product_id)
        );

        const requestHash = createHash('sha256')
            .update(JSON.stringify({
                city,
                country,
                items: requestedItems
            }))
            .digest('hex');

        const cartKey = `cart:customer:${accountId}`;

        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        const [accounts] = await connection.query(
            `SELECT id, first_name, last_name, email
             FROM customer_accounts
             WHERE id = ?
             FOR UPDATE`,
            [accountId]
        );

        if (accounts.length === 0) {
            fail(404, 'Customer account not found');
        }

        const account = accounts[0];

        const [previousRequests] = await connection.query(
            `SELECT request_hash, response_json
             FROM checkout_requests
             WHERE customer_account_id = ?
             AND request_key = ?`,
            [accountId, request_key]
        );

        if (previousRequests.length > 0) {
            const previous = previousRequests[0];

            if (previous.request_hash !== requestHash) {
                fail(409, 'Checkout request key already used');
            }

            if (!previous.response_json) {
                fail(409, 'Checkout request is incomplete');
            }

            commitStarted = true;

            await connection.commit();
            transactionStarted = false;

            return res.json({
                ...parseResponse(previous.response_json),
                duplicate_request: true
            });
        }

        const savedCart = await redis.hGetAll(cartKey);

        const cartMatches =
            Object.keys(savedCart).length === requestedItems.length &&
            requestedItems.every(item =>
                Number(savedCart[item.product_id]) === item.quantity
            );

        if (!cartMatches) {
            fail(409, 'Your bag has changed. Please review it again.');
        }

        await connection.query(
            `INSERT INTO checkout_requests
             (customer_account_id, request_key, request_hash)
             VALUES (?, ?, ?)`,
            [accountId, request_key, requestHash]
        );

        // Lock product rows in ascending numeric ID order.
        const productIds = requestedItems
            .map(item => item.product_id)
            .sort((a, b) =>
                BigInt(a) < BigInt(b) ? -1 :
                BigInt(a) > BigInt(b) ? 1 : 0
            );

        const products = [];

        for (const productId of productIds) {
            const [rows] = await connection.query(
                `SELECT
                    p.id,
                    p.tenant_id,
                    p.store_id,
                    p.title,
                    p.price,
                    p.stock_qty,
                    p.is_active,
                    s.name AS store_name,
                    s.currency
                 FROM products p
                 JOIN stores s
                    ON s.id = p.store_id
                    AND s.tenant_id = p.tenant_id
                 WHERE p.id = ?
                 FOR UPDATE`,
                [productId]
            );

            products.push(...rows);
        }

        if (products.length !== requestedItems.length) {
            fail(409, 'Some products are no longer available');
        }

        const quantities = new Map(
            requestedItems.map(item => [
                item.product_id,
                item.quantity
            ])
        );

        const groups = new Map();

        for (const product of products) {
            const quantity = quantities.get(
                String(product.id)
            );

            if (Number(product.is_active) !== 1) {
                fail(409, `${product.title} is unavailable`);
            }

            if (quantity > Number(product.stock_qty)) {
                fail(409, `Not enough stock for ${product.title}`);
            }

            const unitCents = Math.round(
                Number(product.price) * 100
            );

            if (
                !Number.isSafeInteger(unitCents) ||
                unitCents < 0
            ) {
                fail(409, 'Invalid product price');
            }

            const lineCents = unitCents * quantity;

            const groupKey =
                `${product.tenant_id}:${product.store_id}:${product.currency}`;

            if (!groups.has(groupKey)) {
                groups.set(groupKey, {
                    tenant_id: product.tenant_id,
                    store_id: product.store_id,
                    store_name: product.store_name,
                    currency: product.currency,
                    subtotalCents: 0,
                    itemCount: 0,
                    items: []
                });
            }

            const group = groups.get(groupKey);

            group.subtotalCents += lineCents;
            group.itemCount += quantity;

            group.items.push({
                id: product.id,
                title: product.title,
                quantity,
                unitCents,
                lineCents
            });

            if (
                group.itemCount > 65535 ||
                group.subtotalCents > 999999999999
            ) {
                fail(400, 'Order exceeds the allowed limit');
            }
        }

        const createdOrders = [];

        for (const group of groups.values()) {
            await connection.query(
                `INSERT INTO customers (
                    tenant_id,
                    store_id,
                    email,
                    first_name,
                    last_name,
                    city,
                    country_code,
                    created_at
                 )
                 VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
                 ON DUPLICATE KEY UPDATE id = id`,
                [
                    group.tenant_id,
                    group.store_id,
                    account.email,
                    account.first_name,
                    account.last_name,
                    city,
                    country
                ]
            );

            const [customers] = await connection.query(
                `SELECT id
                 FROM customers
                 WHERE store_id = ?
                 AND tenant_id = ?
                 AND email = ?
                 FOR UPDATE`,
                [
                    group.store_id,
                    group.tenant_id,
                    account.email
                ]
            );

            if (customers.length !== 1) {
                fail(409, 'Could not resolve store customer');
            }

            const customerId = customers[0].id;

            const orderNumber =
                'V-' + randomBytes(11).toString('hex').toUpperCase();

            const subtotal = formatMoney(group.subtotalCents);
            const shippingFee = '0.00';
            const discount = '0.00';
            const total = subtotal;

            const [orderResult] = await connection.query(
                `INSERT INTO orders (
                    tenant_id,
                    store_id,
                    customer_id,
                    order_number,
                    status,
                    channel,
                    currency,
                    subtotal,
                    shipping_fee,
                    discount,
                    total,
                    item_count,
                    shipping_city,
                    shipping_country,
                    created_at,
                    updated_at
                 )
                 VALUES (
                    ?, ?, ?, ?, 'pending', 'web',
                    ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW()
                 )`,
                [
                    group.tenant_id,
                    group.store_id,
                    customerId,
                    orderNumber,
                    group.currency,
                    subtotal,
                    shippingFee,
                    discount,
                    total,
                    group.itemCount,
                    city,
                    country
                ]
            );

            const orderId = orderResult.insertId;

            await connection.query(
                `INSERT INTO customer_order_links (
                    order_id,
                    customer_account_id
                 )
                 VALUES (?, ?)`,
                [orderId, accountId]
            );

            for (const item of group.items) {
                await connection.query(
                    `INSERT INTO order_items (
                        tenant_id,
                        order_id,
                        product_id,
                        quantity,
                        unit_price,
                        line_total
                     )
                     VALUES (?, ?, ?, ?, ?, ?)`,
                    [
                        group.tenant_id,
                        orderId,
                        item.id,
                        item.quantity,
                        formatMoney(item.unitCents),
                        formatMoney(item.lineCents)
                    ]
                );

                const [stockResult] = await connection.query(
                    `UPDATE products
                     SET stock_qty = stock_qty - ?
                     WHERE id = ?
                     AND tenant_id = ?
                     AND store_id = ?
                     AND is_active = 1
                     AND stock_qty >= ?`,
                    [
                        item.quantity,
                        item.id,
                        group.tenant_id,
                        group.store_id,
                        item.quantity
                    ]
                );

                if (stockResult.affectedRows !== 1) {
                    fail(409, `Stock changed for ${item.title}`);
                }
            }

            createdOrders.push({
                id: orderId,
                order_number: orderNumber,
                tenant_id: group.tenant_id,
                store_id: group.store_id,
                store_name: group.store_name,
                currency: group.currency,
                subtotal,
                shipping_fee: shippingFee,
                discount,
                total,
                item_count: group.itemCount,
                status: 'pending'
            });
        }

        const result = {
            success: true,
            message: 'Orders created successfully',
            orders: createdOrders
        };

        await connection.query(
            `UPDATE checkout_requests
             SET response_json = ?
             WHERE customer_account_id = ?
             AND request_key = ?`,
            [
                JSON.stringify(result),
                accountId,
                request_key
            ]
        );

        commitStarted = true;

        await connection.commit();
        transactionStarted = false;

        connection.release();
        connection = null;

        try {
            await syncProductsSafely(
                requestedItems.map(item => item.product_id)
            );
        } catch (error) {
            console.error(
                'Post-commit search synchronization failed:',
                error.message
            );
        }

        let cartCleared = false;

        try {
            const args = requestedItems.flatMap(item => [
                item.product_id,
                String(item.quantity)
            ]);

            const cleared = await redis.eval(
                `
                if redis.call('HLEN', KEYS[1]) ~= #ARGV / 2 then
                    return 0
                end

                for i = 1, #ARGV, 2 do
                    if redis.call('HGET', KEYS[1], ARGV[i]) ~= ARGV[i + 1] then
                        return 0
                    end
                end

                redis.call('DEL', KEYS[1])
                return 1
                `,
                {
                    keys: [cartKey],
                    arguments: args
                }
            );

            cartCleared = cleared === 1;
        } catch (error) {
            console.error('Cart cleanup error:', error.message);
        }

        return res.status(201).json({
            ...result,
            cart_cleared: cartCleared,
            ...(!cartCleared && {
                warning: 'Order created. Please review your shopping bag.'
            })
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

        console.error('Create order error:', error.message);

        return res.status(error.status || 500).json({
            success: false,
            message: error.status
                ? error.message
                : 'Failed to create order'
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
});

const getMyOrders = async (req, res) => {
    try {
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
                s.name AS store_name
             FROM customer_order_links l
             JOIN orders o
                ON o.id = l.order_id
             JOIN stores s
                ON s.id = o.store_id
                AND s.tenant_id = o.tenant_id
             WHERE l.customer_account_id = ?
             ORDER BY o.created_at DESC, o.id DESC
             LIMIT 100`,
            [req.customer.id]
        );

        return res.json({
            success: true,
            orders
        });

    } catch (error) {
        console.error('Get orders error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve orders'
        });
    }
};

const getOrderDetails = async (req, res) => {
    try {
        const { orderId } = req.params;

        if (!/^[1-9]\d{0,19}$/.test(String(orderId))) {
            return res.status(400).json({
                success: false,
                message: 'Invalid order ID'
            });
        }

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
                s.name AS store_name
             FROM customer_order_links l
             JOIN orders o
                ON o.id = l.order_id
             JOIN stores s
                ON s.id = o.store_id
                AND s.tenant_id = o.tenant_id
             WHERE l.customer_account_id = ?
             AND o.id = ?`,
            [req.customer.id, orderId]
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
                p.category,
                p.image_url,
                oi.quantity,
                oi.unit_price,
                oi.line_total
             FROM order_items oi
             JOIN orders o
                ON o.id = oi.order_id
                AND o.tenant_id = oi.tenant_id
             JOIN customer_order_links l
                ON l.order_id = o.id
             JOIN products p
                ON p.id = oi.product_id
                AND p.tenant_id = oi.tenant_id
                AND p.store_id = o.store_id
             WHERE oi.order_id = ?
             AND l.customer_account_id = ?`,
            [orderId, req.customer.id]
        );

        return res.json({
            success: true,
            order: {
                ...orders[0],
                items
            }
        });

    } catch (error) {
        console.error('Order details error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve order details'
        });
    }
};

module.exports = {
    createOrder,
    getMyOrders,
    getOrderDetails
};
