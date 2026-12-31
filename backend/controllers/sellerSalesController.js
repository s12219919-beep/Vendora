const db = require('../config/db');

const getSellerSales = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        const { tenant_id, store_id } = req.seller;
        const params = [tenant_id, store_id];

        connection = await db.getConnection();

        await connection.query(
            'SET TRANSACTION ISOLATION LEVEL REPEATABLE READ'
        );

        await connection.query('START TRANSACTION READ ONLY');
        transactionStarted = true;

        const [summary] = await connection.query(
            `SELECT
                currency,
                COUNT(*) AS total_orders,
                SUM(
                    status IN ('paid','fulfilled','shipped','delivered')
                ) AS completed_sales,
                COALESCE(SUM(
                    CASE
                        WHEN status IN ('paid','fulfilled','shipped','delivered')
                        THEN total ELSE 0
                    END
                ), 0) AS total_sales,
                COALESCE(AVG(
                    CASE
                        WHEN status IN ('paid','fulfilled','shipped','delivered')
                        THEN total
                    END
                ), 0) AS average_order_value
             FROM orders
             WHERE tenant_id = ?
             AND store_id = ?
             GROUP BY currency`,
            params
        );

        const [revenue] = await connection.query(
            `SELECT
                p.currency,
                SUM(p.amount) AS captured_revenue,
                COUNT(*) AS captured_payments
             FROM orders o
             JOIN payments p
                ON p.order_id = o.id
                AND p.tenant_id = o.tenant_id
             WHERE o.tenant_id = ?
             AND o.store_id = ?
             AND p.status = 'captured'
             GROUP BY p.currency`,
            params
        );

        const [statuses] = await connection.query(
            `SELECT status, COUNT(*) AS total
             FROM orders
             WHERE tenant_id = ?
             AND store_id = ?
             GROUP BY status`,
            params
        );

        const [monthlySales] = await connection.query(
            `SELECT
                DATE_FORMAT(created_at, '%Y-%m') AS month,
                currency,
                COUNT(*) AS orders,
                SUM(total) AS sales
             FROM orders
             WHERE tenant_id = ?
             AND store_id = ?
             AND status IN ('paid','fulfilled','shipped','delivered')
             GROUP BY month, currency
             ORDER BY month, currency`,
            params
        );

        const [topProducts] = await connection.query(
            `SELECT
                p.id,
                p.title,
                SUM(oi.quantity) AS units_sold
             FROM orders o
             JOIN order_items oi
                ON oi.order_id = o.id
                AND oi.tenant_id = o.tenant_id
             JOIN products p
                ON p.id = oi.product_id
                AND p.tenant_id = o.tenant_id
                AND p.store_id = o.store_id
             WHERE o.tenant_id = ?
             AND o.store_id = ?
             AND o.status IN ('paid','fulfilled','shipped','delivered')
             GROUP BY p.id, p.title
             ORDER BY units_sold DESC, p.id ASC
             LIMIT 10`,
            params
        );

        await connection.commit();
        transactionStarted = false;

        return res.json({
            success: true,
            store_id,
            summary,
            revenue,
            order_statuses: statuses,
            monthly_sales: monthlySales,
            top_products: topProducts
        });

    } catch (error) {
        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch {
                connection.destroy();
                connection = null;
            }
        }

        console.error('Seller sales error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve sales analytics'
        });
    } finally {
        if (connection) connection.release();
    }
};

module.exports = { getSellerSales };
