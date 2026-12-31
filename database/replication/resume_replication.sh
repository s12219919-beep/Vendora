#!/usr/bin/env bash

set -euo pipefail

source "$HOME/.config/vendora-sharding/replica.env"

[[ "$REPLICATION_PASSWORD" =~ ^[a-f0-9]{32}$ ]]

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

echo "=== VERIFYING EXISTING SNAPSHOT ==="

[[ "$(source_mysql -NB -e 'SELECT @@server_id;')" == "101" ]]
[[ "$(replica_mysql -NB -e 'SELECT @@server_id;')" == "103" ]]

source_count=$(source_mysql -NB vendora_shard -e "
    SELECT COUNT(*) FROM products;
")

replica_count=$(replica_mysql -NB vendora_shard -e "
    SELECT COUNT(*) FROM products;
")

[[ "$source_count" == "$replica_count" ]]

echo "Source products: $source_count"
echo "Replica products: $replica_count"
echo "Snapshot verification: PASS"

existing_status=$(replica_mysql -e "SHOW REPLICA STATUS\G")

if [[ -n "$existing_status" ]]; then
    echo "Replication channel already exists. Stopping."
    exit 1
fi

echo "=== CORRECTING REPLICATION CREDENTIAL ==="

source_mysql <<SQL

SET SESSION sql_log_bin = 0;

ALTER USER 'vendora_repl'@'%'
IDENTIFIED BY '$REPLICATION_PASSWORD'
REQUIRE SSL;

SQL

echo "Replication credential updated successfully"

echo "=== STARTING GTID REPLICATION ==="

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

    echo "Replication threads failed"
    replica_mysql -e "SHOW REPLICA STATUS\G"

    exit 1

fi

source_gtids=$(source_mysql -NB -e "
    SELECT @@GLOBAL.gtid_executed;
")

wait_result=$(replica_mysql -NB -e "
    SELECT WAIT_FOR_EXECUTED_GTID_SET(
        '$source_gtids', 30
    );
")

[[ "$wait_result" == "0" ]]

echo "GTID synchronization: PASS"

echo "=== FINAL REPLICATION STATUS ==="

replica_mysql -e "SHOW REPLICA STATUS\G"

echo "=== REPLICA PROTECTION ==="

replica_mysql --table -e "
    SELECT
        @@GLOBAL.read_only AS read_only,
        @@GLOBAL.super_read_only AS super_read_only;
"

echo "GTID REPLICATION COMPLETED SUCCESSFULLY"

