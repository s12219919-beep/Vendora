const db = require('../config/db');

const {
    syncProductsSafely
} = require('../services/productSearchService');

const getSellerStore = async (req, res) => {
    try {
        const { tenant_id, store_id } = req.seller;

        const [stores] = await db.query(
            `SELECT
                id,
                tenant_id,
                name,
                slug,
                currency,
                created_at
             FROM stores
             WHERE id = ?
             AND tenant_id = ?
             LIMIT 1`,
            [store_id, tenant_id]
        );

        if (stores.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Store not found'
            });
        }

        return res.json({
            success: true,
            store: stores[0]
        });

    } catch (error) {
        console.error('Get seller store error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve store information'
        });
    }
};

const updateSellerStore = async (req, res) => {
    try {
        const { tenant_id, store_id } = req.seller;
        const { name } = req.body || {};

        if (
            typeof name !== 'string' ||
            !name.trim() ||
            name.trim().length > 120
        ) {
            return res.status(400).json({
                success: false,
                message: 'Store name must contain 1 to 120 characters'
            });
        }

        const storeName = name.trim();

        const [existingStores] = await db.query(
            `SELECT id
             FROM stores
             WHERE id = ?
             AND tenant_id = ?
             LIMIT 1`,
            [store_id, tenant_id]
        );

        if (existingStores.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Store not found'
            });
        }

        await db.query(
            `UPDATE stores
             SET name = ?
             WHERE id = ?
             AND tenant_id = ?`,
            [
                storeName,
                store_id,
                tenant_id
            ]
        );

        const [stores] = await db.query(
            `SELECT
                id,
                tenant_id,
                name,
                slug,
                currency,
                created_at
             FROM stores
             WHERE id = ?
             AND tenant_id = ?
             LIMIT 1`,
            [store_id, tenant_id]
        );

        if (stores.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Store not found'
            });
        }

        try {
            const [products] = await db.query(
                `SELECT id
                 FROM products
                 WHERE store_id = ?
                 AND tenant_id = ?`,
                [store_id, tenant_id]
            );

            await syncProductsSafely(
                products.map(product => product.id)
            );

        } catch (syncError) {
            console.error(
                'Store search synchronization error:',
                syncError.message
            );
        }

        return res.json({
            success: true,
            message: 'Store updated successfully',
            store: stores[0]
        });

    } catch (error) {
        console.error('Update seller store error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to update store information'
        });
    }
};

module.exports = {
    getSellerStore,
    updateSellerStore
};