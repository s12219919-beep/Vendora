import json
import getpass
import urllib.request

BASE = "http://localhost:5000"

for seller, own, other, tenant in [
    ("seller1@vendora.com", 200, 199, 19),
    ("seller2@vendora.com", 199, 200, 20)
]:
    password = getpass.getpass(f"Password for {seller}: ")

    request = urllib.request.Request(
        BASE + "/api/seller/login",
        data=json.dumps({
            "email": seller,
            "password": password
        }).encode(),
        headers={"Content-Type": "application/json"},
        method="POST"
    )

    with urllib.request.urlopen(request, timeout=30) as response:
        token = json.load(response)["token"]

    def fetch(path):
        request = urllib.request.Request(
            BASE + path,
            headers={"Authorization": f"Bearer {token}"}
        )
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.load(response)

    normal = fetch("/api/seller/sales")

    tampered = fetch(
        f"/api/seller/sales?store_id={other}&tenant_id={tenant}"
    )

    assert int(normal["store_id"]) == own
    assert int(tampered["store_id"]) == own

    for key in [
        "summary", "revenue", "order_statuses",
        "monthly_sales", "top_products"
    ]:
        assert sorted(
            json.dumps(row, sort_keys=True) for row in normal[key]
        ) == sorted(
            json.dumps(row, sort_keys=True) for row in tampered[key]
        ), f"Unexpected change in {key}"

    print(f"Seller: {seller}")
    print(f"Authorized store: {own}")
    print(f"Requested other store: {other}")
    print(f"Returned store: {tampered['store_id']}")
    print("Cross-store isolation: PASS")
    print()

print("SELLER SALES ISOLATION TEST PASSED")
