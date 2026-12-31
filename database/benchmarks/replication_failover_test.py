import json
import time
import getpass
import subprocess
import urllib.request
import urllib.error

BASE = "http://localhost:5000"


def request(path, token=None, payload=None):
    headers = {}

    if token:
        headers["Authorization"] = "Bearer " + token

    body = None

    if payload is not None:
        headers["Content-Type"] = "application/json"
        body = json.dumps(payload).encode()

    req = urllib.request.Request(
        BASE + path,
        data=body,
        headers=headers
    )

    start = time.perf_counter()

    try:
        with urllib.request.urlopen(
            req, timeout=30
        ) as response:
            status = response.status
            data = json.load(response)

    except urllib.error.HTTPError as error:
        status = error.code
        data = json.load(error)

    elapsed = (time.perf_counter() - start) * 1000

    return status, data, round(elapsed, 2)


def login(role, default_email):
    email = input(
        f"{role} email [{default_email}]: "
    ).strip() or default_email

    password = getpass.getpass(f"{role} password: ")

    status, data, _ = request(
        f"/api/{role}/login",
        payload={
            "email": email,
            "password": password
        }
    )

    assert status == 200, data

    print(f"{role} login: PASS")

    return data["token"]


def mysql(container, query):
    return subprocess.check_output([
        "sudo", "-n", "docker", "exec",
        container,
        "sh", "-c",
        'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysql -uroot "$@"',
        "sh",
        *([] if query.endswith(r"\G") else ["-NB"]),
        "-e", query
    ], text=True).strip()


def catalog(token, expected_server, role):
    status, data, elapsed = request(
        "/api/seller/sharding/catalog",
        token
    )

    assert status == 200, data
    assert int(data["server_id"]) == expected_server
    assert data["source_role"] == role

    print("HTTP status:", status)
    print("Server ID:", data["server_id"])
    print("Source role:", data["source_role"])
    print("Potentially stale:", data["potentially_stale"])
    print("Products returned:", data["count"])
    print("Response time:", elapsed, "ms")

    return data


print("=== VENDORA REPLICATION FAILOVER TEST ===")

seller1 = login("seller", "seller1@vendora.com")
seller2 = login("seller", "seller2@vendora.com")
admin = login("admin", "admin@vendora.com")

print("\n=== BASELINE ===")

baseline0 = catalog(seller1, 101, "source")
baseline1 = catalog(seller2, 102, "source")

assert baseline0["shard_id"] == 0
assert baseline1["shard_id"] == 1

status, summary_before, _ = request(
    "/api/admin/sharding/catalog-summary",
    admin
)

assert status == 200

source_gtid = mysql(
    "vendora-shard-0",
    "SELECT @@GLOBAL.gtid_executed;"
)

replica_gtid = mysql(
    "vendora-replica-0",
    "SELECT @@GLOBAL.gtid_executed;"
)

assert source_gtid == replica_gtid

print("Source GTID:", source_gtid)
print("Replica GTID:", replica_gtid)
print("Pre-failure data synchronization: PASS")

replica_status = mysql(
    "vendora-replica-0",
    r"SHOW REPLICA STATUS\G"
)

assert "Replica_IO_Running: Yes" in replica_status
assert "Replica_SQL_Running: Yes" in replica_status
assert "Seconds_Behind_Source: 0" in replica_status

print("Replica health: PASS")

try:

    print("\n=== STOPPING SHARD 0 SOURCE ===")

    subprocess.run([
        "sudo", "-n", "docker", "stop",
        "vendora-shard-0"
    ], check=True)

    running = subprocess.check_output([
        "sudo", "-n", "docker", "inspect",
        "--format", "{{.State.Running}}",
        "vendora-shard-0"
    ], text=True).strip()

    assert running == "false"

    print("Source container stopped: PASS")

    print("\n=== AUTOMATIC READ FAILOVER ===")

    failover = catalog(
        seller1,
        103,
        "replica"
    )

    assert failover["potentially_stale"] is True
    assert failover["products"] == baseline0["products"]

    print("Catalog data matches baseline: PASS")
    print("Automatic failover: PASS")

    product_id = str(
        baseline0["products"][0]["id"]
    )

    status, detail, elapsed = request(
        "/api/seller/sharding/catalog/" + product_id,
        seller1
    )

    assert status == 200
    assert int(detail["server_id"]) == 103
    assert detail["source_role"] == "replica"
    assert str(detail["product"]["id"]) == product_id

    print("Product details failover: PASS", elapsed, "ms")

    other_product = str(
        baseline1["products"][0]["id"]
    )

    status, _, _ = request(
        "/api/seller/sharding/catalog/" + other_product,
        seller1
    )

    assert status == 404

    print("Tenant isolation during failover: PASS")

    print("\n=== UNAFFECTED SHARD 1 ===")

    unaffected = catalog(
        seller2,
        102,
        "source"
    )

    assert unaffected["products"] == baseline1["products"]

    print("Shard 1 availability: PASS")

    print("\n=== CROSS-SHARD SUMMARY DURING FAILURE ===")

    status, summary_after, elapsed = request(
        "/api/admin/sharding/catalog-summary",
        admin
    )

    assert status == 200

    assert summary_after["totals"] == summary_before["totals"]

    shard0 = next(
        s for s in summary_after["shards"]
        if s["shard_id"] == 0
    )

    assert int(shard0["server_id"]) == 103
    assert shard0["source_role"] == "replica"

    print(json.dumps(summary_after, indent=2))
    print("Summary response time:", elapsed, "ms")
    print("Cross-shard availability: PASS")

    status, original, _ = request("/api/test-db")

    assert status == 200
    assert original["database"] == "shopdb_vendora_full"

    status, _, _ = request("/api/products")

    assert status == 200

    print("Original marketplace unaffected: PASS")

finally:

    print("\n=== RESTORING SOURCE ===")

    subprocess.run([
        "sudo", "-n", "docker", "start",
        "vendora-shard-0"
    ], check=True)


print("\n=== AUTOMATIC FALLBACK TO SOURCE ===")

recovered = False

deadline = time.monotonic() + 90

while time.monotonic() < deadline:

    status, data, elapsed = request(
        "/api/seller/sharding/catalog",
        seller1
    )

    if (
        status == 200
        and int(data["server_id"]) == 101
        and data["source_role"] == "source"
    ):
        assert data["products"] == baseline0["products"]

        recovered = True

        print("Recovered server:", data["server_id"])
        print("Response time:", elapsed, "ms")
        print("Automatic return to source: PASS")
        break

    time.sleep(2)

assert recovered

print("\n=== REPLICATION RECOVERY ===")

reconnected = False

deadline = time.monotonic() + 90

while time.monotonic() < deadline:

    replica_status = mysql(
        "vendora-replica-0",
        r"SHOW REPLICA STATUS\G"
    )

    if (
        "Replica_IO_Running: Yes" in replica_status
        and "Replica_SQL_Running: Yes" in replica_status
        and "Seconds_Behind_Source: 0" in replica_status
    ):
        reconnected = True
        break

    time.sleep(2)

assert reconnected

assert mysql(
    "vendora-shard-0",
    "SELECT @@GLOBAL.gtid_executed;"
) == mysql(
    "vendora-replica-0",
    "SELECT @@GLOBAL.gtid_executed;"
)

print("Replication reconnected: PASS")
print("GTID synchronization restored: PASS")

print("\nALL FAILOVER TESTS PASSED")
