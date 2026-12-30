const { createSession } = require('../services/sessionService');
const db = require('../config/db');
const bcrypt = require('bcryptjs');

const sellerLogin = async (req, res) => {
    try {
        const { email, password } = req.body || {};

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            !password ||
            email.trim().length > 190 ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return res.status(400).json({
                success: false,
                message: 'Valid email and password are required'
            });
        }

        const [rows] = await db.query(
            `SELECT
                id,
                tenant_id,
                store_id,
                email,
                password_hash,
                is_active,
                session_version
             FROM seller_accounts
             WHERE email = ?
             LIMIT 1`,
            [email.trim().toLowerCase()]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const seller = rows[0];

        const validPassword = await bcrypt.compare(
            password,
            seller.password_hash
        );

        if (!validPassword) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        if (Number(seller.is_active) !== 1) {
            return res.status(403).json({
                success: false,
                message: 'Seller account is inactive'
            });
        }

        const [stores] = await db.query(
            `SELECT id
             FROM stores
             WHERE id = ?
             AND tenant_id = ?
             LIMIT 1`,
            [seller.store_id, seller.tenant_id]
        );

        if (stores.length === 0) {
            return res.status(403).json({
                success: false,
                message: 'Seller access is unavailable'
            });
        }

        if (!process.env.JWT_SECRET) {
            throw new Error('JWT_SECRET is not configured');
        }

        const token = await createSession({
            sellerId: String(seller.id),
            tenantId: seller.tenant_id,
            storeId: seller.store_id,
            sessionVersion: Number(seller.session_version),
            role: 'seller'
        });

        return res.json({
            success: true,
            message: 'Login successful',
            token,
            seller: {
                id: seller.id,
                email: seller.email,
                tenant_id: seller.tenant_id,
                store_id: seller.store_id,
                role: 'seller'
            }
        });

    } catch (error) {
        console.error('Seller login error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Login failed'
        });
    }
};

module.exports = { sellerLogin };