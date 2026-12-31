#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT/backend"

LOG="$(mktemp)"

ELASTICSEARCH_URL=http://127.0.0.1:1 \
DOTENV_CONFIG_PATH=.env.full \
node -r dotenv/config -e '
const express = require("express");
const db = require("./config/db");
const app = express();

app.get("/ready", async (req, res) => {
    const [rows] = await db.query(
        "SELECT DATABASE() AS database_name"
    );
    res.json(rows[0]);
});

app.use("/api/products", require("./routes/productRoutes"));

app.listen(5051, "127.0.0.1", () => {
    console.log("Fallback test server running on port 5051");
});
' >"$LOG" 2>&1 &

PID=$!

cleanup() {
    kill "$PID" 2>/dev/null || true
    wait "$PID" 2>/dev/null || true

    echo
    echo "=== TEST SERVER LOG ==="
    cat "$LOG"
    rm -f "$LOG"
}

trap cleanup EXIT

READY=0

for attempt in $(seq 1 30); do
    kill -0 "$PID"

    if curl -fsS --max-time 2 \
        http://127.0.0.1:5051/ready >/dev/null 2>&1; then
        READY=1
        break
    fi

    sleep 1
done

test "$READY" = 1
kill -0 "$PID"

python3 -u <<'PY'
import json
import time
import urllib.request

def get(url):
    start = time.perf_counter()

    with urllib.request.urlopen(url, timeout=60) as response:
        data = json.load(response)

        elapsed = round(
            (time.perf_counter() - start) * 1000, 2
        )

        return response.status, data, elapsed

_, database, _ = get("http://127.0.0.1:5051/ready")

assert database["database_name"] == "shopdb_vendora_full"

print("Full database connection: PASS")

path = "/api/products?search=SKU-200-00033&store_id=200"

for port, expected in [
    (5000, "elasticsearch"),
    (5051, "mysql_fallback")
]:
    status, data, elapsed = get(
        f"http://127.0.0.1:{port}" + path
    )

    print("\nServer port:", port)
    print("HTTP status:", status)
    print("Search engine:", data["search_engine"])
    print("Response time:", elapsed, "ms")
    print("Products found:", data["count"])

    assert status == 200
    assert data["search_engine"] == expected
    assert any(
        str(p["id"]) == "60001"
        for p in data["products"]
    )

    print("Search successful: PASS")

print("\nMYSQL FALLBACK TEST PASSED")
PY
