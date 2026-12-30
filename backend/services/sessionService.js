const jwt = require('jsonwebtoken');
const { randomUUID } = require('crypto');
const { redis } = require('../config/redis');

const SESSION_TTL = 8 * 60 * 60;

const getSessionKey = sessionId =>
    `session:${sessionId}`;

const getAccountId = payload => {
    switch (payload.role) {
        case 'customer':
            return String(payload.customerId);
        case 'seller':
            return String(payload.sellerId);
        case 'admin':
            return String(payload.adminId);
        default:
            throw new Error('Invalid account role');
    }
};

const createSession = async payload => {
    const sessionId = randomUUID();

    const token = jwt.sign(
        {
            ...payload,
            sessionId
        },
        process.env.JWT_SECRET,
        {
            algorithm: 'HS256',
            expiresIn: SESSION_TTL
        }
    );

    const session = {
        role: payload.role,
        accountId: getAccountId(payload),
        createdAt: new Date().toISOString()
    };

    await redis.set(
        getSessionKey(sessionId),
        JSON.stringify(session),
        {
            EX: SESSION_TTL
        }
    );

    return token;
};

const validateSession = async payload => {
    if (
        typeof payload.sessionId !== 'string' ||
        !/^[a-f0-9-]{36}$/i.test(payload.sessionId)
    ) {
        return false;
    }

    const value = await redis.get(
        getSessionKey(payload.sessionId)
    );

    if (!value) {
        return false;
    }

    const session = JSON.parse(value);

    return (
        session.role === payload.role &&
        session.accountId === getAccountId(payload)
    );
};

const destroySession = async sessionId => {
    if (
        typeof sessionId !== 'string' ||
        !/^[a-f0-9-]{36}$/i.test(sessionId)
    ) {
        return false;
    }

    const deleted = await redis.del(
        getSessionKey(sessionId)
    );

    return deleted > 0;
};

module.exports = {
    createSession,
    validateSession,
    destroySession
};