#!/usr/bin/env bash

set -euo pipefail

source "$HOME/.config/vendora-sharding/replica.env"
source "$HOME/.config/vendora-sharding/router.env"

[[ "$REPLICATION_PASSWORD" =~ ^[a-f0-9]{32}$ ]]
[[ "$SHARD_DB_PASSWORD" =~ ^[a-f0-9]{64}$ ]]

source_mysql() {
    sudo -n docker exec -i vendora-shard-0 sh -c \
        'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$@"' \
        sh "$@"
}

replica_mysql() {
    sudo -n docker exec -i vendora-replica-0 sh -c \
        'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$@"' \
        sh "$@"
}

echo "=== SAFETY CHECKS ==="

source_id=$(source_mysql -NB -e "SELECT @@server_id;")
replica_id=$(replica_mysql -NB -e "SELECT @@server_id;")

[[ "$source_id" == "101" ]]
[[ "$replica_id" == "103" ]]

existing_databases=$(replica_mysql -NB -e "
    SELECT COUNT(*)
    FROM information_schema.schemata
    WHERE schema_name NOT IN (
        'mysql',
        'sys',
        'information_schema',
        'performance_schema'
    );
")

[[ "$existing_databases" == "0" ]]

existing_replication=$(replica_mysql -e "SHOW REPLICA STATUS\G")
[[ -z "$existing_replication" ]]

echo "Source and fresh replica verified: PASS"

echo "Initial replica GTID history:"

replica_mysql --table -e "
    SELECT @@GLOBAL.gtid_executed;
"

echo "=== CREATING REPLICATION ACCOUNT ==="

source_mysql --table <<SQL

CREATE USER IF NOT EXISTS 'vendora_repl'@'%'
IDENTIFIED BY '$REPLICATION_PASSWORD'
REQUIRE SSL;

ALTER USER 'vendora_repl'@'%'
IDENTIFIED BY '$REPLICATION_PASSWORD'
REQUIRE SSL;

GRANT REPLICATION SLAVE ON *.*
TO 'vendora_repl'@'%';

SHOW GRANTS FOR 'vendora_repl'@'%';

SQL

echo "=== INITIALIZING FRESH REPLICA GTID HISTORY ==="

replica_mysql -e "
    RESET BINARY LOGS AND GTIDS;
"

echo "Fresh replica initialized: PASS"

echo "=== COPYING SOURCE CATALOG SNAPSHOT ==="

sudo -n docker exec vendora-shard-0 sh -c \
    'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot \
        --single-transaction \
        --set-gtid-purged=ON \
        --no-tablespaces \
        --databases vendora_shard' |
    replica_mysql

echo "Catalog snapshot copied: PASS"

echo "=== CONFIGURING REPLICA READ ACCOUNT ==="

replica_mysql <<SQL

SET SESSION sql_log_bin = 0;

CREATE USER IF NOT EXISTS 'vendora_catalog'@'%'
IDENTIFIED BY '$SHARD_DB_PASSWORD';

GRANT SELECT ON vendora_shard.tenants
TO 'vendora_catalog'@'%';

GRANT SELECT ON vendora_shard.stores
TO 'vendora_catalog'@'%';

GRANT SELECT ON vendora_shard.products
TO 'vendora_catalog'@'%';

SQL

echo "Replica read-only account created: PASS"

echo "=== CONFIGURING GTID REPLICATION ==="

replica_mysql <<SQL

CHANGE REPLICATION SOURCE TO
    SOURCE_HOST = 'vendora-shard-0',
    SOURCE_PORT = 3306,
    SOURCE_USER = 'vendora_repl',
    SOURCE_PASSWORD = '$REPLICATION_PASSWORD',
    SOURCE_AUTO_POSITION = 1,
    SOURCE_SSL = 1,
    SOURCE_CONNECT_RETRY = 3;

START REPLICA;

SET PERSIST read_only = ON;
SET PERSIST super_read_only = ON;

SQL

echo "=== WAITING FOR REPLICATION THREADS ==="

ready=0

for attempt in $(seq 1 30); do

    status=$(replica_mysql -e "SHOW REPLICA STATUS\G")

    if grep -q "Replica_IO_Running: Yes" <<< "$status" &&
       grep -q "Replica_SQL_Running: Yes" <<< "$status"; then

        ready=1
        break

    fi

    sleep 1

done

if [[ "$ready" != "1" ]]; then

    echo "Replication threads failed to become ready"
    replica_mysql -e "SHOW REPLICA STATUS\G"

    exit 1

fi

echo "Replication IO thread: PASS"
echo "Replication SQL thread: PASS"

source_gtids=$(source_mysql -NB -e "
    SELECT @@GLOBAL.gtid_executed;
")

wait_result=$(replica_mysql -NB -e "
    SELECT WAIT_FOR_EXECUTED_GTID_SET(
        '$source_gtids', 30
    );
")

[[ "$wait_result" == "0" ]]

echo "Source GTID synchronization: PASS"

echo "=== REPLICA STATUS ==="

replica_mysql -e "SHOW REPLICA STATUS\G"

echo "=== REPLICA ROW COUNTS ==="

replica_mysql --table vendora_shard -e "
    SELECT 'tenants' AS table_name, COUNT(*) AS rows_count
    FROM tenants
    UNION ALL
    SELECT 'stores', COUNT(*) FROM stores
    UNION ALL
    SELECT 'products', COUNT(*) FROM products;
"

echo "=== REPLICA WRITE PROTECTION ==="

replica_mysql --table -e "
    SELECT
        @@GLOBAL.read_only AS read_only,
        @@GLOBAL.super_read_only AS super_read_only;
"

echo "GTID REPLICATION SETUP COMPLETED SUCCESSFULLY"

