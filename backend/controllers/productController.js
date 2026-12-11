
const db = require('../config/db');

const getProducts = async (req, res) => {
    try {
        const { store_id, search } = req.query;

        let sql = `
            SELECT
                p.id,
                p.tenant_id,
                p.store_id,
                p.sku,
                p.title,
                p.category,
                p.image_url,
                p.price,
                p.stock_qty,
                p.is_active,
                s.name AS store_name,
                s.slug AS store_slug
            FROM products p
            JOIN stores s
                ON s.id = p.store_id
                AND s.tenant_id = p.tenant_id
            WHERE p.is_active = 1
        `;

        const params = [];

        if (store_id) {
            sql += ' AND p.store_id = ?';
            params.push(store_id);
        }

        if (search) {
            sql += ' AND (p.title LIKE ? OR p.category LIKE ?)';
            params.push(`%${search}%`, `%${search}%`);
        }

        sql += ' ORDER BY p.id DESC LIMIT 100';

        const [products] = await db.query(sql, params);

        res.json({
            success: true,
            count: products.length,
            products
        });

    } catch (error) {
        console.error('Get products error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve products'
        });
    }
};

const getProductById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID'
            });
        }

        const sql = `
            SELECT
                p.id,
                p.tenant_id,
                p.store_id,
                p.sku,
                p.title,
                p.category,
                p.image_url,
                p.price,
                p.stock_qty,
                p.is_active,
                s.name AS store_name,
                s.slug AS store_slug
            FROM products p
            JOIN stores s
                ON s.id = p.store_id
                AND s.tenant_id = p.tenant_id
            WHERE p.id = ?
                AND p.is_active = 1
            LIMIT 1
        `;

        const [products] = await db.query(sql, [id]);

        if (products.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        res.json({
            success: true,
            product: products[0]
        });

    } catch (error) {
        console.error('Get product error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve product'
        });
    }
};

module.exports = {
    getProducts,
    getProductById
};
