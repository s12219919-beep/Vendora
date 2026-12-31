
SET @order_number = (
    SELECT order_number
    FROM orders
    ORDER BY id DESC
    LIMIT 1
);

SET @provider_ref = (
    SELECT provider_ref
    FROM payments
    WHERE provider_ref IS NOT NULL
    ORDER BY id DESC
    LIMIT 1
);

SELECT 'Exact Order Search' AS test;

EXPLAIN ANALYZE
SELECT id, order_number, status
FROM orders
WHERE order_number = @order_number;

SELECT 'Exact Payment Search' AS test;

EXPLAIN ANALYZE
SELECT id, provider_ref, status
FROM payments
WHERE provider_ref = @provider_ref;
