require('dotenv').config();

const db = require('../config/db');

const {
    elasticsearch,
    PRODUCTS_INDEX
} = require('../config/elasticsearch');

const BATCH_SIZE = 500;

const createIndex = async () => {
    const exists = await elasticsearch.indices.exists({
        index: PRODUCTS_INDEX
    });

    if (exists) {
        console.log('Product index already exists');
        return;
    }

    await elasticsearch.indices.create({
        index: PRODUCTS_INDEX,
        settings: {
            number_of_shards: 1,
            number_of_replicas: 0
        },
        mappings: {
            dynamic: 'strict',
            properties: {
                id: { type: 'keyword' },
                tenant_id: { type: 'integer' },
                store_id: { type: 'integer' },
                sku: { type: 'keyword' },
                title: {
                    type: 'text',
                    fields: {
                        keyword: { type: 'keyword' }
                    }
                },
                category: {
                    type: 'text',
                    fields: {
                        keyword: { type: 'keyword' }
                    }
                },
                price: {
                    type: 'scaled_float',
                    scaling_factor: 100
                },
                currency: { type: 'keyword' },
                stock_qty: { type: 'integer' },
                is_active: { type: 'boolean' },
                image_url: {
                    type: 'keyword',
                    index: false
                },
                store_name: {
                    type: 'text',
                    fields: {
                        keyword: { type: 'keyword' }
                    }
                },
                store_slug: { type: 'keyword' },
                created_at: { type: 'date' }
            }
        }
    });

    console.log('Product index created successfully');
};

const indexProducts = async () => {
    try {
        await elasticsearch.ping();

        await createIndex();

        let lastId = '0';
        let indexedCount = 0;

        while (true) {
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
                 WHERE p.id > ?
                 ORDER BY p.id ASC
                 LIMIT ?`,
                [lastId, BATCH_SIZE]
            );

            if (products.length === 0) {
                break;
            }

            const operations = products.flatMap(product => [
                {
                    index: {
                        _index: PRODUCTS_INDEX,
                        _id: String(product.id)
                    }
                },
                {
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
            ]);

            const result = await elasticsearch.bulk({
                operations,
                refresh: false
            });

            if (result.errors) {
                const failures = result.items.filter(
                    item => item.index?.error
                );

                console.error(
                    JSON.stringify(failures.slice(0, 5), null, 2)
                );

                throw new Error('Bulk indexing failed');
            }

            indexedCount += products.length;

            lastId = String(
                products[products.length - 1].id
            );

            console.log(
                `Indexed ${indexedCount} products`
            );
        }

        await elasticsearch.indices.refresh({
            index: PRODUCTS_INDEX
        });

        const result = await elasticsearch.count({
            index: PRODUCTS_INDEX
        });

        console.log('------------------------------');
        console.log('Indexing completed successfully');
        console.log(`Processed products: ${indexedCount}`);
        console.log(`Elasticsearch documents: ${result.count}`);
        console.log('------------------------------');

    } catch (error) {
        console.error(
            'Indexing failed:',
            error.message
        );

        process.exitCode = 1;

    } finally {
        await Promise.all([
            db.end(),
            elasticsearch.close()
        ]);
    }
};

indexProducts();