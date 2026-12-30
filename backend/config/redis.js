
const { createClient } = require('redis');
require('dotenv').config();

const redis = createClient({
    url: process.env.REDIS_URL || 'redis://127.0.0.1:6379'
});

redis.on('error', error => {
    console.error('Redis error:', error.message);
});

redis.on('ready', () => {
    console.log('Redis connected successfully');
});

const connectRedis = async () => {
    if (!redis.isOpen) {
        await redis.connect();
    }

    return redis;
};

module.exports = {
    redis,
    connectRedis
};
