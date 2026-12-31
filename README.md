# Vendora Marketplace

Vendora is a multi-tenant e-commerce marketplace developed
for the DB102 Advanced Database course.

The project demonstrates database design, query optimization,
indexing, transactional consistency, concurrency control,
monitoring and distributed database techniques on a large
marketplace dataset.

## Marketplace Features

### Customer

- Product catalog and category filtering
- Store-specific browsing
- Exact, prefix and fuzzy product search
- Product details
- Customer registration and authentication
- Shopping cart
- Transactional checkout
- Simulated payments
- Order history

### Seller

- Seller authentication
- Store management
- Product and inventory management
- Order management
- Store-specific sales analytics
- Tenant and store isolation

### Administrator

- Administrator authentication
- Marketplace statistics
- Customer, seller and store management
- Product, order and payment listings
- Indexed exact searches
- Cached dashboard statistics
- Cross-shard catalog summaries

## Technology Stack

| Technology | Tested version |
|---|---|
| Node.js | 24.24.0 |
| npm | 11.21.3 |
| React | 19.3.1 |
| Vite | 8.4.2 |
| Express | 5.3.0 |
| MySQL | 8.4.11 |
| Redis | 7.0.15 |
| Elasticsearch | 8.19.26 |
| Kibana | 8.19.26 |
| Python | 3.12.3 |
| Shard and replica MySQL | 8.4.13 |
| Docker Compose | 2.40.3 |

## System Architecture

```mermaid
flowchart TD
    UI[React Marketplace] --> API[Node.js Express API]
    API --> DB[(Main MySQL Database)]
    API --> REDIS[(Redis)]
    API --> ES[(Elasticsearch)]
    ES --> KIBANA[Kibana]
    DB --> COLLECTOR[MySQL Metrics Collector]
    COLLECTOR --> ES
    API --> ROUTER[Shard Router]
    ROUTER --> S0[(Shard 0)]
    ROUTER --> S1[(Shard 1)]
    S0 --> REPLICA[(Shard 0 Replica)]
    ROUTER -. Read Failover .-> REPLICA
```

The main MySQL database remains the source of truth for
marketplace transactions.

Redis supports sessions, shopping carts and administrative
data caching.

Elasticsearch supports product search and monitoring data.

The optional distributed database implementation provides
tenant-based catalog sharding and read failover.

## Dataset

The application was tested using shopdb_vendora_full.

Exact row counts recorded on December 31, 2026:

| Table | Rows |
|---|---:|
| tenants | 181 |
| stores | 201 |
| products | 60003 |
| customers | 1500008 |
| orders | 6000007 |
| order_items | 14395929 |
| payments | 5975943 |
| events | 43999992 |
| Total | 71932264 |

The eight main dataset tables contained approximately
71.9 million records at the measurement snapshot.

The application also contains supporting account and
checkout tables.

The database uses 13 InnoDB tables with primary keys,
unique constraints and foreign key relationships.

## Repository Structure

```text
Vendora/
  backend/
    config/
    controllers/
    middleware/
    routes/
    scripts/
    services/
    tests/
    server.js
    .env.example

  frontend/
    src/
    public/
    package.json

  database/
    schema.sql
    migrations/
    benchmarks/
    monitoring/
    sharding/
    replication/
```

## Installation

### 1. Prerequisites

Install Node.js, npm, MySQL, Redis, Python 3 and Docker.

The project was developed and tested using Linux
and Windows Subsystem for Linux (WSL).

Clone the repository:

```bash
git clone https://github.com/s12219919-beep/Vendora.git
cd Vendora
```

### 2. Database Setup

For a fresh local environment, create an empty database:

```bash
sudo mysql -e "CREATE DATABASE shopdb_vendora_full CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;"
```

Import the base schema:

```bash
sudo mysql shopdb_vendora_full < database/schema.sql
```

Provision the full dataset using the project's dataset
generation or database restoration procedure before
running full-scale benchmarks.

The schema file alone does not recreate the full dataset
or all demonstration accounts.

Provision a dedicated application database account with
the privileges required for marketplace operations.

Apply the performance migrations once to a fresh schema
that does not already contain these indexes:

```bash
sudo mysql shopdb_vendora_full < database/migrations/001_query_performance_indexes.sql

sudo mysql shopdb_vendora_full < database/migrations/002_search_indexes.sql
```

Skip these migrations if the indexes are already present
in a restored database.

