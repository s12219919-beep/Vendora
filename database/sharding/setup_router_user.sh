#!/usr/bin/env bash

set -euo pipefail

source "$HOME/.config/vendora-sharding/router.env"

if [[ ! "$SHARD_DB_PASSWORD" =~ ^[a-f0-9]{64}$ ]]; then
    echo "Invalid router password format"
    exit 1
fi

for shard in 0 1; do

    container="vendora-shard-$shard"

    echo "=== SETTING UP ROUTER USER ON SHARD $shard ==="

    sudo -n docker exec -i "$container" sh -c \
        'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot --table' <<SQL

CREATE USER IF NOT EXISTS 'vendora_catalog'@'%'
IDENTIFIED BY '$SHARD_DB_PASSWORD';

ALTER USER 'vendora_catalog'@'%'
IDENTIFIED BY '$SHARD_DB_PASSWORD';

GRANT SELECT ON vendora_shard.tenants
TO 'vendora_catalog'@'%';

GRANT SELECT ON vendora_shard.stores
TO 'vendora_catalog'@'%';

GRANT SELECT ON vendora_shard.products
TO 'vendora_catalog'@'%';

SHOW GRANTS FOR 'vendora_catalog'@'%';

SQL

done

echo "SHARD ROUTER USERS CREATED SUCCESSFULLY"

