const jwt = require('jsonwebtoken');
const { validateSession } = require('../services/sessionService');

const customerAuth = async (req, res, next) => {
    const authorization = req.headers.authorization;

    if (
        !authorization ||
        !/^Bearer\s+\S+$/i.test(authorization)
    ) {
        return res.status(401).json({
            success: false,
            message: 'Authentication token is required'
        });
    }

    const token = authorization.split(/\s+/)[1];

    let decoded;

    try {
        decoded = jwt.verify(
            token,
            process.env.JWT_SECRET,
            { algorithms: ['HS256'] }
        );
    } catch {
        return res.status(401).json({
            success: false,
            message: 'Invalid or expired token'
        });
    }

    if (
        decoded.role !== 'customer' ||
        !/^[1-9]\d{0,19}$/.test(String(decoded.customerId || ''))
    ) {
        return res.status(403).json({
            success: false,
            message: 'Customer access only'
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

        req.customer = {
            id: decoded.customerId
        };

        req.sessionId = decoded.sessionId;

        next();

    } catch (error) {
        console.error(
            'Customer session error:',
            error.message
        );

        return res.status(503).json({
            success: false,
            message: 'Authentication service unavailable'
        });
    }
};

module.exports = customerAuth;