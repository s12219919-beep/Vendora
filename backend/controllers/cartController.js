
const db = require('../config/db');
const { redis } = require('../config/redis');

const CART_TTL = 7 * 24 * 60 * 60;

const cartKey = customerId => `cart:customer:${customerId}`;

const validProductId = id => {
    return /^[1-9]\d{0,19}$/.test(String(id));
};

const getProduct = async productId => {
    const [rows] = await db.query(
        `SELECT
            p.id,
            p.tenant_id,
            p.store_id,
            p.title,
            p.category,
            p.price,
            p.stock_qty,
            s.name AS store_name,
            s.currency
         FROM products p
         JOIN stores s
            ON s.id = p.store_id
            AND s.tenant_id = p.tenant_id
         WHERE p.id = ?
            AND p.is_active = 1`,
        [productId]
    );

    return rows[0] || null;
};

const getCartData = async customerId => {
    const savedCart = await redis.hGetAll(cartKey(customerId));
    const productIds = Object.keys(savedCart);

    if (productIds.length === 0) {
        return {
            items: [],
            count: 0,
            totals: []
        };
    }

    const placeholders = productIds.map(() => '?').join(',');

    const [products] = await db.query(
        `SELECT
            p.id,
            p.tenant_id,
            p.store_id,
            p.title,
            p.category,
            p.price,
            p.stock_qty,
            s.name AS store_name,
            s.currency
         FROM products p
         JOIN stores s
            ON s.id = p.store_id
            AND s.tenant_id = p.tenant_id
         WHERE p.id IN (${placeholders})
            AND p.is_active = 1`,
        productIds
    );

    const items = products.map(product => {
        const quantity = Number(savedCart[product.id]);
        const unitCents = Math.round(Number(product.price) * 100);

        return {
            ...product,
            quantity,
            available: quantity <= Number(product.stock_qty),
            line_total: ((unitCents * quantity) / 100).toFixed(2)
        };
    });

    const totals = {};

    for (const item of items) {
        const currency = item.currency;

        totals[currency] =
            (totals[currency] || 0) +
            Math.round(Number(item.line_total) * 100);
    }

    return {
        items,
        count: items.reduce(
            (total, item) => total + item.quantity,
            0
        ),
        totals: Object.entries(totals).map(([currency, cents]) => ({
            currency,
            subtotal: (cents / 100).toFixed(2)
        }))
    };
};

const getCart = async (req, res) => {
    try {
        const cart = await getCartData(req.customer.id);

        res.json({
            success: true,
            cart
        });
    } catch (error) {
        console.error('Get cart error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to retrieve cart'
        });
    }
};

const addToCart = async (req, res) => {
    try {
        const { product_id, quantity = 1 } = req.body;

        if (
            !validProductId(product_id) ||
            !Number.isSafeInteger(quantity) ||
            quantity < 1 ||
            quantity > 999
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product or quantity'
            });
        }

        const product = await getProduct(product_id);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        const key = cartKey(req.customer.id);

        const result = await redis.eval(
            `
            local current = tonumber(
                redis.call('HGET', KEYS[1], ARGV[1]) or '0'
            )
            local quantity = current + tonumber(ARGV[2])

            if quantity > tonumber(ARGV[3]) or quantity > 999 then
                return -1
            end

            if current == 0 and redis.call('HLEN', KEYS[1]) >= 100 then
                return -2
            end

            redis.call('HSET', KEYS[1], ARGV[1], quantity)
            redis.call('EXPIRE', KEYS[1], ARGV[4])

            return quantity
            `,
            {
                keys: [key],
                arguments: [
                    String(product_id),
                    String(quantity),
                    String(product.stock_qty),
                    String(CART_TTL)
                ]
            }
        );

        if (result === -1) {
            return res.status(409).json({
                success: false,
                message: 'Not enough stock available or quantity limit exceeded'
            });
        }

        if (result === -2) {
            return res.status(409).json({
                success: false,
                message: 'Your bag has reached its product limit'
            });
        }

        const cart = await getCartData(req.customer.id);

        res.json({
            success: true,
            message: 'Product added to bag',
            cart
        });
    } catch (error) {
        console.error('Add to cart error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to add product to cart'
        });
    }
};

const updateCartItem = async (req, res) => {
    try {
        const { productId } = req.params;
        const { quantity } = req.body;

        if (
            !validProductId(productId) ||
            !Number.isSafeInteger(quantity) ||
            quantity < 1 ||
            quantity > 999
        ) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product or quantity'
            });
        }

        const product = await getProduct(productId);

        if (!product) {
            return res.status(404).json({
                success: false,
                message: 'Product not found'
            });
        }

        if (quantity > Number(product.stock_qty)) {
            return res.status(409).json({
                success: false,
                message: 'Not enough stock available'
            });
        }

        const key = cartKey(req.customer.id);

        const updated = await redis.eval(
            `
            if redis.call('HEXISTS', KEYS[1], ARGV[1]) == 0 then
                return 0
            end

            redis.call('HSET', KEYS[1], ARGV[1], ARGV[2])
            redis.call('EXPIRE', KEYS[1], ARGV[3])

            return 1
            `,
            {
                keys: [key],
                arguments: [
                    String(productId),
                    String(quantity),
                    String(CART_TTL)
                ]
            }
        );

        if (!updated) {
            return res.status(404).json({
                success: false,
                message: 'Product is not in your bag'
            });
        }

        const cart = await getCartData(req.customer.id);

        res.json({
            success: true,
            message: 'Cart updated successfully',
            cart
        });
    } catch (error) {
        console.error('Update cart error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to update cart'
        });
    }
};

const removeCartItem = async (req, res) => {
    try {
        const { productId } = req.params;

        if (!validProductId(productId)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid product ID'
            });
        }

        await redis.hDel(
            cartKey(req.customer.id),
            String(productId)
        );

        const cart = await getCartData(req.customer.id);

        res.json({
            success: true,
            message: 'Product removed from bag',
            cart
        });
    } catch (error) {
        console.error('Remove cart error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to remove product'
        });
    }
};

const clearCart = async (req, res) => {
    try {
        await redis.del(cartKey(req.customer.id));

        res.json({
            success: true,
            message: 'Shopping bag cleared',
            cart: {
                items: [],
                count: 0,
                totals: []
            }
        });
    } catch (error) {
        console.error('Clear cart error:', error.message);

        res.status(500).json({
            success: false,
            message: 'Failed to clear cart'
        });
    }
};

module.exports = {
    getCart,
    addToCart,
    updateCartItem,
    removeCartItem,
    clearCart
};
