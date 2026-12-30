const db = require('../config/db');
const bcrypt = require('bcryptjs');
const { randomBytes } = require('crypto');

const SUPPORTED_CURRENCIES = [
    'USD',
    'EUR',
    'ILS',
    'JOD',
    'GBP',
    'AED',
    'SAR',
    'EGP',
    'TRY',
    'INR'
];

const registerSellerStore = async (req, res) => {
    let connection;
    let transactionStarted = false;

    try {
        const {
            email,
            password,
            store_name,
            country_code,
            currency
        } = req.body || {};

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            typeof store_name !== 'string' ||
            typeof country_code !== 'string' ||
            typeof currency !== 'string'
        ) {
            return res.status(400).json({
                success: false,
                message: 'All fields are required'
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const storeName = store_name.trim();

        const country = country_code.trim().toUpperCase();

        const storeCurrency = currency.trim().toUpperCase();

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

        if (
            !storeName ||
            storeName.length > 120
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid store name'
            });
        }

        if (!/^[A-Z]{2}$/.test(country)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid country code'
            });
        }

        if (
            !SUPPORTED_CURRENCIES.includes(storeCurrency)
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid currency'
            });
        }

        const passwordHash = await bcrypt.hash(
            password,
            12
        );

        connection = await db.getConnection();

        await connection.beginTransaction();

        transactionStarted = true;

        const [existingSellers] = await connection.query(
            `SELECT id
             FROM seller_accounts
             WHERE email = ?
             LIMIT 1`,
            [normalizedEmail]
        );

        if (existingSellers.length > 0) {
            await connection.rollback();

            transactionStarted = false;

            return res.status(409).json({
                success: false,
                message: 'Email is already registered'
            });
        }

        const [tenantResult] = await connection.query(
            `INSERT INTO tenants (
                name,
                plan,
                country_code,
                created_at
             )
             VALUES (?, 'basic', ?, NOW())`,
            [
                storeName,
                country
            ]
        );

        const tenantId = tenantResult.insertId;

        const slugBase = storeName
            .normalize('NFKD')
            .toLowerCase()
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '')
            .slice(0, 85) || 'store';

        const storeSlug =
            `${slugBase}-${tenantId}-${randomBytes(4).toString('hex')}`;

        const [storeResult] = await connection.query(
            `INSERT INTO stores (
                tenant_id,
                name,
                slug,
                currency,
                created_at
             )
             VALUES (?, ?, ?, ?, NOW())`,
            [
                tenantId,
                storeName,
                storeSlug,
                storeCurrency
            ]
        );

        const storeId = storeResult.insertId;

        const [sellerResult] = await connection.query(
            `INSERT INTO seller_accounts (
                tenant_id,
                store_id,
                email,
                password_hash,
                is_active,
                session_version
             )
             VALUES (?, ?, ?, ?, 0, 1)`,
            [
                tenantId,
                storeId,
                normalizedEmail,
                passwordHash
            ]
        );

        await connection.commit();

        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: 'Store created successfully. Your account is awaiting approval.',
            seller: {
                id: sellerResult.insertId,
                email: normalizedEmail,
                tenant_id: tenantId,
                store_id: storeId,
                is_active: 0
            },
            store: {
                id: storeId,
                tenant_id: tenantId,
                name: storeName,
                slug: storeSlug,
                currency: storeCurrency,
                country_code: country
            }
        });

    } catch (error) {
        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error(
                    'Registration rollback error:',
                    rollbackError.message
                );
            }
        }

        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                success: false,
                message: 'Email or store identifier already exists'
            });
        }

        console.error(
            'Seller registration error:',
            error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Failed to create seller account and store'
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};

module.exports = {
    registerSellerStore
};