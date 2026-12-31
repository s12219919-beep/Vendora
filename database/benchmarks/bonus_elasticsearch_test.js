const db = require('../../backend/config/db');

const {
    elasticsearch,
    PRODUCTS_INDEX
} = require('../../backend/config/elasticsearch');

const {
    searchElasticsearch,
    searchMySQL
} = require('../../backend/controllers/productController');

const { performance } = require('node:perf_hooks');
const assert = require('node:assert/strict');

const RUNS = 10;

const cases = [
    { query: 'Gym Bag' },
    { query: 'Sports' },
    { query: 'Garden' },
    { query: 'Deluxe Brass Moisturizer' },
    { query: 'SKU-200-00033', store: '200' },
    { query: 'Deluxe Brass Moistur', store: '200' },
    { query: 'Deluxe Brass Moisturizr', store: '200' }
];

function percentile(values, p) {
    const sorted = [...values].sort((a, b) => a - b);
    return sorted[Math.ceil(sorted.length * p) - 1];
}

async function timed(fn, query, store) {
    const start = performance.now();
    const products = await fn(query, store);

    return {
        ms: performance.now() - start,
        products
    };
}

async function main() {
    try {
        const [database] = await db.query(
            'SELECT DATABASE() AS database_name'
        );

        assert.equal(
            database[0].database_name,
            'shopdb_vendora_full'
        );

        assert.equal(PRODUCTS_INDEX, 'vendora-products-full');

        console.log('Database:', database[0].database_name);
        console.log('Elasticsearch index:', PRODUCTS_INDEX);
        console.log('Measured runs per engine:', RUNS);

        const report = [];

        for (const { query, store } of cases) {
            await searchMySQL(query, store);
            await searchElasticsearch(query, store);

            const mysql = [];
            const elastic = [];

            let mysqlProducts;
            let elasticProducts;

            const measureMySQL = async () => {
                const result = await timed(searchMySQL, query, store);
                mysql.push(result.ms);
                mysqlProducts = result.products;
            };

            const measureElastic = async () => {
                const result = await timed(
                    searchElasticsearch, query, store
                );

                elastic.push(result.ms);
                elasticProducts = result.products;
            };

            for (let i = 0; i < RUNS; i++) {
                if (i % 2 === 0) {
                    await measureMySQL();
                    await measureElastic();
                } else {
                    await measureElastic();
                    await measureMySQL();
                }
            }

            if (store) {
                assert(elasticProducts.every(
                    p => String(p.store_id) === store
                ));
            }

            report.push({
                query,
                store: store || 'All',
                mysql_results: mysqlProducts.length,
                elastic_results: elasticProducts.length,
                mysql_median_ms: percentile(mysql, 0.5).toFixed(2),
                elastic_median_ms: percentile(elastic, 0.5).toFixed(2),
                mysql_p95_ms: percentile(mysql, 0.95).toFixed(2),
                elastic_p95_ms: percentile(elastic, 0.95).toFixed(2)
            });
        }

        console.log('\n=== SEARCH PERFORMANCE ===');
        console.table(report);

        console.log('\n=== SEARCH QUALITY ===');

        const exact = await searchElasticsearch('SKU-200-00033', '200');

        assert(exact.some(p => String(p.id) === '60001'));
        console.log('Exact SKU search: PASS');

        const prefix = await searchElasticsearch(
            'Deluxe Brass Moistur', '200'
        );

        assert(prefix.some(p => String(p.id) === '60001'));
        console.log('Prefix search: PASS');

        const fuzzy = await searchElasticsearch(
            'Deluxe Brass Moisturizr', '200'
        );

        assert(fuzzy.some(p => String(p.id) === '60001'));
        console.log('Typo-tolerant search: PASS');

        assert(fuzzy.every(p => Number(p.store_id) === 200));
        console.log('Store filtering: PASS');

        console.log('\nFuzzy search results:');

        console.table(fuzzy.slice(0, 5).map(p => ({
            id: p.id,
            title: p.title,
            store_id: p.store_id
        })));

        console.log('\nALL ELASTICSEARCH TESTS PASSED');

    } finally {
        await db.end();
        await elasticsearch.close();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
