const express = require('express');
const productRoutes = require('./routes/productRoutes');
const storeRoutes = require('./routes/storeRoutes');
const sellerRoutes = require('./routes/sellerRoutes');
require('dotenv').config();

const db = require('./config/db');

const app = express();

app.use(express.json());

app.use('/api/products', productRoutes);
app.use('/api/stores', storeRoutes);
app.use('/api/seller', sellerRoutes);

app.get('/', (req, res) => {
    res.json({ message: 'Vendora API is running!' });
});

app.get('/api/test-db', async (req, res) => {
    try {
        const [rows] = await db.query('SELECT DATABASE() AS database_name');

        res.json({
            success: true,
            message: 'Database connected successfully',
            database: rows[0].database_name
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            error: error.message
        });
    }
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Vendora server running on port ${PORT}`);
});