Do not import the base schema over an existing marketplace
database.

### 3. Backend Configuration

```bash
cd backend
npm ci

cp -n .env.example .env.full
```

Configure the following variables in .env.full:

| Variable | Configuration |
|---|---|
| PORT | 5000 |
| DB_HOST | 127.0.0.1 |
| DB_PORT | 3306 |
| DB_USER | Dedicated application database user |
| DB_PASSWORD | Private database password |
| DB_NAME | shopdb_vendora_full |
| JWT_SECRET | Private randomly generated secret |
| REDIS_URL | redis://127.0.0.1:6379 |
| ELASTICSEARCH_URL | http://127.0.0.1:9200 |
| ELASTICSEARCH_PRODUCTS_INDEX | vendora-products-full |
| PAYMENT_SIMULATION_MODE | Configure according to the environment template |

For API monitoring, also configure:

```text
ELASTICSEARCH_LOGS_INDEX=vendora-api-logs-full
```

Never commit real passwords, JWT secrets, environment
files, private keys or other credentials.

Demo login accounts must be provisioned separately when
setting up a fresh database.

### 4. Redis and Elasticsearch

Start the local Redis service and the configured
Elasticsearch and Kibana instances.

Verify service availability:

```bash
redis-cli ping
curl -s http://localhost:9200
```

The local Elasticsearch and Kibana instances were
configured for development and testing.

Production authentication and TLS configurations are
required before exposing these services publicly.

Index the product catalog using the product indexing script
from the backend directory.

Review the script before execution and use the intended
development index:

```bash
DOTENV_CONFIG_PATH=.env.full node -r dotenv/config scripts/indexProducts.js
```

### 5. Start Backend

From the backend directory:

```bash
DOTENV_CONFIG_PATH=.env.full node -r dotenv/config server.js
```

Backend URL:

http://localhost:5000

Verify database connectivity:

```bash
curl http://localhost:5000/api/test-db
```

### 6. Start Frontend

Open another terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open:

http://localhost:5173

To create and test the production frontend build:

```bash
npm run build
npm run preview -- --host 127.0.0.1
```

Preview URL:

http://127.0.0.1:4173

The Vite development configuration proxies API requests
to the backend on port 5000.

## Database Objectives

| Topic | Implementation |
|---|---|
| Query Processing | Performance Schema, ten expensive queries, EXPLAIN ANALYZE and join optimization |
| Indexing | Covering and composite indexes, exact searches, storage and write overhead benchmarks |
| Database Design | Multi-tenant schema and approximately 71.9 million records |
| Transactions | Atomic checkout, inventory consistency and idempotent requests |
| Concurrency | Row locking, deadlock testing, deterministic lock ordering and retries |
| Monitoring | MySQL metrics collector, Kibana dashboards and alert validation |

Additional team database deliverables cover partitioning,
backup, recovery, release management and database security.

## Query Processing and Indexing Results

| Operation | Before | After |
|---|---:|---:|
| Orders listing query | 47398 ms | 11.1 ms |
| Products listing query | 203 ms | 0.263 ms |
| Pending orders count | 6663 ms | 34.6 ms |
| Exact order search | 5542 ms | 0.0232 ms |
| Exact payment search | 2357 ms | 0.0134 ms |

The four added performance indexes consumed approximately
677.21 MB of additional index storage.

Detailed measurements and limitations:

- [T01 Query Processing](database/benchmarks/T01_QUERY_PROCESSING.md)
- [T02 Indexing](database/benchmarks/T02_INDEXING.md)

## Marketplace Performance

Observed local API measurements using the full dataset:

| Operation | Response time |
|---|---:|
| Browse selected store | 16 ms |
| Store-specific SKU search | 103 ms |
| Restore general catalog | 20 ms |
| Create checkout order | 540 ms |
| Simulated payment | 42 ms |
| Order history request | 15 ms |
| Cached admin statistics average | 7.63 ms |

Checkout and payment measurements represent separate API
requests rather than a complete end-to-end browser duration.

The cached dashboard meets the interactive response target.
The measured cold-cache request exceeded two seconds.

## Load Testing

The concurrent API benchmark used 13 read endpoints at
1, 5, 10 and 20 concurrent workers.

- Total requests: 520
- Successful requests: 520
- Failed requests: 0
- Maximum tested burst throughput: 420.24 requests/second
- P95 with 20 workers: 74.36 ms

The sustained test used 20 workers with a 0.5-second
think time over approximately 60 seconds.

