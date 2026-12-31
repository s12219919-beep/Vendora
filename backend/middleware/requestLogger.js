const {
    elasticsearch
} = require('../config/elasticsearch');

let pendingLogs = 0;

const requestLogger = (req, res, next) => {
    const startTime = process.hrtime.bigint();

    const endpoint = req.path
        .replace(/\/\d+(?=\/|$)/g, '/:id');

    res.on('finish', () => {
        const endTime = process.hrtime.bigint();

        const responseTime =
            Number(endTime - startTime) / 1000000;

        const statusCode = res.statusCode;

        let level = 'info';

        if (statusCode >= 500) {
            level = 'error';
        } else if (statusCode >= 400) {
            level = 'warn';
        }

        const log = {
            '@timestamp': new Date().toISOString(),
            service: 'vendora-backend',
            database: process.env.DB_NAME || 'unknown',
            method: req.method,
            endpoint,
            status_code: statusCode,
            response_time_ms: Number(
                responseTime.toFixed(2)
            ),
            level,
            message: `${req.method} ${endpoint} ${statusCode}`
        };

        if (pendingLogs >= 100) {
            return;
        }

        pendingLogs++;

        elasticsearch.index(
            {
                index: process.env.ELASTICSEARCH_LOGS_INDEX ||
                    'vendora-api-logs',
                document: log
            },
            {
                requestTimeout: 3000,
                maxRetries: 0
            }
        )
        .catch(() => {
            console.error(
                'Failed to send monitoring log'
            );
        })
        .finally(() => {
            pendingLogs--;
        });
    });

    next();
};

module.exports = requestLogger;