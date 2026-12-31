const express = require('express');
require('dotenv').config();

const productRoutes = require('./routes/productRoutes');
const storeRoutes = require('./routes/storeRoutes');
const sellerRoutes = require('./routes/sellerRoutes');
const customerRoutes = require('./routes/customerRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const adminAuthRoutes = require('./routes/adminAuthRoutes');
const adminRoutes = require('./routes/adminRoutes');
const requestLogger = require('./middleware/requestLogger');

const db = require('./config/db');
const { connectRedis } = require('./config/redis');
const { warmAdminCache } = require('./controllers/adminController');

const app = express();

app.use(requestLogger);

app.use(express.json());

app.use('/api/products', productRoutes);
app.use('/api/stores', storeRoutes);
app.use('/api/seller', sellerRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/admin', adminAuthRoutes);
app.use('/api/admin', adminRoutes);

app.get('/', (req, res) => {
    res.json({
        message: 'Vendora API is running!'
    });
});

app.get('/api/test-db', async (req, res) => {
    try {
        const [rows] = await db.query(
            'SELECT DATABASE() AS database_name'
        );

        res.json({
            success: true,
            message: 'Database connected successfully',
            database: rows[0].database_name
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Database connection failed'
        });
    }
});

const PORT = process.env.PORT || 5000;

let warmingAdminCache = false;

const refreshAdminCaches = async () => {
    if (warmingAdminCache) return;

    warmingAdminCache = true;

    try {
        const results = await warmAdminCache();

        if (results.some(value => !value.endsWith('=HIT'))) {
            console.log('Admin cache:', results.join(', '));
        }
    } catch (error) {
        console.warn('Admin cache refresh failed:', error.message);
    } finally {
        warmingAdminCache = false;
    }
};

const startServer = async () => {
    try {
        await connectRedis();

        if (process.env.ADMIN_CACHE_PREWARM !== 'false') {
            console.log('Preparing admin cache...');
            await refreshAdminCaches();

            setInterval(refreshAdminCaches, 30000).unref();
        }

        app.listen(PORT, () => {
            console.log(`Vendora server running on port ${PORT}`);
        });
    } catch (error) {
        console.error('Server startup failed:', error.message);
        process.exit(1);
    }
};

startServer();