const { redis } = require('../config/redis');

const MAX_ATTEMPTS = 5;
const WINDOW_SECONDS = 15 * 60;

const adminLoginLimiter = async (req, res, next) => {
    try {
        const ip = req.ip || req.socket.remoteAddress || 'unknown';

        const key = `ratelimit:admin:login:${ip}`;

        const attempts = Number(
            await redis.eval(
                `
                local attempts = redis.call('INCR', KEYS[1])

                if attempts == 1 then
                    redis.call('EXPIRE', KEYS[1], ARGV[1])
                end

                return attempts
                `,
                {
                    keys: [key],
                    arguments: [String(WINDOW_SECONDS)]
                }
            )
        );

        if (attempts > MAX_ATTEMPTS) {
            const ttl = await redis.ttl(key);

            const retryAfter = ttl > 0
                ? ttl
                : WINDOW_SECONDS;

            res.setHeader(
                'Retry-After',
                String(retryAfter)
            );

            return res.status(429).json({
                success: false,
                message: 'Too many login attempts. Please try again later.',
                retry_after: retryAfter
            });
        }

        next();

    } catch (error) {
        console.error(
            'Admin login limiter error:',
            error.message
        );

        return res.status(503).json({
            success: false,
            message: 'Login is temporarily unavailable'
        });
    }
};

module.exports = adminLoginLimiter;