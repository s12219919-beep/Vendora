CREATE INDEX idx_vendora_orders_order_number ON orders (order_number);
CREATE INDEX idx_vendora_payments_provider_ref ON payments (provider_ref);
ANALYZE TABLE orders, payments;
