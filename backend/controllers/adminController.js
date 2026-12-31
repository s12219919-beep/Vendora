const db = require('../config/db');
const { getOrLoad } = require('../services/adminCacheService');

const getPagination = query => {
    const page = Math.max(
        1,
        parseInt(query.page, 10) || 1
    );

    const limit = Math.min(
        100,
        Math.max(1, parseInt(query.limit, 10) || 20)
    );

    return {
        page,
        limit,
        offset: (page - 1) * limit
    };
};

const getSearch = query => {
    return typeof query.search === 'string'
        ? query.search.trim().slice(0, 190)
        : '';
};

const handleError = (res, error, message) => {
    console.error(message, error.message);

    return res.status(500).json({
        success: false,
        message
    });
};

const loadDashboardStats = async () => {
    const [
        [tenants],
        [stores],
        [products],
        [customers],
        [customerAccounts],
        [paymentGroups],
        [orderStatuses],
        [recentOrders]
    ] = await Promise.all([
        db.query(
            'SELECT COUNT(*) AS total FROM tenants'
        ),
        db.query(
            'SELECT COUNT(*) AS total FROM stores'
        ),
        db.query(
            `SELECT
                COUNT(*) AS total,
                COALESCE(SUM(is_active = 1), 0) AS active,
                COALESCE(SUM(stock_qty = 0), 0) AS out_of_stock
             FROM products`
        ),
        db.query(
            'SELECT COUNT(*) AS total FROM customers'
        ),
        db.query(
            'SELECT COUNT(*) AS total FROM customer_accounts'
        ),
        db.query(
            `SELECT
                status,
                currency,
                SUM(amount) AS total,
                COUNT(*) AS payment_count
             FROM payments
             GROUP BY status, currency
             ORDER BY status, currency`
        ),
        db.query(
            `SELECT
                status,
                COUNT(*) AS total
             FROM orders
             GROUP BY status`
        ),
        db.query(
            `SELECT
                o.id,
                o.order_number,
                o.status,
                o.total,
                o.currency,
                o.created_at,
                s.name AS store_name
             FROM orders o
             STRAIGHT_JOIN stores s
                ON s.id = o.store_id
                AND s.tenant_id = o.tenant_id
             ORDER BY o.id DESC
             LIMIT 10`
        )
    ]);

    const totalOrders = orderStatuses.reduce(
        (sum, row) => sum + Number(row.total),
        0
    );

    const totalPayments = paymentGroups.reduce(
        (sum, row) => sum + Number(row.payment_count),
        0
    );

    const paymentCount = status => paymentGroups
        .filter(row => row.status === status)
        .reduce(
            (sum, row) => sum + Number(row.payment_count),
            0
        );

    const revenue = paymentGroups
        .filter(row => row.status === 'captured')
        .map(({ currency, total, payment_count }) => ({
            currency,
            total,
            payment_count
        }));

    return {
        success: true,
        stats: {
            total_tenants: Number(tenants[0].total),
            total_stores: Number(stores[0].total),
            total_products: Number(products[0].total),
            active_products: Number(products[0].active),
            out_of_stock_products: Number(
                products[0].out_of_stock
            ),
            total_customers: Number(customers[0].total),
            registered_customers: Number(
                customerAccounts[0].total
            ),
            total_orders: totalOrders,
            total_payments: totalPayments,
            captured_payments: paymentCount('captured'),
            failed_payments: paymentCount('failed'),
            refunded_payments: paymentCount('refunded')
        },
        revenue,
        order_statuses: orderStatuses,
        recent_orders: recentOrders
    };

};

const getStats = async (req, res) => {
    try {
        const result = await getOrLoad(
            'dashboard',
            loadDashboardStats,
            60,
            600
        );

        res.set('X-Cache', result.cacheStatus);
        res.set(
            'X-Data-As-Of',
            new Date(result.generatedAt).toISOString()
        );

        res.set('Cache-Control', 'no-store');

        return res.json(result.value);

    } catch (error) {
        return handleError(
            res,
            error,
            'Failed to retrieve dashboard statistics'
        );
    }
};

