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
STRAIGHT_JOIN stores s
    ON s.id = o.store_id
    AND s.tenant_id = o.tenant_id
STRAIGHT_JOIN customers c
    ON c.id = o.customer_id
    AND c.store_id = o.store_id
    AND c.tenant_id = o.tenant_id
ORDER BY o.id DESC
LIMIT 20 OFFSET 0;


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
STRAIGHT_JOIN stores s
    ON s.id = p.store_id
    AND s.tenant_id = p.tenant_id
ORDER BY p.id DESC
LIMIT 20 OFFSET 0;
