-- Rollback 001: Remove the composite index from orders
-- Run only if migration 001 needs to be reverted.

DROP INDEX idx_orders_tenant_store_created_id_customer ON orders;
