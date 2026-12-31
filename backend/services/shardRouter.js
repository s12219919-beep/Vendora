const mysql = require('mysql2/promise');

const pools = new Map();

const isEnabled = () =>
    process.env.SHARDING_ENABLED === 'true' &&
    Boolean(process.env.SHARD_DB_PASSWORD);

function validateScopeId(value) {
    const id = String(value);

    if (
        !/^[1-9]\d{0,9}$/.test(id) ||
        Number(id) > 4294967295
    ) {
        throw new Error('Invalid tenant or store ID');
    }

    return Number(id);
}

function isValidProductId(value) {
    const id = String(value);

    return /^[1-9]\d{0,19}$/.test(id) &&
        BigInt(id) <= 18446744073709551615n;
}

function getShardId(tenantId) {
    return validateScopeId(tenantId) % 2;
}

function getPool(shardId) {
    if (!isEnabled()) {
        throw new Error('Sharding is not configured');
    }

    if (![0, 1].includes(shardId)) {
        throw new Error('Invalid shard ID');
    }

    if (!pools.has(shardId)) {
        pools.set(shardId, mysql.createPool({
            host: '127.0.0.1',
            port: 3307 + shardId,
            user: 'vendora_catalog',
            password: process.env.SHARD_DB_PASSWORD,
            database: 'vendora_shard',
            supportBigNumbers: true,
            bigNumberStrings: true,
            connectionLimit: 5,
            waitForConnections: true,
            queueLimit: 50,
            connectTimeout: 3000
        }));
    }

    return pools.get(shardId);
}

const productFields = `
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
    s.name AS store_name,
    s.currency
`;

async function getSellerCatalog(tenantId, storeId) {
    tenantId = validateScopeId(tenantId);
    storeId = validateScopeId(storeId);

    const shardId = getShardId(tenantId);
    const pool = getPool(shardId);

    const [[server]] = await pool.query(
        'SELECT @@server_id AS server_id'
    );

    const [products] = await pool.execute(`
        SELECT ${productFields}
        FROM products p
        JOIN stores s
            ON s.id = p.store_id
            AND s.tenant_id = p.tenant_id
        WHERE p.tenant_id = ?
          AND p.store_id = ?
        ORDER BY p.id DESC
        LIMIT 100
    `, [tenantId, storeId]);

    return {
        shard_id: shardId,
        server_id: server.server_id,
        tenant_id: tenantId,
        store_id: storeId,
        count: products.length,
        products
    };
}

async function getSellerProduct(tenantId, storeId, productId) {
    tenantId = validateScopeId(tenantId);
    storeId = validateScopeId(storeId);

    if (!isValidProductId(productId)) {
        throw new Error('Invalid product ID');
    }

    const shardId = getShardId(tenantId);
    const pool = getPool(shardId);

    const [products] = await pool.execute(`
        SELECT ${productFields}
        FROM products p
        JOIN stores s
            ON s.id = p.store_id
            AND s.tenant_id = p.tenant_id
        WHERE p.id = ?
          AND p.tenant_id = ?
          AND p.store_id = ?
        LIMIT 1
    `, [String(productId), tenantId, storeId]);

    return {
        shard_id: shardId,
        product: products[0] || null
    };
}

async function getShardSummary(shardId) {
    const pool = getPool(shardId);

    const [[result]] = await pool.query(`
        SELECT
            @@server_id AS server_id,
            (SELECT COUNT(*) FROM tenants) AS tenants,
            (SELECT COUNT(*) FROM stores) AS stores,
            (SELECT COUNT(*) FROM products) AS products
    `);

    return {
        shard_id: shardId,
        server_id: Number(result.server_id),
        tenants: Number(result.tenants),
        stores: Number(result.stores),
        products: Number(result.products)
    };
}

async function getGlobalCatalogSummary() {
    const shards = await Promise.all([
        getShardSummary(0),
        getShardSummary(1)
    ]);

    return {
        strategy: 'tenant_id_modulo_2',
        shards,
        totals: {
            tenants: shards.reduce((sum, s) =>
                sum + s.tenants, 0),
            stores: shards.reduce((sum, s) =>
                sum + s.stores, 0),
            products: shards.reduce((sum, s) =>
                sum + s.products, 0)
        }
    };
}

module.exports = {
    isEnabled,
    isValidProductId,
    getShardId,
    getSellerCatalog,
    getSellerProduct,
    getGlobalCatalogSummary
};
