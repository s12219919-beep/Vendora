# T01 - Query Processing and Optimization

## Environment

- Database: shopdb_vendora_full
- MySQL: 8.4.11
- Storage engine: InnoDB
- Backend: Node.js and Express
- Cache: Redis
- Benchmarks executed against the full marketplace dataset.

## Methodology

MySQL Performance Schema was used to capture statement
execution statistics before and after the application workload.

The ten most expensive statement digests were ranked by
cumulative execution time rather than individual latency.

Execution counts, total execution time, average latency,
rows examined and rows returned were recorded.

Each of the ten queries was subsequently analyzed using
EXPLAIN ANALYZE on the full database.

## Baseline Workload

| Query | Executions | Total seconds | Average ms | Rows examined |
|---|---:|---:|---:|---:|
| Q01 Orders List | 2 | 86.135 | 43067.558 | 15000442 |
| Q02 Orders Count with JOIN | 2 | 80.615 | 40307.406 | 15000402 |
| Q03 Order Status Statistics | 3 | 18.019 | 6006.243 | 18000000 |
| Q04 Revenue by Currency | 3 | 14.134 | 4711.289 | 17927850 |
| Q05 Payment Statistics | 3 | 12.085 | 4028.187 | 17927820 |
| Q06 Payments Count with JOIN | 1 | 9.198 | 9197.687 | 11951880 |
| Q07 Customers Count | 3 | 6.716 | 2238.525 | 0 |
| Q08 Orders Count | 3 | 3.356 | 1118.823 | 0 |
| Q09 Products Count with JOIN | 1 | 0.138 | 137.638 | 60201 |
| Q10 Products List | 1 | 0.135 | 135.192 | 60221 |

Rows examined are cumulative Performance Schema measurements.
A reported value of zero for COUNT queries does not imply
that no index or storage work was performed.

## EXPLAIN ANALYZE and Root Causes

| Query | Baseline execution ms | Root cause |
|---|---:|---|
| Q01 | 47398 | Store-first join order, six million joined rows and sorting |
| Q02 | 33798 | Nested loop joins over millions of customers and orders |
| Q03 | 3362 | Full orders table scan and temporary aggregation |
| Q04 | 4018 | Full payments scan, filtering, grouping and sorting |
| Q05 | 2742 | Full payments table scan for conditional aggregation |
| Q06 | 13423 | Approximately 5.98 million repeated order lookups |
| Q07 | 1651 | Exact count over a large customers table |
| Q08 | 2291 | Exact count over six million orders |
| Q09 | 54.1 | Product scan and repeated store lookups |
| Q10 | 203 | Store-first join order and sorting approximately 60000 products |

Performance Schema averages and EXPLAIN ANALYZE execution
times were collected separately and are not interchangeable.

## Optimization Strategy

### Q01 and Q10 - Join Order Optimization

STRAIGHT_JOIN was used for unfiltered administrative listings.

MySQL scans the primary key in reverse order and performs
indexed lookups into the related tables. The LIMIT can be
satisfied without joining and sorting the entire dataset.

Tenant and store matching conditions remain unchanged.

| Query | Before ms | After ms | Approximate speedup |
|---|---:|---:|---:|
| Q01 | 47398 | 11.1 | 4270x |
| Q10 | 203 | 0.263 | 772x |

Both optimized execution plans returned the requested 20 rows.

### Q02 and Q06 - Cached Pagination Counts

Expensive joined counts were replaced on the normal listing
request path by grouped counts stored in Redis.

The original tenant-safe joins are retained during refresh.

Search-specific counts bypass the cache when necessary.

This improves repeated request latency, but the underlying
joined aggregation still has a cost during cache refresh.

### Q03 - Order Statistics

Added idx_vendora_orders_status on orders(status).

The optimized query uses a covering index and grouped
aggregation.

Observed execution time decreased from 3362 ms to 2769 ms.

### Q04 and Q05 - Combined Payment Statistics

Added idx_vendora_payments_status_currency_amount on
payments(status, currency, amount).

Revenue, payment status counts and total payment counts
are derived from a combined grouped query.

The combined query executed in 2662 ms using a covering
index scan.

This is a combined workload measurement, not an independent
post-optimization measurement for each original query.

### Q07 - Customer Count

The exact customer count remains part of dashboard generation.
Its result is cached to avoid repeating the count on every
dashboard request.

### Q08 - Order Count

The dashboard derives the total order count from the grouped
order status results, eliminating an additional COUNT query.

### Q09 - Product Count

The joined product count remains in the administrative product
listing to preserve tenant matching and pagination accuracy.

The baseline EXPLAIN ANALYZE time was 54.1 ms.
No independent post-optimization speedup is claimed.

## Redis Cache

Implemented in backend/services/adminCacheService.js.

Features:

- Cache keys separated by database name.
- Fresh and stale cache periods.
- Background refresh of stale entries.
- In-process deduplication of concurrent refresh requests.
- Cache prewarming.
- Database fallback when Redis is unavailable.
- X-Cache, X-Count-Cache and X-Data-As-Of response headers.

| Cache | Fresh period | Retention |
|---|---:|---:|
| Dashboard | 60 seconds | 600 seconds |
| Order counts | 300 seconds | 1800 seconds |
| Payment counts | 300 seconds | 1800 seconds |

Cached statistics may temporarily lag behind database updates.

## Dashboard API Benchmark

| Request | Cache status | Response ms |
|---|---|---:|
| 1 | MISS | 2707.04 |
| 2 | HIT | 5.40 |
| 3 | HIT | 9.18 |
| 4 | HIT | 8.32 |

All requests returned HTTP 200.

Average cache-hit latency: 7.63 ms.

The cached dashboard was approximately 355 times faster
than the measured cache-miss request.

The cold cache request exceeded two seconds. Prewarming
and background refresh were implemented to improve the
normal interactive request path.

## Implementation Files

- database/benchmarks/t01_explain_before.sql
- database/benchmarks/t01_join_order_optimized.sql
- database/migrations/001_query_performance_indexes.sql
- backend/controllers/adminController.js
- backend/services/adminCacheService.js

## Recorded Evidence

- T01-performance-schema.txt
- T01-top10-before.txt
- T01-explain-analyze-before.txt
- T01-join-order-optimized.txt
- T02-dashboard-queries-optimized.txt
- T02-dashboard-cache-performance.txt
- T02-cache-prewarming.txt
- T02-dashboard-data-freshness.png

## Conclusion

All ten baseline queries were ranked and analyzed.

The main optimizations include join order control,
covering indexes, removal of redundant queries,
combined aggregations and Redis caching.

Measured results demonstrate substantial improvements
in listing and cached dashboard performance.
