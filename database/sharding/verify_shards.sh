#!/usr/bin/env bash

set -euo pipefail

for shard in 0 1; do

    container="vendora-shard-$shard"

    echo
    echo "=== VERIFYING SHARD $shard ==="

    for table in tenants stores products; do

        column="tenant_id"

        if [ "$table" = "tenants" ]; then
            column="id"
        fi

        source_hash=$(
            sudo -n mysql \
                --default-character-set=utf8mb4 -NB \
                shopdb_vendora_full \
                -e "SELECT * FROM $table
                    WHERE MOD($column,2)=$shard
                    ORDER BY id;" |
                sha256sum | awk '{print $1}'
        )

        target_hash=$(
            sudo -n docker exec "$container" sh -c \
            'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql --default-character-set=utf8mb4 -uroot -NB vendora_shard -e "$1"' \
            sh "SELECT * FROM $table ORDER BY id;" |
            sha256sum | awk '{print $1}'
        )

        echo "Table: $table"
        echo "Source SHA256: $source_hash"
        echo "Target SHA256: $target_hash"

        if [ "$source_hash" != "$target_hash" ]; then
            echo "VERIFICATION FAILED"
            exit 1
        fi

        echo "Data integrity: PASS"

    done

    echo "=== TENANT DISTRIBUTION ==="

    sudo -n docker exec "$container" sh -c \
    'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot --table vendora_shard -e "$1"' \
    sh "
        SELECT
            COUNT(*) AS total_products,
            COALESCE(SUM(
                MOD(tenant_id,2) <> $shard
            ),0) AS wrong_shard_products
        FROM products;
    "

done

echo
echo "ALL SHARD DATA INTEGRITY TESTS PASSED"

