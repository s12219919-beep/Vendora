const { createSession } = require('../services/sessionService');
const db = require('../config/db');
const bcrypt = require('bcryptjs');


const customerRegister = async (req, res) => {
    try {
        const { first_name, last_name, email, password } = req.body;

        if (
            typeof first_name !== 'string' ||
            typeof last_name !== 'string' ||
            typeof email !== 'string' ||
            typeof password !== 'string'
        ) {
            return res.status(400).json({
                success: false,
                message: 'All fields are required'
            });
        }

        const firstName = first_name.trim();
        const lastName = last_name.trim();
        const normalizedEmail = email.trim().toLowerCase();

        if (
            !firstName ||
            !lastName ||
            firstName.length > 60 ||
            lastName.length > 60 ||
            normalizedEmail.length > 190 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid name or email'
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

        const [existing] = await db.query(
            'SELECT id FROM customer_accounts WHERE email = ?',
            [normalizedEmail]
        );

        if (existing.length > 0) {
            return res.status(409).json({
                success: false,
                message: 'Email is already registered'
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const [result] = await db.query(
            `INSERT INTO customer_accounts
            (first_name, last_name, email, password_hash)
            VALUES (?, ?, ?, ?)`,
            [
                firstName,
                lastName,
                normalizedEmail,
                passwordHash
            ]
        );

        res.status(201).json({
            success: true,
            message: 'Account created successfully',
            customer: {
                id: result.insertId,
                first_name: firstName,
                last_name: lastName,
                email: normalizedEmail
            }
        });

    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'Email is already registered'
            });
        }

        console.error('Customer registration error:', error.code);

        res.status(500).json({
            success: false,
            message: 'Registration failed'
        });
    }
};

const customerLogin = async (req, res) => {
    try {
        const { email, password } = req.body;

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            !password ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return res.status(400).json({
                success: false,
                message: 'Valid email and password are required'
            });
        }

        const [rows] = await db.query(
            `SELECT id, first_name, last_name, email, password_hash
             FROM customer_accounts
             WHERE email = ?`,
            [email.trim().toLowerCase()]
        );

        if (rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        const customer = rows[0];

        const validPassword = await bcrypt.compare(
            password,
            customer.password_hash
        );

        if (!validPassword) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }

        if (!process.env.JWT_SECRET) {
            throw new Error('JWT_SECRET is not configured');
        }

        const token = await createSession({
    customerId: customer.id,
    role: 'customer'
});

        res.json({
            success: true,
            message: 'Login successful',
            token,
            customer: {
                id: customer.id,
                first_name: customer.first_name,
                last_name: customer.last_name,
                email: customer.email
            }
        });

    } catch (error) {
        console.error('Customer login error:', error.code);

        res.status(500).json({
            success: false,
            message: 'Login failed'
        });
    }
};

module.exports = {
    customerRegister,
    customerLogin
};
