#!/usr/bin/env bash

set -euo pipefail

SOURCE_DB="shopdb_vendora_full"
TARGET_DB="vendora_shard"

COMMON=(
    --default-character-set=utf8mb4
    --single-transaction
    --skip-lock-tables
    --no-tablespaces
    --set-gtid-purged=OFF
    --skip-triggers
    --skip-add-locks
    --skip-disable-keys
)

target_mysql() {
    local container="$1"
    shift

    sudo -n docker exec -i "$container" sh -c \
        'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql --default-character-set=utf8mb4 -uroot "$@"' \
        sh "$@"
}

echo "=== VENDORA SHARDING DATA MIGRATION ==="
date

for shard in 0 1; do

    container="vendora-shard-$shard"

    tables=$(target_mysql "$container" -NB -e "
        SELECT COUNT(*)
        FROM information_schema.tables
        WHERE table_schema='$TARGET_DB';
    ")

    if [ "$tables" != "0" ]; then
        echo "ERROR: $container is not empty."
        echo "Stopping to prevent accidental overwrite."
        exit 1
    fi

done

for shard in 0 1; do

    container="vendora-shard-$shard"

    echo
    echo "=== PREPARING SHARD $shard ==="

    sudo -n mysqldump "${COMMON[@]}" \
        --no-data \
        --skip-add-drop-table \
        "$SOURCE_DB" tenants stores products |
        target_mysql "$container" "$TARGET_DB"

    echo "Schema copied successfully"

    for table in tenants stores products; do

        column="tenant_id"

        if [ "$table" = "tenants" ]; then
            column="id"
        fi

        echo "Copying $table to shard $shard..."

        sudo -n mysqldump "${COMMON[@]}" \
            --no-create-info \
            --where="MOD($column, 2) = $shard" \
            "$SOURCE_DB" "$table" |
            target_mysql "$container" "$TARGET_DB"

        echo "$table: SUCCESS"

    done

    echo "=== SHARD $shard ROW COUNTS ==="

    target_mysql "$container" --table "$TARGET_DB" -e "
        SELECT 'tenants' AS table_name, COUNT(*) AS rows_count
        FROM tenants
        UNION ALL
        SELECT 'stores', COUNT(*) FROM stores
        UNION ALL
        SELECT 'products', COUNT(*) FROM products;
    "

done

echo
echo "ALL SHARD DATA MIGRATIONS COMPLETED"
date

