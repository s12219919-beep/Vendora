import json
import time
import math
import random
import getpass
import urllib.request
import urllib.parse
import urllib.error

from collections import Counter
from concurrent.futures import ThreadPoolExecutor

BASE = "http://localhost:5000"
LEVELS = [1, 5, 10, 20]
ROUNDS = 10


def request(path, token=None, payload=None, timeout=90):
    headers = {"Accept": "application/json"}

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

    with urllib.request.urlopen(req, timeout=timeout) as response:
        data = json.load(response)

        if isinstance(data, dict) and data.get("success") is False:
            raise ValueError("API reported failure")

        return data


def login(role, default_email):
    email = input(
        f"{role} email [{default_email}]: "
    ).strip() or default_email

    password = getpass.getpass(f"{role} password: ")

    result = request(
        f"/api/{role}/login",
        payload={
            "email": email,
            "password": password
        }
    )

    token = result.get("token")

    if not token:
        raise RuntimeError(f"{role} login failed")

    print(f"{role} login: PASS")
    return token


def percentile(values, p):
    values = sorted(values)

    if not values:
        return 0

    index = max(0, math.ceil(len(values) * p / 100) - 1)
    return values[index]


def run_one(task):
    name, path, token = task
    start = time.perf_counter()

    try:
        data = request(path, token)

        engine = None

        if isinstance(data, dict):
            engine = data.get("search_engine")

        return {
            "name": name,
            "ok": True,
            "ms": (time.perf_counter() - start) * 1000,
            "engine": engine
        }

    except urllib.error.HTTPError as error:
        reason = f"HTTP {error.code}"

    except Exception as error:
        reason = type(error).__name__

    return {
        "name": name,
        "ok": False,
        "ms": (time.perf_counter() - start) * 1000,
        "error": reason
    }



def sustained_test(tasks):
    import threading

    workers = 20
    duration = 60
    stop = threading.Event()

    print("\\n=== SUSTAINED LOAD TEST ===".replace("\\n", "\n"))
    print("Workers:", workers)
    print("Duration:", duration, "seconds")
    print("Think time: 0.5 seconds")

    start = time.perf_counter()
    deadline = start + duration

    def worker(worker_id):
        results = []
        index = worker_id

        time.sleep(worker_id * 0.025)

        while time.perf_counter() < deadline and not stop.is_set():
            result = run_one(tasks[index % len(tasks)])
            results.append(result)
            index += 1

            if not result["ok"] or result["ms"] > 10000:
                stop.set()
                break

            time.sleep(0.5)

        return results

    with ThreadPoolExecutor(max_workers=workers) as pool:
        groups = list(pool.map(worker, range(workers)))

    elapsed = time.perf_counter() - start

    results = [r for group in groups for r in group]
    passed = [r for r in results if r["ok"]]
    failed = [r for r in results if not r["ok"]]

    values = [r["ms"] for r in passed]

    print("Elapsed:", round(elapsed, 2), "seconds")
    print("Total requests:", len(results))
    print("Successful:", len(passed))
    print("Failed:", len(failed))
    print("Error rate:", round(len(failed)/max(len(results), 1)*100, 2), "%")
    print("Throughput:", round(len(results)/elapsed, 2), "req/sec")

    if values:
        print("Average:", round(sum(values)/len(values), 2), "ms")
        print("P50:", round(percentile(values, 50), 2), "ms")
        print("P95:", round(percentile(values, 95), 2), "ms")
        print("P99:", round(percentile(values, 99), 2), "ms")
        print("Maximum:", round(max(values), 2), "ms")

    if stop.is_set():
        print("Sustained test stopped early for safety.")
        return 1

    print("SUSTAINED PERFORMANCE TEST COMPLETED")
    return 0


