import json
import time
import subprocess
import urllib.request
import urllib.parse

API = "http://localhost:5000"
ES = "http://localhost:9200"

def get(url):
    with urllib.request.urlopen(url, timeout=30) as response:
        return json.load(response)

database = get(API + "/api/test-db")
assert database["database"] == "shopdb_vendora_full"

print("Full database connection: PASS")

print("\n=== LIVE API SEARCH ===")

queries = [
    "SKU-200-00033",
    "Deluxe Brass Moistur",
    "Deluxe Brass Moisturizr"
]

for query in queries:
    params = urllib.parse.urlencode({
        "search": query,
        "store_id": 200
    })

    start = time.perf_counter()
    result = get(API + "/api/products?" + params)
    elapsed = (time.perf_counter() - start) * 1000

    print("\nQuery:", query)
    print("Search engine:", result["search_engine"])
    print("Response time:", round(elapsed, 2), "ms")
    print("Results:", result["count"])

    assert result["search_engine"] == "elasticsearch"
    assert any(str(p["id"]) == "60001" for p in result["products"])
    assert all(int(p["store_id"]) == 200 for p in result["products"])

    print("Live API search: PASS")

print("\n=== PRODUCT STOCK SYNCHRONIZATION ===")

rows = subprocess.check_output([
    "sudo", "-n", "mysql", "-N", "-B",
    "shopdb_vendora_full", "-e",
    """SELECT id, stock_qty, is_active
       FROM products
       WHERE id IN (60002, 60003)
       AND store_id = 203
       AND sku LIKE 'T04-%'
       ORDER BY id"""
], text=True).strip().splitlines()

assert len(rows) == 2

for row in rows:
    product_id, stock, active = row.split("\t")

    document = get(
        ES + "/vendora-products-full/_doc/" + product_id
    )

    source = document["_source"]

    print("\nProduct:", product_id)
    print("MySQL stock:", stock)
    print("Elasticsearch stock:", source["stock_qty"])

    assert int(stock) == int(source["stock_qty"])
    assert bool(int(active)) == source["is_active"]

    print("Current stock and status match: PASS")

print("\nALL SEARCH INTEGRATION TESTS PASSED")
