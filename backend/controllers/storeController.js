const db = require('../config/db');

const getStores = async (req, res) => {
    try {
        const { search } = req.query;

        let sql = `
            SELECT
                id,
                tenant_id,
                name,
                slug,
                currency,
                created_at
            FROM stores
        `;

        const params = [];

        if (search) {
            sql += ' WHERE name LIKE ? OR slug LIKE ?';
            params.push(`%${search}%`, `%${search}%`);
        }

        sql += ' ORDER BY id DESC LIMIT 100';

        const [stores] = await db.query(sql, params);

        res.json({
            success: true,
            count: stores.length,
            stores
        });
    } catch (error) {
        console.error('Get stores error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve stores'
        });
    }
};

const getStoreById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!Number.isInteger(Number(id)) || Number(id) <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Invalid store ID'
            });
        }

        const [stores] = await db.query(
            `SELECT id, tenant_id, name, slug, currency, created_at
             FROM stores
             WHERE id = ?
             LIMIT 1`,
            [id]
        );

        if (stores.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Store not found'
            });
        }

        res.json({
            success: true,
            store: stores[0]
        });
    } catch (error) {
        console.error('Get store error:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve store'
        });
    }
};

module.exports = {
    getStores,
    getStoreById
};