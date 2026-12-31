
SELECT 'Q01 - Orders List' AS test;

EXPLAIN ANALYZE
SELECT
    o.id,
    o.tenant_id,
    o.store_id,
    o.order_number,
    o.status,
    o.currency,
    o.total,
    o.item_count,
    o.shipping_city,
    o.shipping_country,
    o.created_at,
    s.name AS store_name,
    CONCAT(c.first_name, ' ', c.last_name) AS customer_name,
    c.email AS customer_email
FROM orders o
JOIN stores s
    ON s.id = o.store_id
    AND s.tenant_id = o.tenant_id
JOIN customers c
    ON c.id = o.customer_id
    AND c.store_id = o.store_id
    AND c.tenant_id = o.tenant_id
ORDER BY o.id DESC
LIMIT 20 OFFSET 0;


SELECT 'Q02 - Orders Count with JOIN' AS test;

EXPLAIN ANALYZE
SELECT COUNT(*) AS total
FROM orders o
JOIN stores s
    ON s.id = o.store_id
    AND s.tenant_id = o.tenant_id
JOIN customers c
    ON c.id = o.customer_id
    AND c.store_id = o.store_id
    AND c.tenant_id = o.tenant_id;


SELECT 'Q03 - Order Status Statistics' AS test;

EXPLAIN ANALYZE
SELECT status, COUNT(*) AS total
FROM orders
GROUP BY status;


SELECT 'Q04 - Revenue by Currency' AS test;

EXPLAIN ANALYZE
SELECT
    currency,
    SUM(amount) AS total,
    COUNT(*) AS payment_count
FROM payments
WHERE status = 'captured'
GROUP BY currency
ORDER BY currency;


SELECT 'Q05 - Payment Statistics' AS test;

EXPLAIN ANALYZE
SELECT
    COUNT(*) AS total,
    COALESCE(SUM(status = 'captured'), 0) AS captured,
    COALESCE(SUM(status = 'failed'), 0) AS failed,
    COALESCE(SUM(status = 'refunded'), 0) AS refunded
FROM payments;


SELECT 'Q06 - Payments Count with JOIN' AS test;

EXPLAIN ANALYZE
SELECT COUNT(*) AS total
FROM payments p
JOIN orders o
    ON o.id = p.order_id
    AND o.tenant_id = p.tenant_id;


SELECT 'Q07 - Customers Count' AS test;

EXPLAIN ANALYZE
SELECT COUNT(*) AS total
FROM customers;


SELECT 'Q08 - Orders Count' AS test;

EXPLAIN ANALYZE
SELECT COUNT(*) AS total
FROM orders;


SELECT 'Q09 - Products Count with JOIN' AS test;

EXPLAIN ANALYZE
SELECT COUNT(*) AS total
FROM products p
JOIN stores s
    ON s.id = p.store_id
    AND s.tenant_id = p.tenant_id;


SELECT 'Q10 - Products List' AS test;

EXPLAIN ANALYZE
SELECT
    p.id,
    p.tenant_id,
    p.store_id,
    p.title,
    p.sku,
    p.category,
    p.price,
    p.stock_qty,
    p.is_active,
    p.image_url,
    s.name AS store_name,
    s.currency
FROM products p
JOIN stores s
    ON s.id = p.store_id
    AND s.tenant_id = p.tenant_id
ORDER BY p.id DESC
LIMIT 20 OFFSET 0;