const getCustomers = async (req, res) => {
    try {
        const { page, limit, offset } =
            getPagination(req.query);

        const search = getSearch(req.query);

        const conditions = [];
        const params = [];

        if (search) {
            conditions.push(
                `(c.first_name LIKE ?
                  OR c.last_name LIKE ?
                  OR c.email LIKE ?)`
            );

            const value = `%${search}%`;

            params.push(value, value, value);
        }

        const where = conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

        const [count] = await db.query(
            `SELECT COUNT(*) AS total
             FROM customer_accounts c
             ${where}`,
            params
        );

        const [customers] = await db.query(
            `SELECT
                c.id,
                c.first_name,
                c.last_name,
                c.email,
                c.created_at,
                (
                    SELECT COUNT(*)
                    FROM customer_order_links l
                    WHERE l.customer_account_id = c.id
                ) AS order_count
             FROM customer_accounts c
             ${where}
             ORDER BY c.id DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        const total = Number(count[0].total);

        return res.json({
            success: true,
            customers,
            pagination: {
                page,
                limit,
                total,
                total_pages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        return handleError(
            res,
            error,
            'Failed to retrieve customers'
        );
    }
};

const getStores = async (req, res) => {
    try {
        const { page, limit, offset } =
            getPagination(req.query);

        const search = getSearch(req.query);

        const conditions = [];
        const params = [];

        if (search) {
            conditions.push(
                '(s.name LIKE ? OR s.slug LIKE ?)'
            );

            const value = `%${search}%`;

            params.push(value, value);
        }

        const where = conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

        const [count] = await db.query(
            `SELECT COUNT(*) AS total
             FROM stores s
             ${where}`,
            params
        );

        const [stores] = await db.query(
            `SELECT
                s.id,
                s.tenant_id,
                s.name,
                s.slug,
                s.currency,
                s.created_at,
                (
                    SELECT COUNT(*)
                    FROM products p
                    WHERE p.store_id = s.id
                    AND p.tenant_id = s.tenant_id
                ) AS product_count
             FROM stores s
             ${where}
             ORDER BY s.id DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        const total = Number(count[0].total);

        return res.json({
            success: true,
            stores,
            pagination: {
                page,
                limit,
                total,
                total_pages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        return handleError(
            res,
            error,
            'Failed to retrieve stores'
        );
    }
};

const getProducts = async (req, res) => {
    try {
        const { page, limit, offset } =
            getPagination(req.query);

        const search = getSearch(req.query);
        const status = req.query.status;

        const conditions = [];
        const params = [];

        if (search) {
            conditions.push(
                `(p.title LIKE ?
                  OR p.sku LIKE ?
                  OR p.category LIKE ?
                  OR s.name LIKE ?)`
            );

            const value = `%${search}%`;

            params.push(
                value,
                value,
                value,
                value
            );
        }

        if (status === 'active') {
            conditions.push('p.is_active = 1');
        }

        if (status === 'inactive') {
            conditions.push('p.is_active = 0');
        }

        if (status === 'out_of_stock') {
            conditions.push('p.stock_qty = 0');
        }

        const where = conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

        const [count] = await db.query(
            `SELECT COUNT(*) AS total
             FROM products p
             JOIN stores s
                ON s.id = p.store_id
                AND s.tenant_id = p.tenant_id
             ${where}`,
            params
        );

        const [products] = await db.query(
            `SELECT
                p.id,
                p.tenant_id,
                p.store_id,
                p.title,
                p.sku,
                p.category,
                p.price,
                p.stock_qty,
                p.is_active,
                p.image_url,
                s.name AS store_name,
                s.currency
             FROM products p
             ${where ? 'JOIN' : 'STRAIGHT_JOIN'} stores s
                ON s.id = p.store_id
                AND s.tenant_id = p.tenant_id
             ${where}
             ORDER BY p.id DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        const total = Number(count[0].total);

        return res.json({
            success: true,
            products,
            pagination: {
                page,
                limit,
                total,
                total_pages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        return handleError(
            res,
            error,
            'Failed to retrieve products'
        );
    }
};

const loadOrderCounts = async () => {
    const [rows] = await db.query(`SELECT o.status, COUNT(*) AS total
             FROM orders o
             JOIN stores s
                ON s.id = o.store_id
                AND s.tenant_id = o.tenant_id
             JOIN customers c
                ON c.id = o.customer_id
                AND c.store_id = o.store_id
                AND c.tenant_id = o.tenant_id
             GROUP BY o.status`);
    return rows;
};

const loadPaymentCounts = async () => {
    const [rows] = await db.query(`SELECT p.status, COUNT(*) AS total
             FROM payments p
             JOIN orders o
                ON o.id = p.order_id
                AND o.tenant_id = p.tenant_id
             GROUP BY p.status`);
    return rows;
};

const getOrders = async (req, res) => {
    try {
        const { page, limit, offset } =
            getPagination(req.query);

        const search = getSearch(req.query);
        const status = req.query.status;

        const validStatuses = [
            'pending',
            'paid',
            'fulfilled',
            'shipped',
            'delivered',
            'cancelled',
            'refunded'
        ];

        const conditions = [];
        const params = [];

        if (search.startsWith('=')) {
            conditions.push('o.order_number = ?');
            params.push(search.slice(1).trim());

        } else if (search) {
            conditions.push(
                `(o.order_number LIKE ?
                  OR c.email LIKE ?
                  OR s.name LIKE ?)`
            );

            const value = `%${search}%`;

            params.push(value, value, value);
        }

        if (validStatuses.includes(status)) {
            conditions.push('o.status = ?');
            params.push(status);
        }

        const where = conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

        let total;

        if (search) {
            const [count] = await db.query(
                `SELECT COUNT(*) AS total
             FROM orders o
             JOIN stores s
                ON s.id = o.store_id
                AND s.tenant_id = o.tenant_id
             JOIN customers c
                ON c.id = o.customer_id
                AND c.store_id = o.store_id
                AND c.tenant_id = o.tenant_id
             ${where}`,
                params
            );

            total = Number(count[0].total);

            res.set('X-Count-Cache', 'BYPASS');

        } else {
            const result = await getOrLoad(
                'orders-counts',
                loadOrderCounts,
                300,
                1800
            );

            total = result.value.reduce(
                (sum, row) => {
                    if (
                        !validStatuses.includes(status) ||
                        row.status === status
                    ) {
                        return sum + Number(row.total);
                    }
                    return sum;
                },
                0
            );

            res.set('X-Count-Cache', result.cacheStatus);
            res.set(
                'X-Data-As-Of',
                new Date(result.generatedAt).toISOString()
            );
        }

        res.set('Cache-Control', 'no-store');

        const [orders] = await db.query(
            `SELECT
                o.id,
                o.tenant_id,
                o.store_id,
                o.order_number,
                o.status,
                o.currency,
                o.total,
                o.item_count,
                o.shipping_city,
                o.shipping_country,
                o.created_at,
                s.name AS store_name,
                CONCAT(
                    c.first_name,
                    ' ',
                    c.last_name
                ) AS customer_name,
                c.email AS customer_email
             FROM orders o
             ${search ? 'JOIN' : 'STRAIGHT_JOIN'} stores s
                ON s.id = o.store_id
                AND s.tenant_id = o.tenant_id
             ${search ? 'JOIN' : 'STRAIGHT_JOIN'} customers c
                ON c.id = o.customer_id
                AND c.store_id = o.store_id
                AND c.tenant_id = o.tenant_id
             ${where}
             ORDER BY o.id DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        return res.json({
            success: true,
            orders,
            pagination: {
                page,
                limit,
                total,
                total_pages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        return handleError(
            res,
            error,
            'Failed to retrieve orders'
        );
    }
};

const getPayments = async (req, res) => {
    try {
        const { page, limit, offset } =
            getPagination(req.query);

        const search = getSearch(req.query);
        const status = req.query.status;

        const validStatuses = [
            'authorized',
            'captured',
            'failed',
            'refunded'
        ];

        const conditions = [];
        const params = [];

        if (search.startsWith('=')) {
            conditions.push('p.provider_ref = ?');
            params.push(search.slice(1).trim());

        } else if (search) {
            conditions.push(
                `(o.order_number LIKE ?
                  OR p.provider_ref LIKE ?)`
            );

            const value = `%${search}%`;

            params.push(value, value);
        }

        if (validStatuses.includes(status)) {
            conditions.push('p.status = ?');
            params.push(status);
        }

        const where = conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

        let total;

        if (search) {
            const [count] = await db.query(
                `SELECT COUNT(*) AS total
             FROM payments p
             JOIN orders o
                ON o.id = p.order_id
                AND o.tenant_id = p.tenant_id
             ${where}`,
                params
            );

            total = Number(count[0].total);

            res.set('X-Count-Cache', 'BYPASS');

        } else {
            const result = await getOrLoad(
                'payments-counts',
                loadPaymentCounts,
                300,
                1800
            );

            total = result.value.reduce(
                (sum, row) => {
                    if (
                        !validStatuses.includes(status) ||
                        row.status === status
                    ) {
                        return sum + Number(row.total);
                    }
                    return sum;
                },
                0
            );

            res.set('X-Count-Cache', result.cacheStatus);
            res.set(
                'X-Data-As-Of',
                new Date(result.generatedAt).toISOString()
            );
        }

        res.set('Cache-Control', 'no-store');

        const [payments] = await db.query(
            `SELECT
                p.id,
                p.tenant_id,
                p.order_id,
                p.provider,
                p.status,
                p.amount,
                p.currency,
                p.provider_ref,
                p.created_at,
                o.order_number,
                o.status AS order_status
             FROM payments p
             ${search ? 'JOIN' : 'STRAIGHT_JOIN'} orders o
                ON o.id = p.order_id
                AND o.tenant_id = p.tenant_id
             ${where}
             ORDER BY p.id DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        return res.json({
            success: true,
            payments,
            pagination: {
                page,
                limit,
                total,
                total_pages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        return handleError(
            res,
            error,
            'Failed to retrieve payments'
        );
    }
};

const warmAdminCache = async () => {
    const results = [];

    const tasks = [
        ['dashboard', loadDashboardStats, 60, 600],
        ['orders-counts', loadOrderCounts, 300, 1800],
        ['payments-counts', loadPaymentCounts, 300, 1800]
    ];

    for (const [name, loader, fresh, retention] of tasks) {
        const result = await getOrLoad(
            name,
            loader,
            fresh,
            retention,
            true
        );

        results.push(`${name}=${result.cacheStatus}`);
    }

    return results;
};

module.exports = {
    warmAdminCache,
    getStats,
    getCustomers,
    getStores,
    getProducts,
    getOrders,
    getPayments
};