- Total requests: 2360
- Successful requests: 2360
- Failed requests: 0
- Average response: 8.6 ms
- P95: 28.16 ms
- P99: 41.26 ms
- Throughput: 39.03 requests/second

These are local, controlled read workload measurements,
not production capacity guarantees.

See [Marketplace Performance](database/benchmarks/MARKETPLACE_PERFORMANCE.md).

## Bonus Components

### Elasticsearch

- Exact SKU search
- Prefix search
- Fuzzy search
- Store-specific filtering
- MySQL fallback
- Product synchronization

### Kibana and MySQL Monitoring

- API request and response time monitoring
- HTTP status distribution
- MySQL connection utilization
- Buffer pool hit ratio
- Slow queries
- Deadlocks and lock waits
- Alert activation and recovery tests

See [Monitoring Setup](database/monitoring/README.md).

### Horizontal Sharding

Tenant-based routing using:

```text
shard_id = tenant_id % 2
```

| Table | Shard 0 | Shard 1 |
|---|---:|---:|
| Tenants | 90 | 91 |
| Stores | 100 | 101 |
| Products | 29113 | 30890 |

The catalog is distributed across two physical MySQL
instances with authenticated read-only routing.

See [Sharding Setup](database/sharding/README.md).

### Replication and Read High Availability

- GTID-based replication
- Read-only replica
- TLS-encrypted connections
- Replication lag testing
- Automatic Shard 0 read failover
- Automatic return to source

| Operation | Observed time |
|---|---:|
| Normal replication synchronization | 239 ms |
| Controlled delay and recovery | 5575 ms |
| Replica API request during source failure | 22.05 ms |
| API request after return to source | 50.69 ms |

See [Replication Setup](database/replication/README.md).

## Local Service Ports

| Service | Port |
|---|---:|
| Frontend development | 5173 |
| Frontend preview | 4173 |
| Backend API | 5000 |
| Main MySQL | 3306 |
| Redis | 6379 |
| Elasticsearch | 9200 |
| Kibana | 5601 |
| Shard 0 | 3307 |
| Shard 1 | 3308 |
| Shard 0 Replica | 3309 |

## Integration and Benchmark Tests

Run from the repository root after starting the required
services and provisioning the test accounts and fixtures.

Performance tests:

```bash
python3 database/benchmarks/marketplace_performance_test.py

python3 database/benchmarks/marketplace_performance_test.py --sustained
```

Seller isolation:

```bash
python3 database/benchmarks/seller_sales_isolation_test.py
```

Concurrency and checkout tests:

```bash
python3 database/benchmarks/t04_checkout_test.py

python3 database/benchmarks/t05_concurrent_checkout.py
```

Sharding tests:

```bash
sudo -v
python3 database/benchmarks/sharding_test.py
```

Replication tests:

```bash
sudo -v
bash database/replication/test_replication.sh
python3 database/benchmarks/replication_failover_test.py
```

Some tests create fixtures, modify test data, pause
replication or stop Docker containers.

Review the relevant scripts and run them only against
the intended development or isolated benchmark environment.

The backend package does not currently define an automated
npm test suite; the integration and benchmark scripts
provide the implemented test entry points.

## Security and Consistency

- Role-based authentication
- Tenant and store scope validation
- Parameterized SQL queries
- Transactional checkout
- Idempotent checkout requests
- Deadlock retry handling
- Read-only shard router account
- Restricted monitoring account
- Replica write protection
- Private environment configuration

## Scope and Limitations

Distributed database tests cover the read-only catalog.

The original marketplace database remains responsible
for orders, payments, customer data and inventory writes.

Shard catalog data is a verified snapshot and is not
continuously synchronized from the main database.

Asynchronous replicas can return stale data during failover.

Writable-primary promotion and full transactional database
high availability are not implemented.

Payments are simulated rather than processed by a real
payment provider.

Monitoring alerts are displayed inside Kibana without
external notification connectors.

The recorded benchmarks describe a local academic
development environment.

## Team Responsibilities

### Jana

Marketplace application, query processing, indexing,
transactions, concurrency, monitoring, performance testing,
Elasticsearch, Kibana, sharding and replication demonstrations.

### Fatima

Database design and dataset preparation, partitioning,
backup, recovery, release management, database privileges,
ERD and final database documentation.

## Academic Purpose

Vendora was developed as an academic project for DB102
Advanced Database Systems.
