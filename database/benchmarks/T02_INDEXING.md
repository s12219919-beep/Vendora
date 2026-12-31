# T02 - Indexing and Performance Optimization

## Environment

- MySQL 8.4.11
- InnoDB
- Full database: shopdb_vendora_full
- Benchmark method: EXPLAIN ANALYZE
- Secondary index storage measurements
- Controlled insertion benchmarks

## Implemented Indexes

| Index | Columns | Purpose |
|---|---|---|
| idx_vendora_orders_status | status | Status filtering and grouped order counts |
| idx_vendora_payments_status_currency_amount | status, currency, amount | Covering index for payment statistics and revenue aggregation |
| idx_vendora_orders_order_number | order_number | Exact order lookup |
| idx_vendora_payments_provider_ref | provider_ref | Exact payment lookup |

The composite payment index places status first to support
status filtering, followed by currency for grouping and
amount for covering revenue calculations.

The order number and provider reference indexes support
equality searches without scanning the entire table.

## Execution Time Comparison

All times are measured in milliseconds.

| Query | Before | After | Approximate speedup |
|---|---:|---:|---:|
| Pending orders count | 6663 | 34.6 | 192.57x |
| Order status statistics | 3528 | 2015 | 1.75x |
| Revenue by currency | 5921 | 2927 | 2.02x |
| Payment statistics | 2706 | 2119 | 1.28x |
| Exact order search | 5542 | 0.0232 | 238879x |
| Exact payment search | 2357 | 0.0134 | 175896x |

## Rows Processed

The following measurements refer to rows produced by the
table scan or index access operators in EXPLAIN ANALYZE.

| Query | Before | After |
|---|---:|---:|
| Pending orders count | 6000000 | 132812 |
| Order status statistics | 6000000 | 6000000 |
| Revenue by currency | approximately 5980000 | approximately 5570000 |
| Payment statistics | approximately 5980000 | approximately 5980000 |
| Exact order search | 6000000 | 1 |
| Exact payment search | approximately 5980000 | 1 |

## Execution Plan Improvements

### Pending Orders Count

Before: Full table scan followed by a status filter.

After: Covering index lookup using
idx_vendora_orders_status.

### Order Status Statistics

Before: Full table scan and temporary table aggregation.

After: Covering index scan with grouped aggregation.

### Revenue by Currency

Before: Full table scan, status filtering,
temporary aggregation and sorting.

After: Covering composite index lookup followed
by grouped aggregation.

### Payment Statistics

Before: Full table scan.

After: Covering composite index scan.

### Exact Order and Payment Searches

Before: Full table scans over millions of rows.

After: Direct index lookups returning one matching row
for each tested search value.

## Storage Overhead

Storage units follow the original benchmark reports.

| Index | Additional MB |
|---|---:|
| idx_vendora_orders_status | 96.63 |
| idx_vendora_payments_status_currency_amount | 161.77 |
| idx_vendora_orders_order_number | 182.83 |
| idx_vendora_payments_provider_ref | 235.98 |
| Total | 677.21 |

Migration 001 added 258.40 MB.
Migration 002 added 418.81 MB.

## Write Performance Trade-off

Each insertion trial used 100000 rows.

### Orders

| Trial | Without index ms | With index ms |
|---|---:|---:|
| 1 | 1429.23 | 1495.39 |
| 2 | 1399.58 | 1550.01 |
| 3 | 1296.60 | 1521.88 |
| 4 | 1331.14 | 1431.16 |
| Average | 1364.14 | 1499.61 |

Observed insertion overhead: approximately 9.93%.

### Payments

| Trial | Without index ms | With index ms |
|---|---:|---:|
| 2 | 918.47 | 1232.89 |
| 3 | 905.02 | 1229.21 |
| 4 | 903.84 | 1215.16 |
| Average | 909.11 | 1225.75 |

Observed insertion overhead: approximately 34.83%.

The first payment trial contained an invalid timing value
of 18446742175.44 ms. Both measurements from that paired
trial were excluded from the summary.

Raw measurements remain available in the original evidence.

These insertion benchmarks measure the additional indexes
from migration 001. The write overhead of all four indexes
combined was not independently measured.

## Application Integration

The backend supports indexed status filtering and exact
order and payment reference searches.

Exact searches use equality predicates instead of
leading-wildcard LIKE patterns.

General text searches remain supported, but are not
claimed to achieve the same exact-index lookup latency.

## Reproducible Scripts

- database/migrations/001_query_performance_indexes.sql
- database/migrations/002_search_indexes.sql
- database/benchmarks/t02_index_queries.sql
- database/benchmarks/t02_search_queries.sql
- database/benchmarks/t02_write_benchmark_precise.sql

Do not rerun CREATE INDEX migrations against a database
where these indexes already exist.

Use an isolated benchmark database for repeated
before-and-after experiments.

## Recorded Evidence

- T02-index-queries-before.txt
- T02-index-queries-after.txt
- T02-index-storage-before.txt
- T02-index-storage-after.txt
- T02-index-build.txt
- T02-write-benchmark-precise.txt
- T02-search-before.txt
- T02-search-after.txt
- T02-search-storage-before.txt
- T02-search-storage-after.txt
- T02-search-index-build.txt
- T02-exact-order-search.png
- T02-exact-payment-search.png
- T02-status-filter-performance.png

## Conclusion

The four indexes substantially improved selective queries
and exact searches on the full dataset.

The improvements come with additional storage consumption
and measurable insertion overhead.

Index selection therefore balances query latency,
storage requirements and write performance.
