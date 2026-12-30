const db = require('../config/db');
const bcrypt = require('bcryptjs');

const getAdminSellers = async (req, res) => {
    try {
        const search = String(req.query.search || '').trim();

        const status = String(req.query.status || 'all');

        const page = Number(req.query.page || 1);

        const limit = Number(req.query.limit || 20);

        if (
            !Number.isSafeInteger(page) ||
            page < 1 ||
            page > 1000000 ||
            !Number.isInteger(limit) ||
            limit < 1 ||
            limit > 100 ||
            search.length > 190 ||
            !['all', 'active', 'inactive'].includes(status)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid filter parameters'
            });
        }

        const offset = (page - 1) * limit;

        const conditions = [];
        const params = [];

        if (search) {
            conditions.push(
                '(sa.email LIKE ? OR s.name LIKE ?)'
            );

            params.push(
                `%${search}%`,
                `%${search}%`
            );
        }

        if (status !== 'all') {
            conditions.push('sa.is_active = ?');

            params.push(
                status === 'active' ? 1 : 0
            );
        }

        const where = conditions.length
            ? `WHERE ${conditions.join(' AND ')}`
            : '';

        const from = `
            FROM seller_accounts sa
            JOIN stores s
                ON s.id = sa.store_id
                AND s.tenant_id = sa.tenant_id
            ${where}
        `;

        const [counts] = await db.query(
            `SELECT COUNT(*) AS total ${from}`,
            params
        );

        const total = Number(counts[0].total);

        const [sellers] = await db.query(
            `SELECT
                sa.id,
                sa.tenant_id,
                sa.store_id,
                sa.email,
                sa.is_active,
                sa.created_at,
                s.name AS store_name,
                s.currency
             ${from}
             ORDER BY sa.id DESC
             LIMIT ? OFFSET ?`,
            [...params, limit, offset]
        );

        return res.json({
            success: true,
            sellers,
            pagination: {
                page,
                limit,
                total,
                total_pages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        console.error(
            'Get admin sellers error:',
            error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve sellers'
        });
    }
};

const createAdminSeller = async (req, res) => {
    try {
        const {
            email,
            password,
            store_id
        } = req.body || {};

        if (
            typeof email !== 'string' ||
            typeof password !== 'string'
        ) {
            return res.status(400).json({
                success: false,
                message: 'Email and password are required'
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        if (
            normalizedEmail.length > 190 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
                normalizedEmail
            )
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid email address'
            });
        }

        if (
            password.length < 8 ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return res.status(400).json({
                success: false,
                message: 'Password must have at least 8 characters and at most 72 bytes'
            });
        }

        const storeId = Number(store_id);

        if (
            !/^[1-9]\d{0,9}$/.test(String(store_id)) ||
            !Number.isSafeInteger(storeId) ||
            storeId > 4294967295
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid store ID'
            });
        }

        const passwordHash = await bcrypt.hash(
            password,
            12
        );

        const [result] = await db.query(
            `INSERT INTO seller_accounts (
                tenant_id,
                store_id,
                email,
                password_hash,
                is_active,
                session_version
             )
             SELECT
                tenant_id,
                id,
                ?,
                ?,
                1,
                1
             FROM stores
             WHERE id = ?`,
            [
                normalizedEmail,
                passwordHash,
                storeId
            ]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: 'Store not found'
            });
        }

        const [sellers] = await db.query(
            `SELECT
                sa.id,
                sa.tenant_id,
                sa.store_id,
                sa.email,
                sa.is_active,
                sa.created_at,
                s.name AS store_name,
                s.currency
             FROM seller_accounts sa
             JOIN stores s
                ON s.id = sa.store_id
                AND s.tenant_id = sa.tenant_id
             WHERE sa.id = ?
             LIMIT 1`,
            [result.insertId]
        );

        return res.status(201).json({
            success: true,
            message: 'Seller account created successfully',
            seller: sellers[0]
        });

    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'Email is already registered'
            });
        }

        console.error(
            'Create seller error:',
            error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Failed to create seller account'
        });
    }
};

const updateAdminSellerStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { is_active } = req.body || {};

        if (
            !/^[1-9]\d{0,19}$/.test(String(id)) ||
            BigInt(id) > 18446744073709551615n
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid seller ID'
            });
        }

        if (![0, 1, true, false].includes(is_active)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid account status'
            });
        }

        const active = Number(is_active);

        await db.query(
            `UPDATE seller_accounts
             SET session_version =
                 session_version + IF(is_active <> ?, 1, 0),
                 is_active = ?
             WHERE id = ?`,
            [active, active, id]
        );

        const [sellers] = await db.query(
            `SELECT
                id,
                tenant_id,
                store_id,
                email,
                is_active,
                created_at
             FROM seller_accounts
             WHERE id = ?
             LIMIT 1`,
            [id]
        );

        if (sellers.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Seller account not found'
            });
        }

        return res.json({
            success: true,
            message: active
                ? 'Seller account activated successfully'
                : 'Seller account deactivated successfully',
            seller: sellers[0]
        });

    } catch (error) {
        console.error(
            'Update seller status error:',
            error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Failed to update seller account'
        });
    }
};

module.exports = {
    getAdminSellers,
    createAdminSeller,
    updateAdminSellerStatus
};