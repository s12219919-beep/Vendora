require('dotenv').config();

const { Client } = require('@elastic/elasticsearch');

const elasticsearch = new Client({
    node: process.env.ELASTICSEARCH_URL || 'http://127.0.0.1:9200',
    requestTimeout: 10000,
    maxRetries: 2
});

const PRODUCTS_INDEX =
    process.env.ELASTICSEARCH_PRODUCTS_INDEX || 'vendora-products';

const connectElasticsearch = async () => {
    await elasticsearch.ping();

    console.log('Elasticsearch connected successfully');
};

module.exports = {
    elasticsearch,
    PRODUCTS_INDEX,
    connectElasticsearch
};