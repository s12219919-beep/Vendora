const mysql = require('mysql2/promise');

const fs = require('fs');
const path = require('path');
const os = require('os');

const certDir = process.env.SHARD_TLS_CA_DIR ||
    path.join(
        os.homedir(),
        '.config',
        'vendora-sharding',
        'certs'
    );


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

function getPool(shardId, replica = false) {
    if (!isEnabled()) {
        throw new Error('Sharding is not configured');
    }

    if (![0, 1].includes(shardId)) {
        throw new Error('Invalid shard ID');
    }

    const poolKey = replica ? 'replica0' : shardId;

    if (!pools.has(poolKey)) {
        pools.set(poolKey, mysql.createPool({
            host: '127.0.0.1',
            port: replica ? 3309 : 3307 + shardId,
            user: 'vendora_catalog',
            password: process.env.SHARD_DB_PASSWORD,
            database: 'vendora_shard',
            ssl: {
                ca: fs.readFileSync(path.join(
                    certDir,
                    replica
                        ? 'replica0-ca.pem'
                        : `shard${shardId}-ca.pem`
                )),
                rejectUnauthorized: true,
                verifyIdentity: false
            },
            supportBigNumbers: true,
            bigNumberStrings: true,
            connectionLimit: 5,
            waitForConnections: true,
            queueLimit: 50,
            connectTimeout: 3000
        }));
    }

    return pools.get(poolKey);
}


const failoverErrors = new Set([
    'ECONNREFUSED',
    'ECONNRESET',
    'ETIMEDOUT',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'PROTOCOL_CONNECTION_LOST',
    'PROTOCOL_ENQUEUE_AFTER_FATAL_ERROR',
    'ER_SERVER_SHUTDOWN'
]);

async function withShardRead(shardId, operation) {
    try {
        return {
            data: await operation(getPool(shardId)),
            source_role: 'source',
            potentially_stale: false
        };
    } catch (error) {
        const fallbackEnabled =
            process.env.SHARD0_REPLICA_FALLBACK === 'true';

        if (
            shardId !== 0 ||
            !fallbackEnabled ||
            !failoverErrors.has(error.code)
        ) {
            throw error;
        }

        console.warn(
            '[Shard Router] Shard 0 unavailable; using replica'
        );

        return {
            data: await operation(getPool(0, true)),
            source_role: 'replica',
            potentially_stale: true
        };
    }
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

    const result = await withShardRead(shardId, async pool => {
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
            server_id: server.server_id,
            products
        };
    });

    return {
        shard_id: shardId,
        server_id: result.data.server_id,
        source_role: result.source_role,
        potentially_stale: result.potentially_stale,
        tenant_id: tenantId,
        store_id: storeId,
        count: result.data.products.length,
        products: result.data.products
    };
}

async function getSellerProduct(tenantId, storeId, productId) {
    tenantId = validateScopeId(tenantId);
    storeId = validateScopeId(storeId);

    if (!isValidProductId(productId)) {
        throw new Error('Invalid product ID');
    }

    const shardId = getShardId(tenantId);

    const result = await withShardRead(shardId, async pool => {
        const [[server]] = await pool.query(
            'SELECT @@server_id AS server_id'
        );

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
            server_id: server.server_id,
            product: products[0] || null
        };
    });

    return {
        shard_id: shardId,
        server_id: result.data.server_id,
        source_role: result.source_role,
        potentially_stale: result.potentially_stale,
        product: result.data.product
    };
}

async function getShardSummary(shardId) {
    const response = await withShardRead(
        shardId,
        async pool => {
            const [[result]] = await pool.query(`
                SELECT
                    @@server_id AS server_id,
                    (SELECT COUNT(*) FROM tenants) AS tenants,
                    (SELECT COUNT(*) FROM stores) AS stores,
                    (SELECT COUNT(*) FROM products) AS products
            `);

            return result;
        }
    );

    const result = response.data;

    return {
        shard_id: shardId,
        server_id: Number(result.server_id),
        source_role: response.source_role,
        potentially_stale: response.potentially_stale,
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
