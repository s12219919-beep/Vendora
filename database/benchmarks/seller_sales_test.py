import json
import time
import getpass
import urllib.request
import urllib.error

base = "http://localhost:5000"

email = input("Seller email: ")
password = getpass.getpass("Seller password: ")

request = urllib.request.Request(
    base + "/api/seller/login",
    data=json.dumps({
        "email": email,
        "password": password
    }).encode(),
    headers={"Content-Type": "application/json"},
    method="POST"
)

try:
    with urllib.request.urlopen(request, timeout=30) as response:
        login = json.load(response)
except urllib.error.HTTPError as error:
    print("Login HTTP status:", error.code)
    print("Login response:", error.read().decode())
    raise SystemExit(1)

print("Seller login: SUCCESS")
print("Seller store:", login["seller"]["store_id"])

request = urllib.request.Request(
    base + "/api/seller/sales",
    headers={
        "Authorization": "Bearer " + login["token"]
    }
)

start = time.perf_counter()

with urllib.request.urlopen(request, timeout=180) as response:
    data = json.load(response)
    print("HTTP Status:", response.status)

print("Response time:", round(
    (time.perf_counter() - start) * 1000, 2
), "ms")

assert data["success"]
assert str(data["store_id"]) == str(login["seller"]["store_id"])

print("Store scope: PASS")
print(json.dumps(data, indent=2))

print("\nSELLER SALES API TEST PASSED")
