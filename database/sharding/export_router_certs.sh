#!/usr/bin/env bash

set -euo pipefail

CERT_DIR="$HOME/.config/vendora-sharding/certs"

umask 077

mkdir -p "$CERT_DIR"

for entry in \
    "vendora-shard-0:shard0-ca.pem" \
    "vendora-shard-1:shard1-ca.pem" \
    "vendora-replica-0:replica0-ca.pem"
do

    container="${entry%%:*}"
    filename="${entry#*:}"

    if [[ "$container" == "vendora-replica-0" ]] &&
       ! sudo -n docker inspect "$container" >/dev/null 2>&1
    then
        continue
    fi

    sudo -n docker exec "$container" \
        cat /var/lib/mysql/ca.pem \
        > "$CERT_DIR/$filename.tmp"

    openssl x509 \
        -in "$CERT_DIR/$filename.tmp" \
        -noout -subject

    mv "$CERT_DIR/$filename.tmp" \
       "$CERT_DIR/$filename"

    echo "$container certificate exported: PASS"

done

echo "ALL ROUTER CA CERTIFICATES READY"
