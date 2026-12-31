
SELECT 'Orders Pending Count' AS test;

EXPLAIN ANALYZE
SELECT COUNT(*) AS total
FROM orders
WHERE status = 'pending';


SELECT 'Order Status Statistics' AS test;

EXPLAIN ANALYZE
SELECT status, COUNT(*) AS total
FROM orders
GROUP BY status;


SELECT 'Revenue by Currency' AS test;

EXPLAIN ANALYZE
SELECT
    currency,
    SUM(amount) AS total,
    COUNT(*) AS payment_count
FROM payments
WHERE status = 'captured'
GROUP BY currency
ORDER BY currency;


SELECT 'Payment Statistics' AS test;

EXPLAIN ANALYZE
SELECT
    COUNT(*) AS total,
    COALESCE(SUM(status = 'captured'), 0) AS captured,
    COALESCE(SUM(status = 'failed'), 0) AS failed,
    COALESCE(SUM(status = 'refunded'), 0) AS refunded
FROM payments;
