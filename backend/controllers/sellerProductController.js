const db = require('../config/db');

const {
    syncProductSafely
} = require('../services/productSearchService');

const isValidId = value =>
    typeof value === 'string' &&
    /^[1-9]\d{0,19}$/.test(value);

const isValidText = (value, maxLength) =>
    typeof value === 'string' &&
    value.trim().length > 0 &&
    value.trim().length <= maxLength;

const isValidPrice = value => {
    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        return false;
    }

    return (
        /^\d{1,8}(\.\d{1,2})?$/.test(String(value)) &&
        Number.isFinite(Number(value)) &&
        Number(value) >= 0 &&
        Number(value) <= 99999999.99
    );
};

const isValidStock = value => {
    if (
        typeof value !== 'number' &&
        typeof value !== 'string'
    ) {
        return false;
    }

    return (
        /^\d+$/.test(String(value)) &&
        Number.isInteger(Number(value)) &&
        Number(value) >= 0 &&
        Number(value) <= 2147483647
    );
};

const isValidImage = value => {
    if (value === null || value === '') {
        return true;
    }

    if (
        typeof value !== 'string' ||
        value.trim().length > 2048
    ) {
        return false;
    }

    try {
        const url = new URL(value.trim());

        return (
            ['http:', 'https:'].includes(url.protocol) &&
            !url.username &&
            !url.password
        );
    } catch {
        return false;
    }
};

const handleError = (res, error, message) => {
    if (error.code === 'ER_DUP_ENTRY') {
        return res.status(409).json({
            success: false,
            message: 'A product with this SKU already exists in your store'
        });
    }

    console.error(message, error.message);

    return res.status(500).json({
        success: false,
        message
    });
};

const getSellerProducts = async (req, res) => {
    try {
        const { store_id, tenant_id } = req.seller;

        const [products] = await db.execute(
            `SELECT
                p.id,
                p.sku,
                p.title,
                p.category,
                p.price,
                p.stock_qty,
                p.is_active,
                p.image_url,
                p.created_at,
                s.currency
             FROM products p
             JOIN stores s
                ON s.id = p.store_id
                AND s.tenant_id = p.tenant_id
             WHERE p.store_id = ?
             AND p.tenant_id = ?
             ORDER BY p.id DESC`,
            [store_id, tenant_id]
        );

        return res.json({
            success: true,
            count: products.length,
            products
        });

    } catch (error) {
        return handleError(
            res,
            error,
            'Failed to retrieve seller products'
        );
    }
};

const createSellerProduct = async (req, res) => {
    try {
        const {
            title,
            sku,
            category,
            price,
            stock_qty,
            image_url
        } = req.body || {};

        const { store_id, tenant_id } = req.seller;

        if (
            !isValidText(title, 200) ||
            !isValidText(sku, 40) ||
            !isValidText(category, 60)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Valid title, SKU and category are required'
            });
        }

        if (!isValidPrice(price)) {
            return res.status(400).json({
                success: false,
                message: 'Price must be a valid non-negative amount with up to two decimal places'
            });
        }

        if (!isValidStock(stock_qty)) {
            return res.status(400).json({
                success: false,
                message: 'Stock quantity must be a valid non-negative integer'
            });
        }

        if (
            image_url !== undefined &&
            !isValidImage(image_url)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Image URL must be a valid HTTP or HTTPS URL'
            });
        }

        const [result] = await db.execute(
            `INSERT INTO products (
                tenant_id,
                store_id,
                sku,
                title,
                category,
                price,
                stock_qty,
                is_active,
                image_url,
                created_at
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, NOW())`,
            [
                tenant_id,
                store_id,
                sku.trim(),
                title.trim(),
                category.trim(),
                Number(price),
                Number(stock_qty),
                image_url ? image_url.trim() : null
            ]
        );

        await syncProductSafely(result.insertId);

return res.status(201).json({
    success: true,
    message: 'Product created successfully',
    product_id: result.insertId
});

    } catch (error) {
        return handleError(
            res,
            error,
            'Failed to create product'
        );
    }
};

const updateSellerProduct = async (req, res) => {
    try {
        const { id } = req.params;
        const { store_id, tenant_id } = req.seller;

        const {
            title,
            sku,
            category,
            price,
            stock_qty,
            is_active,
            image_url
        } = req.body || {};

        if (!isValidId(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID'
            });
        }

        const fields = [];
        const values = [];

        if (title !== undefined) {
            if (!isValidText(title, 200)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid product title'
                });
            }

            fields.push('title = ?');
            values.push(title.trim());
        }

        if (sku !== undefined) {
            if (!isValidText(sku, 40)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid product SKU'
                });
            }

            fields.push('sku = ?');
            values.push(sku.trim());
        }

        if (category !== undefined) {
            if (!isValidText(category, 60)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid product category'
                });
            }

            fields.push('category = ?');
            values.push(category.trim());
        }

        if (price !== undefined) {
            if (!isValidPrice(price)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid product price'
                });
            }

            fields.push('price = ?');
            values.push(Number(price));
        }

        if (stock_qty !== undefined) {
            if (!isValidStock(stock_qty)) {
                return res.status(400).json({
                    success: false,
                    message: 'Invalid stock quantity'
                });
            }

            fields.push('stock_qty = ?');
            values.push(Number(stock_qty));
        }

        if (is_active !== undefined) {
            if (![0, 1, '0', '1'].includes(is_active)) {
                return res.status(400).json({
                    success: false,
                    message: 'is_active must be 0 or 1'
                });
            }

            fields.push('is_active = ?');
            values.push(Number(is_active));
        }

        if (image_url !== undefined) {
            if (!isValidImage(image_url)) {
                return res.status(400).json({
                    success: false,
                    message: 'Image URL must be a valid HTTP or HTTPS URL'
                });
            }

            fields.push('image_url = ?');
            values.push(
                image_url ? image_url.trim() : null
            );
        }

        if (fields.length === 0) {
            return res.status(400).json({
                success: false,
                message: 'No product fields provided'
            });
        }

        const [result] = await db.execute(
            `UPDATE products
             SET ${fields.join(', ')}
             WHERE id = ?
             AND store_id = ?
             AND tenant_id = ?`,
            [
                ...values,
                id,
                store_id,
                tenant_id
            ]
        );

        if (result.affectedRows === 0) {
            const [products] = await db.execute(
                `SELECT id
                 FROM products
                 WHERE id = ?
                 AND store_id = ?
                 AND tenant_id = ?
                 LIMIT 1`,
                [id, store_id, tenant_id]
            );

            if (products.length === 0) {
                return res.status(404).json({
                    success: false,
                    message: 'Product not found'
                });
            }
        }

        await syncProductSafely(id);

return res.json({
    success: true,
    message: 'Product updated successfully'
});
    } catch (error) {
        return handleError(
            res,
            error,
            'Failed to update product'
        );
    }
};

const deleteSellerProduct = async (req, res) => {
    try {
        const { id } = req.params;
        const { store_id, tenant_id } = req.seller;

        if (!isValidId(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID'
            });
        }

        const [result] = await db.execute(
            `UPDATE products
             SET is_active = 0
             WHERE id = ?
             AND store_id = ?
             AND tenant_id = ?
             AND is_active = 1`,
            [id, store_id, tenant_id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Active product not found'
            });
        }

        await syncProductSafely(id);

return res.json({
    success: true,
    message: 'Product deactivated successfully'
});

    } catch (error) {
        return handleError(
            res,
            error,
            'Failed to deactivate product'
        );
    }
};

module.exports = {
    getSellerProducts,
    createSellerProduct,
    updateSellerProduct,
    deleteSellerProduct
};