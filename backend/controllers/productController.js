const db = require('../config/db');

const {
    elasticsearch,
    PRODUCTS_INDEX
} = require('../config/elasticsearch');

const productFields = `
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
    s.slug AS store_slug,
    s.currency
`;

const isValidId = value =>
    typeof value === 'string' &&
    /^[1-9]\d{0,19}$/.test(value);

const searchElasticsearch = async (search, storeId) => {
    const filters = [
        {
            term: {
                is_active: true
            }
        }
    ];

    if (storeId) {
        filters.push({
            term: {
                store_id: Number(storeId)
            }
        });
    }

    const result = await elasticsearch.search({
        index: PRODUCTS_INDEX,
        size: 100,
        track_total_hits: true,
        _source: false,
        query: {
            bool: {
                filter: filters,
                should: [
                    {
                        multi_match: {
                            query: search,
                            fields: [
                                'title^4',
                                'category^2',
                                'store_name'
                            ],
                            fuzziness: 'AUTO',
                            operator: 'and'
                        }
                    },
                    {
                        term: {
                            sku: {
                                value: search,
                                case_insensitive: true,
                                boost: 6
                            }
                        }
                    },
                    {
                        multi_match: {
                            query: search,
                            fields: [
                                'title^3',
                                'category',
                                'store_name'
                            ],
                            type: 'phrase_prefix'
                        }
                    }
                ],
                minimum_should_match: 1
            }
        }
    }, {
        requestTimeout: 800,
        maxRetries: 0
    });

    const ids = result.hits.hits.map(hit =>
        String(hit._id)
    );

    if (ids.length === 0) {
        return [];
    }

    const placeholders = ids.map(() => '?').join(',');

    let sql = `
        SELECT ${productFields}
        FROM products p
        JOIN stores s
            ON s.id = p.store_id
            AND s.tenant_id = p.tenant_id
        WHERE p.is_active = 1
        AND p.id IN (${placeholders})
    `;

    const params = [...ids];

    if (storeId) {
        sql += ' AND p.store_id = ?';
        params.push(storeId);
    }

    const [products] = await db.query(
        sql,
        params
    );

    const productMap = new Map(
        products.map(product => [
            String(product.id),
            product
        ])
    );

    return ids
        .map(id => productMap.get(id))
        .filter(Boolean);
};

const searchMySQL = async (search, storeId) => {
    let sql = `
        SELECT ${productFields}
        FROM products p
        JOIN stores s
            ON s.id = p.store_id
            AND s.tenant_id = p.tenant_id
        WHERE p.is_active = 1
    `;

    const params = [];

    if (storeId) {
        sql += ' AND p.store_id = ?';
        params.push(storeId);
    }

    if (search) {
        sql += `
            AND (
                p.title LIKE ?
                OR p.category LIKE ?
                OR p.sku LIKE ?
                OR s.name LIKE ?
            )
        `;

        const value = `%${search}%`;

        params.push(
            value,
            value,
            value,
            value
        );
    }

    sql += ' ORDER BY p.id DESC LIMIT 100';

    const [products] = await db.query(
        sql,
        params
    );

    return products;
};

const getProducts = async (req, res) => {
    try {
        const { store_id, search } = req.query;

        if (
            store_id !== undefined &&
            (
                !isValidId(store_id) ||
                Number(store_id) > 4294967295
            )
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid store ID'
            });
        }

        if (
            search !== undefined &&
            (
                typeof search !== 'string' ||
                search.length > 200
            )
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid search query'
            });
        }

        const searchValue = search
            ? search.trim()
            : '';

        let products;
        let searchEngine = 'mysql';

        if (searchValue) {
            try {
                products = await searchElasticsearch(
                    searchValue,
                    store_id
                );

                searchEngine = 'elasticsearch';

            } catch (error) {
                console.error(
                    'Elasticsearch search failed:',
                    error.message
                );

                products = await searchMySQL(
                    searchValue,
                    store_id
                );

                searchEngine = 'mysql_fallback';
            }
        } else {
            products = await searchMySQL(
                '',
                store_id
            );
        }

        return res.json({
            success: true,
            count: products.length,
            search_engine: searchEngine,
            products
        });

    } catch (error) {
        console.error(
            'Get products error:',
            error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve products'
        });
    }
};

const getProductById = async (req, res) => {
    try {
        const { id } = req.params;

        if (!isValidId(id)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID'
            });
        }

        const [products] = await db.query(
            `SELECT ${productFields}
             FROM products p
             JOIN stores s
                ON s.id = p.store_id
                AND s.tenant_id = p.tenant_id
             WHERE p.id = ?
             AND p.is_active = 1
             LIMIT 1`,
            [id]
        );

        if (products.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        return res.json({
            success: true,
            product: products[0]
        });

    } catch (error) {
        console.error(
            'Get product error:',
            error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve product'
        });
    }
};

module.exports = {
    getProducts,
    getProductById,
    searchElasticsearch,
    searchMySQL
};