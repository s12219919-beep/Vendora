const { validateSession } = require('../services/sessionService');
const jwt = require('jsonwebtoken');
const db = require('../config/db');

const adminAuth = async (req, res, next) => {
    try {
        const authorization = req.headers.authorization;

        if (
            !authorization ||
            !/^Bearer\s+\S+$/i.test(authorization)
        ) {
            return res.status(401).json({
                success: false,
                message: 'Admin authentication required'
            });
        }

        const token = authorization.split(/\s+/)[1];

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
            decoded.role !== 'admin' ||
            !/^[1-9]\d{0,19}$/.test(String(decoded.adminId || ''))
        ) {
            return res.status(403).json({
                success: false,
                message: 'Admin access required'
            });
        }
        
        const validSession = await validateSession(decoded);

if (!validSession) {
    return res.status(401).json({
        success: false,
        message: 'Session expired. Please sign in again'
    });
}

        const [admins] = await db.query(
            `SELECT
                id,
                first_name,
                last_name,
                email,
                is_active
             FROM admin_accounts
             WHERE id = ?
             LIMIT 1`,
            [decoded.adminId]
        );

        if (
            admins.length === 0 ||
            Number(admins[0].is_active) !== 1
        ) {
            return res.status(403).json({
                success: false,
                message: 'Admin account is unavailable'
            });
        }

        req.admin = {
            id: admins[0].id,
            first_name: admins[0].first_name,
            last_name: admins[0].last_name,
            email: admins[0].email,
            role: 'admin'
        };

        req.sessionId = decoded.sessionId;

next();

    } catch (error) {
        console.error(
            'Admin authentication error:',
            error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Admin authentication failed'
        });
    }
};

module.exports = adminAuth;