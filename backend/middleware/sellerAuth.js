const {
    validateSession,
    destroySession
} = require('../services/sessionService');

const jwt = require('jsonwebtoken');
const db = require('../config/db');

const isValidId = value => {
    return (
        /^[1-9]\d{0,19}$/.test(String(value)) &&
        (
            typeof value !== 'number' ||
            Number.isSafeInteger(value)
        )
    );
};

const sellerAuth = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (
        !authHeader ||
        !/^Bearer\s+\S+$/i.test(authHeader)
    ) {
        return res.status(401).json({
            success: false,
            message: 'Authentication token is required'
        });
    }

    const token = authHeader.split(/\s+/)[1];

    let decoded;

    try {
        decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            {
                algorithms: ['HS256']
            }
        );
    } catch {
        return res.status(401).json({
            success: false,
            message: 'Invalid or expired token'
        });
    }

    if (
        !decoded ||
        decoded.role !== 'seller' ||
        !isValidId(decoded.sellerId) ||
        !isValidId(decoded.tenantId) ||
        !isValidId(decoded.storeId)
    ) {
        return res.status(403).json({
            success: false,
            message: 'Seller access required'
        });
    }

    try {
        const validSession = await validateSession(decoded);

        if (!validSession) {
            return res.status(401).json({
                success: false,
                message: 'Session expired. Please sign in again'
            });
        }

        const [rows] = await db.query(
            `SELECT
                sa.id,
                sa.tenant_id,
                sa.store_id,
                sa.email,
                sa.is_active,
                sa.session_version
             FROM seller_accounts sa
             JOIN stores s
                ON s.id = sa.store_id
                AND s.tenant_id = sa.tenant_id
             WHERE sa.id = ?
             AND sa.tenant_id = ?
             AND sa.store_id = ?
             LIMIT 1`,
            [
                decoded.sellerId,
                decoded.tenantId,
                decoded.storeId
            ]
        );

        if (
            rows.length === 0 ||
            Number(rows[0].is_active) !== 1
        ) {
            await destroySession(decoded.sessionId);

            return res.status(403).json({
                success: false,
                message: 'Seller account is unavailable'
            });
        }

        if (
            !Number.isInteger(decoded.sessionVersion) ||
            decoded.sessionVersion !==
                Number(rows[0].session_version)
        ) {
            await destroySession(decoded.sessionId);

            return res.status(401).json({
                success: false,
                message: 'Session expired. Please sign in again'
            });
        }

        req.seller = {
            id: rows[0].id,
            tenant_id: rows[0].tenant_id,
            store_id: rows[0].store_id,
            email: rows[0].email,
            role: 'seller'
        };

        req.sessionId = decoded.sessionId;

        next();

    } catch (error) {
        console.error(
            'Seller authentication error:',
            error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Authentication failed'
        });
    }
};

module.exports = sellerAuth;