#!/usr/bin/env bash

set -euo pipefail

source "$HOME/.config/vendora-sharding/router.env"

for port in 3307 3308; do

    echo "=== READ-ONLY SECURITY TEST: PORT $port ==="

    MYSQL_PWD="$SHARD_DB_PASSWORD" \
    mysql --protocol=TCP \
        -h 127.0.0.1 \
        -P "$port" \
        -u vendora_catalog \
        --table vendora_shard \
        -e "SELECT COUNT(*) AS products FROM products;"

    echo "Read permission: PASS"

    if output=$(
        MYSQL_PWD="$SHARD_DB_PASSWORD" \
        mysql --protocol=TCP \
            -h 127.0.0.1 \
            -P "$port" \
            -u vendora_catalog \
            vendora_shard \
            -e "UPDATE products
                SET stock_qty = stock_qty
                WHERE 1 = 0;" 2>&1
    ); then

        echo "FAIL: Router account has write access"
        exit 1

    else

        echo "$output"

        if ! grep -q "ERROR 1142" <<< "$output"; then
            echo "Unexpected database error"
            exit 1
        fi

        echo "Write access denied: PASS"

    fi

done

echo "ALL ROUTER PERMISSION TESTS PASSED"
