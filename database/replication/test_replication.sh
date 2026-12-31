#!/usr/bin/env bash

set -euo pipefail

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

wait_for_gtid() {

    local gtids

    gtids=$(source_mysql -NB -e "
        SELECT @@GLOBAL.gtid_executed;
    ")

    result=$(replica_mysql -NB -e "
        SELECT WAIT_FOR_EXECUTED_GTID_SET(
            '$gtids', 30
        );
    ")

    [[ "$result" == "0" ]]
}

show_status() {

    replica_mysql -e "SHOW REPLICA STATUS\G" |
    grep -E 'Replica_IO_Running:|Replica_SQL_Running:|Seconds_Behind_Source:|Last_IO_Errno:|Last_SQL_Errno:|Auto_Position:'
}

paused=0

cleanup() {
    if [[ "$paused" == "1" ]]; then
        replica_mysql -e "START REPLICA SQL_THREAD;" || true
    fi
}

trap cleanup EXIT

[[ "$(source_mysql -NB -e 'SELECT @@server_id;')" == "101" ]]
[[ "$(replica_mysql -NB -e 'SELECT @@server_id;')" == "103" ]]

echo "=== INITIAL REPLICATION STATUS ==="

show_status

echo
echo "=== NORMAL REPLICATION TEST ==="

source_mysql vendora_shard -e "

CREATE TABLE IF NOT EXISTS replication_probe (
    test_id VARCHAR(64) PRIMARY KEY,
    phase VARCHAR(40) NOT NULL,
    updated_at DATETIME(6) NOT NULL
) ENGINE=InnoDB;

"

test_id="T08-$(date +%s)-$RANDOM"

start=$(date +%s%3N)

source_mysql vendora_shard -e "
    INSERT INTO replication_probe
    VALUES (
        '$test_id',
        'initial',
        NOW(6)
    );
"

wait_for_gtid

end=$(date +%s%3N)

value=$(replica_mysql -NB vendora_shard -e "
    SELECT phase
    FROM replication_probe
    WHERE test_id='$test_id';
")

[[ "$value" == "initial" ]]

echo "Test ID: $test_id"
echo "Replica value: $value"
echo "Observed synchronization time: $((end-start)) ms"
echo "Normal replication: PASS"

echo
echo "=== CONTROLLED REPLICATION LAG TEST ==="

replica_mysql -e "STOP REPLICA SQL_THREAD;"

paused=1

start=$(date +%s%3N)

source_mysql vendora_shard -e "
    UPDATE replication_probe
    SET phase='updated',
        updated_at=NOW(6)
    WHERE test_id='$test_id';
"

echo "Source updated"

sleep 5

echo "=== DURING REPLICATION DELAY ==="

source_value=$(source_mysql -NB vendora_shard -e "
    SELECT phase
    FROM replication_probe
    WHERE test_id='$test_id';
")

replica_value=$(replica_mysql -NB vendora_shard -e "
    SELECT phase
    FROM replication_probe
    WHERE test_id='$test_id';
")

echo "Source value: $source_value"
echo "Replica value: $replica_value"

[[ "$source_value" == "updated" ]]
[[ "$replica_value" == "initial" ]]

show_status

echo "Replication delay verified: PASS"

echo
echo "=== REPLICATION RECOVERY ==="

replica_mysql -e "START REPLICA SQL_THREAD;"

paused=0

wait_for_gtid

end=$(date +%s%3N)

replica_value=$(replica_mysql -NB vendora_shard -e "
    SELECT phase
    FROM replication_probe
    WHERE test_id='$test_id';
")

[[ "$replica_value" == "updated" ]]

echo "Replica recovered value: $replica_value"
echo "Observed delay including controlled pause: $((end-start)) ms"

show_status

echo "Replication recovery: PASS"

echo
echo "=== CATALOG SHA256 INTEGRITY ==="

for table in tenants stores products; do

    source_hash=$(
        source_mysql -NB vendora_shard \
        -e "SELECT * FROM $table ORDER BY id;" |
        sha256sum | awk '{print $1}'
    )

    replica_hash=$(
        replica_mysql -NB vendora_shard \
        -e "SELECT * FROM $table ORDER BY id;" |
        sha256sum | awk '{print $1}'
    )

    echo "Table: $table"
    echo "Source SHA256: $source_hash"
    echo "Replica SHA256: $replica_hash"

    [[ "$source_hash" == "$replica_hash" ]]

    echo "Data integrity: PASS"

done

echo
echo "=== REPLICA WRITE PROTECTION TEST ==="

if output=$(replica_mysql vendora_shard -e "
    UPDATE replication_probe
    SET phase=phase
    WHERE 1=0;
" 2>&1); then

    echo "FAIL: Replica accepted direct write command"
    exit 1

else

    echo "$output"

    grep -q "ERROR 1290" <<< "$output"

    echo "Direct replica writes denied: PASS"

fi

echo
echo "=== FINAL GTID STATUS ==="

source_mysql --table -e "
    SELECT @@GLOBAL.gtid_executed AS source_gtids;
"

replica_mysql --table -e "
    SELECT @@GLOBAL.gtid_executed AS replica_gtids;
"

echo
echo "ALL REPLICATION TESTS PASSED"

