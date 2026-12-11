
const db = require('../config/db');

const getSellerProducts = async (req, res) => {
    try {
        const { store_id, tenant_id } = req.seller;

        const [products] = await db.execute(
            `SELECT id, sku, title, category, price, stock_qty, is_active, created_at
             FROM products
             WHERE store_id = ? AND tenant_id = ?
             ORDER BY id DESC`,
             
            [store_id, tenant_id]
        );

        res.json({ success: true, count: products.length, products });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to retrieve seller products',
            error: error.message
        });
    }
};

const createSellerProduct = async (req, res) => {
    try {
        const { title, sku, category, price, stock_qty } = req.body;
        const { store_id, tenant_id } = req.seller;

        if (!title || !sku || price === undefined || stock_qty === undefined) {
            return res.status(400).json({
                success: false,
                message: 'Title, SKU, price and stock quantity are required'
            });
        }

        if (
            !Number.isFinite(Number(price)) ||
            !Number.isInteger(Number(stock_qty)) ||
            Number(price) < 0 ||
            Number(stock_qty) < 0
        ) {
            return res.status(400).json({
                success: false,
                message: 'Price and stock quantity must be valid non-negative numbers'
            });
        }

        const [result] = await db.execute(
            `INSERT INTO products
             (tenant_id, store_id, sku, title, category, price, stock_qty, is_active, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, NOW())`,
            [
                tenant_id,
                store_id,
                sku.trim(),
                title.trim(),
                category || null,
                Number(price),
                Number(stock_qty)
            ]
        );

        res.status(201).json({
            success: true,
            message: 'Product created successfully',
            product_id: result.insertId
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to create product',
            error: error.message
        });
    }
};

const updateSellerProduct = async (req, res) => {
    try {
        const { id } = req.params;
        const { title, sku, category, price, stock_qty, is_active } = req.body;
        const { store_id, tenant_id } = req.seller;

        const [products] = await db.execute(
            `SELECT id FROM products
             WHERE id = ? AND store_id = ? AND tenant_id = ?`,
            [id, store_id, tenant_id]
        );

        if (products.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        if (
            price !== undefined &&
            (!Number.isFinite(Number(price)) || Number(price) < 0)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Price must be a valid non-negative number'
            });
        }

        if (
            stock_qty !== undefined &&
            (!Number.isInteger(Number(stock_qty)) || Number(stock_qty) < 0)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Stock quantity must be a non-negative integer'
            });
        }

        if (is_active !== undefined && ![0, 1].includes(Number(is_active))) {
            return res.status(400).json({
                success: false,
                message: 'is_active must be 0 or 1'
            });
        }

        await db.execute(
            `UPDATE products
             SET
                title = COALESCE(?, title),
                sku = COALESCE(?, sku),
                category = COALESCE(?, category),
                price = COALESCE(?, price),
                stock_qty = COALESCE(?, stock_qty),
                is_active = COALESCE(?, is_active)
             WHERE id = ? AND store_id = ? AND tenant_id = ?`,
            [
                title === undefined ? null : title.trim(),
                sku === undefined ? null : sku.trim(),
                category === undefined ? null : category,
                price === undefined ? null : Number(price),
                stock_qty === undefined ? null : Number(stock_qty),
                is_active === undefined ? null : Number(is_active),
                id,
                store_id,
                tenant_id
            ]
        );

        res.json({
            success: true,
            message: 'Product updated successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to update product',
            error: error.message
        });
    }
};

const deleteSellerProduct = async (req, res) => {
    try {
        const { id } = req.params;
        const { store_id, tenant_id } = req.seller;

        const [result] = await db.execute(
            `UPDATE products
             SET is_active = 0
             WHERE id = ? AND store_id = ? AND tenant_id = ? AND is_active = 1`,
            [id, store_id, tenant_id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Active product not found'
            });
        }

        res.json({
            success: true,
            message: 'Product deactivated successfully'
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to deactivate product',
            error: error.message
        });
    }
};

module.exports = {
    getSellerProducts,
    createSellerProduct,
    updateSellerProduct,
    deleteSellerProduct
};
