const { redis } = require('../config/redis');

const pending = new Map();

const getKey = key =>
    `vendora:admin:v1:${process.env.DB_NAME || 'shopdb'}:${key}`;

const refresh = (key, loader, retentionSeconds) => {
    if (pending.has(key)) {
        return pending.get(key);
    }

    const promise = (async () => {
        const value = await loader();

        const entry = {
            value,
            generatedAt: Date.now()
        };

        if (redis.isReady) {
            try {
                await redis.set(
                    key,
                    JSON.stringify(entry),
                    { EX: retentionSeconds }
                );
            } catch (error) {
                console.warn('Admin cache write failed');
            }
        }

        return entry;
    })().finally(() => {
        pending.delete(key);
    });

    pending.set(key, promise);

    return promise;
};

const getOrLoad = async (
    name,
    loader,
    freshSeconds = 60,
    retentionSeconds = 600,
    waitForRefresh = false
) => {
    const key = getKey(name);

    if (redis.isReady) {
        try {
            const raw = await redis.get(key);

            if (raw) {
                const entry = JSON.parse(raw);

                const age = Math.max(
                    0,
                    (Date.now() - entry.generatedAt) / 1000
                );

                if (age < freshSeconds) {
                    return { ...entry, cacheStatus: 'HIT' };
                }

                if (age < retentionSeconds) {
                    if (waitForRefresh) {
                        return refresh(
                            key,
                            loader,
                            retentionSeconds
                        ).then(entry => ({
                            ...entry,
                            cacheStatus: 'REFRESH'
                        }));
                    }

                    refresh(
                        key,
                        loader,
                        retentionSeconds
                    ).catch(() => {
                        console.warn('Admin cache refresh failed');
                    });

                    return { ...entry, cacheStatus: 'STALE' };
                }
            }
        } catch (error) {
            console.warn('Admin cache read failed');
        }
    }

    const entry = await refresh(
        key,
        loader,
        retentionSeconds
    );

    return {
        ...entry,
        cacheStatus: redis.isReady ? 'MISS' : 'BYPASS'
    };
};

module.exports = { getOrLoad };