def main():
    db = request("/api/test-db")

    if db.get("database") != "shopdb_vendora_full":
        raise RuntimeError("Full database is not connected")

    print("Full database: PASS")

    seller = login("seller", "seller1@vendora.com")
    admin = login("admin", "admin@vendora.com")

    catalog = request("/api/products")
    product = catalog["products"][0]

    product_id = product["id"]
    store_id = product["store_id"]

    def search_path(term):
        return "/api/products?" + urllib.parse.urlencode({
            "search": term,
            "store_id": 200
        })

    tasks = [
        ("Catalog", "/api/products", None),

        ("Exact SKU Search",
         search_path("SKU-200-00033"), None),

        ("Prefix Search",
         search_path("Deluxe Brass Moistur"), None),

        ("Fuzzy Search",
         search_path("Deluxe Brass Moisturizr"), None),

        ("Product Details",
         f"/api/products/{product_id}", None),

        ("Stores", "/api/stores", None),

        ("Store Details",
         f"/api/stores/{store_id}", None),

        ("Seller Products", "/api/seller/products", seller),

        ("Seller Orders",
         "/api/seller/orders?page=1&limit=20", seller),

        ("Seller Sales", "/api/seller/sales", seller),

        ("Admin Stats", "/api/admin/stats", admin),

        ("Admin Orders",
         "/api/admin/orders?page=1&limit=20", admin),

        ("Admin Payments",
         "/api/admin/payments?page=1&limit=20", admin)
    ]

    print("\n=== PREFLIGHT AND CACHE WARM-UP ===")

    for task in tasks:
        result = run_one(task)

        print(
            f"{result['name']:<22} "
            f"{result['ms']:>10.2f} ms "
            f"{'PASS' if result['ok'] else result['error']}"
        )

        if not result["ok"]:
            raise RuntimeError(
                "Preflight failed; load test stopped"
            )

    import sys
    if "--sustained" in sys.argv:
        return sustained_test(tasks)

    for workers in LEVELS:
        print(f"\n=== {workers} CONCURRENT WORKERS ===")

        workload = tasks * ROUNDS
        random.Random(42).shuffle(workload)

        start = time.perf_counter()

        with ThreadPoolExecutor(max_workers=workers) as pool:
            results = list(pool.map(run_one, workload))

        elapsed = time.perf_counter() - start

        passed = [r for r in results if r["ok"]]
        failed = [r for r in results if not r["ok"]]

        latencies = [r["ms"] for r in passed]
        error_rate = len(failed) / len(results) * 100

        print(f"Total requests: {len(results)}")
        print(f"Successful requests: {len(passed)}")
        print(f"Failed requests: {len(failed)}")
        print(f"Error rate: {error_rate:.2f}%")
        print(f"Elapsed time: {elapsed:.2f} sec")
        print(f"Throughput: {len(results)/elapsed:.2f} req/sec")
        print(f"Successful throughput: {len(passed)/elapsed:.2f} req/sec")

        if latencies:
            print(f"Average: {sum(latencies)/len(latencies):.2f} ms")
            print(f"P50: {percentile(latencies, 50):.2f} ms")
            print(f"P95: {percentile(latencies, 95):.2f} ms")
            print(f"P99: {percentile(latencies, 99):.2f} ms")
            print(f"Maximum: {max(latencies):.2f} ms")

        print("\n=== PER ENDPOINT ===")

        for name, _, _ in tasks:
            group = [r for r in results if r["name"] == name]
            good = [r["ms"] for r in group if r["ok"]]

            print(
                f"{name:<22} "
                f"OK={len(good):>2}/{len(group)} "
                f"AVG={sum(good)/len(good) if good else 0:>9.2f} ms "
                f"P95={percentile(good, 95):>9.2f} ms"
            )

        engines = Counter(
            r["engine"] for r in passed if r.get("engine")
        )

        print("Search engines:", dict(engines))

        if failed:
            print("Errors:", dict(Counter(
                (r["name"], r["error"]) for r in failed
            )))

        if failed or percentile(latencies, 95) > 10000:
            print("Safety stop: higher load levels skipped.")
            return 1

        if workers != LEVELS[-1]:
            print("Cooldown: 15 seconds")
            time.sleep(15)

    print("\nALL PERFORMANCE TEST STAGES COMPLETED")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
