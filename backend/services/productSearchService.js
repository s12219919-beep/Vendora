const db = require('../config/db');

const {
    elasticsearch,
    PRODUCTS_INDEX
} = require('../config/elasticsearch');

const syncProduct = async productId => {
    const id = String(productId);

    const [products] = await db.query(
        `SELECT
            p.id,
            p.tenant_id,
            p.store_id,
            p.sku,
            p.title,
            p.category,
            p.price,
            p.stock_qty,
            p.is_active,
            p.image_url,
            p.created_at,
            s.name AS store_name,
            s.slug AS store_slug,
            s.currency
         FROM products p
         JOIN stores s
            ON s.id = p.store_id
            AND s.tenant_id = p.tenant_id
         WHERE p.id = ?
         LIMIT 1`,
        [id]
    );

    if (products.length === 0) {
        await elasticsearch.delete(
            {
                index: PRODUCTS_INDEX,
                id,
                refresh: 'wait_for'
            },
            {
                ignore: [404]
            }
        );

        return;
    }

    const product = products[0];

    await elasticsearch.index({
        index: PRODUCTS_INDEX,
        id,
        refresh: 'wait_for',
        document: {
            id: String(product.id),
            tenant_id: Number(product.tenant_id),
            store_id: Number(product.store_id),
            sku: product.sku,
            title: product.title,
            category: product.category,
            price: Number(product.price),
            currency: product.currency,
            stock_qty: Number(product.stock_qty),
            is_active: Number(product.is_active) === 1,
            image_url: product.image_url,
            store_name: product.store_name,
            store_slug: product.store_slug,
            created_at: product.created_at
        }
    });
};

const syncProductSafely = async productId => {
    try {
        await syncProduct(productId);

        console.log(
            `Product ${productId} synchronized with Elasticsearch`
        );

        return true;

    } catch (error) {
        console.error(
            `Product ${productId} synchronization failed:`,
            error.message
        );

        return false;
    }
};

const syncProductsSafely = async productIds => {
    const ids = [
        ...new Set(productIds.map(String))
    ];

    const results = await Promise.all(
        ids.map(id => syncProductSafely(id))
    );

    return results.every(Boolean);
};

module.exports = {
    syncProduct,
    syncProductSafely,
    syncProductsSafely
};