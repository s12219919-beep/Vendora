
CREATE INDEX idx_vendora_orders_status
ON orders (status);

CREATE INDEX idx_vendora_payments_status_currency_amount
ON payments (status, currency, amount);

ANALYZE TABLE orders, payments;
