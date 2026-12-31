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
            req, timeout=60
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

    status, data, elapsed = request(
        f"/api/{role}/login",
        payload={
            "email": email,
            "password": password
        }
    )

    assert status == 200, f"{role} login failed: {status}"
    assert data["token"]

    print(f"{role} login: PASS ({elapsed} ms)")

    return data


def source_query(sql):
    return subprocess.check_output([
        "sudo", "-n", "mysql",
        "-N", "-B",
        "shopdb_vendora_full",
        "-e", sql
    ], text=True).strip()


print("=== VENDORA SHARDING INTEGRATION TEST ===")

status, data, _ = request("/api/test-db")

assert status == 200
assert data["database"] == "shopdb_vendora_full"

print("Original database: PASS")

seller1 = login("seller", "seller1@vendora.com")
seller2 = login("seller", "seller2@vendora.com")
admin = login("admin", "admin@vendora.com")

catalogs = []

for seller in [seller1, seller2]:

    profile = seller["seller"]

    tenant_id = int(profile["tenant_id"])
    store_id = int(profile["store_id"])

    expected_shard = tenant_id % 2
    expected_server = 101 + expected_shard

    print("\n=== SELLER SHARD ROUTING ===")
    print("Tenant:", tenant_id)
    print("Store:", store_id)
    print("Expected shard:", expected_shard)

    status, data, elapsed = request(
        "/api/seller/sharding/catalog",
        seller["token"]
    )

    assert status == 200, data
    assert data["success"]
    assert data["shard_id"] == expected_shard
    assert int(data["server_id"]) == expected_server
    assert int(data["tenant_id"]) == tenant_id
    assert int(data["store_id"]) == store_id

    assert data["products"]

    assert all(
        int(p["tenant_id"]) == tenant_id
        and int(p["store_id"]) == store_id
        for p in data["products"]
    )

    print("Actual shard:", data["shard_id"])
    print("Actual MySQL server:", data["server_id"])
    print("Returned products:", len(data["products"]))
    print("Response time:", elapsed, "ms")
    print("Shard routing: PASS")
    print("Tenant and store scope: PASS")

    product_id = str(data["products"][0]["id"])

    catalogs.append({
        "token": seller["token"],
        "tenant_id": tenant_id,
        "store_id": store_id,
        "shard_id": expected_shard,
        "product_id": product_id
    })

    status, detail, elapsed = request(
        "/api/seller/sharding/catalog/" + product_id,
        seller["token"]
    )

    assert status == 200
    assert str(detail["product"]["id"]) == product_id
    assert int(detail["product"]["tenant_id"]) == tenant_id
    assert int(detail["product"]["store_id"]) == store_id

    print("Own product access: PASS", elapsed, "ms")


assert {c["shard_id"] for c in catalogs} == {0, 1}

print("\nBoth physical shards tested: PASS")

print("\n=== CROSS-SHARD TENANT ISOLATION ===")

for own, other in [
    (catalogs[0], catalogs[1]),
    (catalogs[1], catalogs[0])
]:
    status, data, elapsed = request(
        "/api/seller/sharding/catalog/" +
        other["product_id"],
        own["token"]
    )

    assert status == 404

    print(
        f"Store {own['store_id']} attempting access to "
        f"store {other['store_id']}: HTTP {status}"
    )

    print("Cross-shard access denied: PASS", elapsed, "ms")

    status, data, _ = request(
        "/api/seller/sharding/catalog"
        f"?tenant_id={other['tenant_id']}"
        f"&store_id={other['store_id']}"
        f"&shard_id={other['shard_id']}",
        own["token"]
    )

    assert status == 403

    print("Scope override denied: PASS (HTTP 403)")


print("\n=== SAME-SHARD TENANT ISOLATION ===")

for own in catalogs:

    product_id = source_query(f"""
        SELECT id
        FROM products
        WHERE MOD(tenant_id, 2) = {own['shard_id']}
        AND tenant_id <> {own['tenant_id']}
        AND store_id <> {own['store_id']}
        ORDER BY id
        LIMIT 1
    """)

    assert product_id

    status, data, elapsed = request(
        "/api/seller/sharding/catalog/" + product_id,
        own["token"]
    )

    assert status == 404

    print("Shard:", own["shard_id"])
    print("Foreign product ID:", product_id)
    print("HTTP status:", status)
    print("Same-shard isolation: PASS", elapsed, "ms")


print("\n=== ADMIN CROSS-SHARD QUERY ===")

status, data, elapsed = request(
    "/api/admin/sharding/catalog-summary",
    admin["token"]
)

assert status == 200, data
assert data["success"]
assert len(data["shards"]) == 2
assert {s["shard_id"] for s in data["shards"]} == {0, 1}

for shard in data["shards"]:

    shard_id = shard["shard_id"]

    expected_counts = source_query(f"""
        SELECT
            (SELECT COUNT(*) FROM tenants
             WHERE MOD(id,2)={shard_id}),
            (SELECT COUNT(*) FROM stores
             WHERE MOD(tenant_id,2)={shard_id}),
            (SELECT COUNT(*) FROM products
             WHERE MOD(tenant_id,2)={shard_id});
    """)

    expected = list(map(int, expected_counts.split()))

    observed = [
        shard["tenants"],
        shard["stores"],
        shard["products"]
    ]

    assert observed == expected

    print("Shard:", shard_id)
    print("Physical server:", shard["server_id"])
    print("Tenants:", shard["tenants"])
    print("Stores:", shard["stores"])
    print("Products:", shard["products"])
    print("Shard counts: PASS")

expected_total = source_query("""
    SELECT
        (SELECT COUNT(*) FROM tenants),
        (SELECT COUNT(*) FROM stores),
        (SELECT COUNT(*) FROM products);
""")

expected_total = list(map(int, expected_total.split()))

assert [
    data["totals"]["tenants"],
    data["totals"]["stores"],
    data["totals"]["products"]
] == expected_total

print("\nGlobal totals:")
print(json.dumps(data["totals"], indent=2))
print("Cross-shard response time:", elapsed, "ms")
print("Cross-shard aggregation: PASS")


print("\n=== AUTHORIZATION TESTS ===")

for path in [
    "/api/seller/sharding/catalog",
    "/api/admin/sharding/catalog-summary"
]:
    status, _, _ = request(path)
    assert status == 401

    print(path, "HTTP", status, "PASS")

status, _, _ = request(
    "/api/admin/sharding/catalog-summary",
    seller1["token"]
)

assert status in [401, 403]

print("Seller cannot access admin summary: PASS")

print("\nALL SHARDING INTEGRATION TESTS PASSED")
