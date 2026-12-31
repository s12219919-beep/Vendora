# Vendora Marketplace Performance Testing

## Environment

- Full database: shopdb_vendora_full
- MySQL: 8.4.11
- Elasticsearch and Kibana: 8.19.26
- WSL: 8 logical CPUs, 7.6 GiB RAM
- Local Node.js backend and Vite production preview
- Redis caching and MySQL monitoring enabled

## Running the Tests

From the repository root:

```bash
python3 database/benchmarks/marketplace_performance_test.py
```

For sustained load:

```bash
python3 database/benchmarks/marketplace_performance_test.py --sustained
```

Seller and administrator credentials are entered interactively.

## Burst Load Results

Each stage executed 130 read-only requests across 13 API endpoints.

| Workers | Requests | Avg ms | P50 ms | P95 ms | P99 ms | Req/s | Error rate |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 130 | 12.64 | 4.40 | 32.27 | 56.33 | 78.76 | 0% |
| 5 | 130 | 15.18 | 8.79 | 44.15 | 48.72 | 319.23 | 0% |
| 10 | 130 | 22.98 | 18.58 | 62.63 | 74.65 | 407.19 | 0% |
| 20 | 130 | 42.12 | 38.59 | 74.36 | 106.51 | 420.24 | 0% |

All 520 measured requests succeeded.

## Sustained Load Results

- Concurrent workers: 20
- Think time: 0.5 seconds
- Measured duration: 60.47 seconds
- Total requests: 2360
- Successful requests: 2360
- Failed requests: 0
- Throughput: 39.03 requests/sec
- Average latency: 8.60 ms
- P50: 4.41 ms
- P95: 28.16 ms
- P99: 41.26 ms
- Maximum latency: 80.91 ms

Combined measured API requests: 2880.
All requests succeeded.

## Database Monitoring

Observed during the performance testing period:

- Current MySQL connections: 11
- Connection utilization: 3.667%
- Cumulative buffer pool hit ratio: 99.881%
- Observed queries per second peak: approximately 79
- Current lock waits: 0
- Recorded deadlocks: 0

## Frontend Performance

The Vite production build was tested with Chrome DevTools
using the local preview server, without network throttling.

| Metric | Cold | Warm |
| --- | ---: | ---: |
| Requests | 12 | 12 |
| Transferred | 2.8 MB | 905 B |
| Network finish | 664 ms | 539 ms |
| Products API | 11 ms | 14 ms |

Warm DOMContentLoaded: 90 ms.
Warm load event: 123 ms.

Browser caching substantially reduced transferred data.
The category image atlas accounts for most cold-load bytes.

## Limitations

- Tests were performed locally rather than on a deployed server.
- API measurements were collected after cache warm-up.
- Workers share authenticated test accounts.
- Only read-only API requests were measured under load.
- Burst throughput does not represent sustained maximum capacity.
- The sustained test includes simulated user think time.
- Frontend measurements are individual observations with
  different DevTools viewport widths, not controlled averages.
- Database monitoring uses periodic server-wide samples.


## Store Browsing and Store-Specific Search

Tested through the production frontend build using Chrome DevTools
and the full shopdb_vendora_full database.

| Operation | API response time | HTTP status | Result |
|---|---:|---:|---|
| Browse store 200 | 16 ms | 200 | PASS |
| Search SKU-200-00033 within store 200 | 103 ms | 200 | PASS |
| Clear search while retaining store | 18 ms | 200 | PASS |
| Return to all stores | 20 ms | 200 | PASS |

- Store browsing returned 32 active products.
- Store-specific SKU search returned the expected product.
- Network inspection confirmed that both search and store_id
  parameters were sent to the backend.
- Clearing the store filter restored the general catalog.
- All measured API response times were below the required limits.

