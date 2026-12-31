-- Migration 001: Add composite index to orders
-- Applied to shopdb
-- Supports tenant/store filtering and order date sorting.

CREATE INDEX idx_orders_tenant_store_created_id_customer
ON orders (tenant_id, store_id, created_at, id, customer_id);
