import json
import uuid
import secrets
import time
import threading
import subprocess
import urllib.request
import urllib.error
from concurrent.futures import ThreadPoolExecutor

BASE = "http://localhost:5000"
PRODUCT = 60003
STORE = 203
WORKERS = 5

def api(path, data=None, token=None):
    headers = {"Content-Type": "application/json"}

    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(
        BASE + path,
        data=json.dumps(data).encode() if data is not None else None,
        headers=headers
    )

    try:
        with urllib.request.urlopen(req, timeout=120) as response:
            return response.status, json.load(response)
    except urllib.error.HTTPError as error:
        return error.code, json.load(error)

def sql(query):
    return subprocess.check_output([
        "sudo", "-n", "mysql", "-N", "-B",
        "shopdb_vendora_full", "-e", query
    ], text=True).strip()

def check(condition, message):
    print(message, "PASS" if condition else "FAIL")
    assert condition, message

status, data = api("/api/test-db")
check(data.get("database") == "shopdb_vendora_full",
      "Connected to full database")

check(sql(f"""
    SELECT COUNT(*) FROM products
    WHERE id={PRODUCT}
    AND store_id={STORE}
    AND sku LIKE 'T04-%'
""") == "1", "Dedicated concurrency test product")

before = int(sql(f"""
    SELECT stock_qty FROM products WHERE id={PRODUCT}
"""))

check(before == 2, "Initial stock is 2")

customers = []

print("\nPreparing 5 independent customers...")

for i in range(WORKERS):
    email = f"t05-{uuid.uuid4().hex}@example.com"
    password = secrets.token_hex(16)

    status, data = api("/api/customer/register", {
        "first_name": "Concurrency",
        "last_name": f"Customer{i+1}",
        "email": email,
        "password": password
    })

    check(status == 201, f"Customer {i+1} registered")
    account_id = int(data["customer"]["id"])

    status, data = api("/api/customer/login", {
        "email": email,
        "password": password
    })

    check(status == 200, f"Customer {i+1} logged in")
    token = data["token"]

    status, data = api("/api/cart/items", {
        "product_id": PRODUCT,
        "quantity": 1
    }, token)

    check(status == 200, f"Customer {i+1} cart prepared")

    customers.append((i+1, account_id, token, uuid.uuid4().hex))

barrier = threading.Barrier(WORKERS)

def checkout(customer):
    number, account_id, token, key = customer

    barrier.wait(timeout=30)
    started = time.perf_counter()

    status, data = api("/api/orders", {
        "shipping_city": "Nablus",
        "shipping_country": "PS",
        "request_key": key,
        "items": [{
            "product_id": str(PRODUCT),
            "quantity": 1
        }]
    }, token)

    elapsed = (time.perf_counter() - started) * 1000

    return number, account_id, key, status, data, elapsed

print("\nStarting simultaneous checkout requests...")

with ThreadPoolExecutor(max_workers=WORKERS) as pool:
    results = list(pool.map(checkout, customers))

for number, account_id, key, status, data, elapsed in results:
    print(f"Customer {number}: HTTP {status} "
          f"| {elapsed:.2f} ms | {data.get('message')}")

successes = [r for r in results if r[3] == 201]
failures = [r for r in results if r[3] == 409]

after = int(sql(f"""
    SELECT stock_qty FROM products WHERE id={PRODUCT}
"""))

account_ids = ",".join(str(c[1]) for c in customers)

sold = int(sql(f"""
    SELECT COALESCE(SUM(oi.quantity), 0)
    FROM customer_order_links l
    JOIN order_items oi ON oi.order_id = l.order_id
    WHERE l.customer_account_id IN ({account_ids})
      AND oi.product_id = {PRODUCT}
"""))

print("\n=== CONCURRENCY RESULTS ===")
print("Concurrent customers:", WORKERS)
print("Successful checkouts:", len(successes))
print("Rejected checkouts:", len(failures))
print("Initial stock:", before)
print("Final stock:", after)
print("Units committed:", sold)

check(len(successes) == 2, "Exactly two successful checkouts")
check(len(failures) == 3, "Exactly three rejected checkouts")
check(after == 0, "Final stock is zero")
check(sold == 2, "Exactly two units committed")
check(before - sold == after, "Inventory consistency")

for number, account_id, key, status, data, elapsed in failures:
    count = sql(f"""
        SELECT COUNT(*) FROM checkout_requests
        WHERE customer_account_id = {account_id}
          AND request_key = '{key}'
    """)

    check(count == "0", f"Customer {number} rollback verified")

print("\nALL T05 CONCURRENCY TESTS PASSED")
