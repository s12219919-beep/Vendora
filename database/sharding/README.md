# Vendora Horizontal Database Sharding

## Overview

Vendora implements a read-only sharded catalog using two
independent MySQL 8.4.13 Docker instances.

The original full marketplace database remains unchanged.

## Shard Key

The shard key is tenant_id.

Routing formula:

    shard_id = tenant_id % 2

This keeps stores and products belonging to the same
tenant on the same physical database instance.

## Architecture

- Original MySQL: port 3306
- Shard 0: port 3307, server ID 101
- Shard 1: port 3308, server ID 102
- Node.js shard router with independent connection pools
- GTID and binary logging enabled
- Dedicated read-only database account

## Observed Data Distribution

| Table | Shard 0 | Shard 1 | Total |
|---|---:|---:|---:|
| Tenants | 90 | 91 | 181 |
| Stores | 100 | 101 | 201 |
| Products | 29113 | 30890 | 60003 |

Product distribution:
- Shard 0: 48.52%
- Shard 1: 51.48%

## Setup

Run commands from the repository root.

Create private credentials outside the repository:

    mkdir -p "$HOME/.config/vendora-sharding"
    umask 077

    printf 'MYSQL_ROOT_PASSWORD=%s\n' "$(openssl rand -hex 32)" \
      > "$HOME/.config/vendora-sharding/mysql.env"

    printf 'SHARD_DB_PASSWORD=%s\n' "$(openssl rand -hex 32)" \
      > "$HOME/.config/vendora-sharding/router.env"

Generate these credentials only during initial setup.
Do not overwrite credentials for existing containers.

Start the shards:

    sudo docker compose \
      -f database/sharding/docker-compose.yml \
      --env-file "$HOME/.config/vendora-sharding/mysql.env" \
      up -d --wait

Seed and verify:

    sudo -v
    bash database/sharding/seed_shards.sh
    bash database/sharding/verify_shards.sh
    bash database/sharding/setup_router_user.sh
    bash database/sharding/verify_router_permissions.sh

The seed script requires empty shard databases.
Pause source catalog writes during migration and verification.

## Backend Integration

From the backend directory:

    set -a
    source "$HOME/.config/vendora-sharding/router.env"
    set +a
    export SHARDING_ENABLED=true

    DOTENV_CONFIG_PATH=.env.full node -r dotenv/config server.js

## API Endpoints

- GET /api/seller/sharding/catalog
- GET /api/seller/sharding/catalog/:id
- GET /api/admin/sharding/catalog-summary

Seller routing uses the authenticated tenant and store IDs.
Users cannot override the tenant, store or shard scope.

The admin summary executes parallel queries on both shards
and aggregates the results in the application layer.

## Integration Tests

    sudo -v
    python3 database/benchmarks/sharding_test.py

Validated:

- Routing to both physical MySQL instances.
- SHA-256 matching for all six table copies.
- Zero incorrectly routed products.
- Cross-shard isolation.
- Same-shard tenant isolation.
- Scope override rejection with HTTP 403.
- Unauthorized requests rejected with HTTP 401.
- Foreign products hidden with HTTP 404.
- Cross-shard totals matching the source database.

## Observed Performance

| Operation | Response time |
|---|---:|
| Shard 0 seller catalog | 51.77 ms |
| Shard 1 seller catalog | 30.81 ms |
| Shard 0 product details | 6.21 ms |
| Shard 1 product details | 5.17 ms |
| Cross-shard global summary | 18.74 ms |

Results were measured in a local WSL environment.

## Scope and Limitations

This implementation demonstrates physical horizontal
sharding of the complete product catalog.

Orders, payments, customers and checkout transactions
remain in the original full MySQL database.

The shard data is a verified snapshot without continuous
synchronization from the original database.

Sharded catalog reads are exposed through dedicated
authenticated endpoints.

Production deployment would require secure transport,
ongoing data synchronization, coordinated writes,
resilience testing and operational monitoring.


## TLS Connection Update

Before starting the backend with sharding enabled,
export the public MySQL CA certificates:

    sudo -v
    bash database/sharding/export_router_certs.sh

The router uses encrypted MySQL connections and
per-instance CA certificates.

Optional automatic read failover is available for
Shard 0 using the MySQL replica on port 3309.

See database/replication/README.md for the complete
replication and failover setup.

