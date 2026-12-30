const { createSession } = require('../services/sessionService');
const db = require('../config/db');
const bcrypt = require('bcryptjs');


const loginAdmin = async (req, res) => {
    try {
        const { email, password } = req.body || {};

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            !password ||
            email.length > 190 ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return res.status(400).json({
                success: false,
                message: 'Please enter a valid email and password'
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const [admins] = await db.query(
            `SELECT
                id,
                first_name,
                last_name,
                email,
                password_hash,
                is_active
             FROM admin_accounts
             WHERE email = ?
             LIMIT 1`,
            [normalizedEmail]
        );

        if (admins.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const admin = admins[0];

        const passwordMatches = await bcrypt.compare(
            password,
            admin.password_hash
        );

        if (!passwordMatches || Number(admin.is_active) !== 1) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const token = await createSession({
    adminId: String(admin.id),
    role: 'admin'
});

        return res.json({
            success: true,
            message: 'Admin login successful',
            token,
            admin: {
                id: admin.id,
                first_name: admin.first_name,
                last_name: admin.last_name,
                email: admin.email,
                role: 'admin'
            }
        });

    } catch (error) {
        console.error('Admin login error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to login'
        });
    }
};

const getAdminProfile = async (req, res) => {
    try {
        const [admins] = await db.query(
            `SELECT
                id,
                first_name,
                last_name,
                email,
                created_at
             FROM admin_accounts
             WHERE id = ?
             AND is_active = 1
             LIMIT 1`,
            [req.admin.id]
        );

        if (admins.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Admin account not found'
            });
        }

        return res.json({
            success: true,
            admin: {
                ...admins[0],
                role: 'admin'
            }
        });

    } catch (error) {
        console.error('Admin profile error:', error.message);

        return res.status(500).json({
            success: false,
            message: 'Failed to retrieve admin profile'
        });
    }
};

module.exports = {
    loginAdmin,
    getAdminProfile
};