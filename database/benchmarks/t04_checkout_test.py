import json
import secrets
import uuid
import subprocess
import urllib.request
import urllib.error

BASE = "http://localhost:5000"

STORE_ID = 203
PRODUCT_A = 60002
PRODUCT_B = 60003

def api(path, data=None, token=None):
    headers = {"Content-Type": "application/json"}

    if token:
        headers["Authorization"] = "Bearer " + token

    request = urllib.request.Request(
        BASE + path,
        data=json.dumps(data).encode() if data is not None else None,
        headers=headers
    )

    try:
        with urllib.request.urlopen(request, timeout=120) as r:
            return r.status, json.load(r)

    except urllib.error.HTTPError as e:
        return e.code, json.load(e)

def sql(query):
    return subprocess.check_output(
        [
            "sudo", "-n", "mysql",
            "--batch", "--skip-column-names",
            "shopdb_vendora_full",
            "-e", query
        ],
        text=True
    ).strip()

def check(name, condition):
    print(name, "PASS" if condition else "FAIL")
    assert condition, name

def stock(product):
    return int(sql(
        f"SELECT stock_qty FROM products WHERE id={product} AND store_id={STORE_ID}"
    ))

def register_customer(label):
    email = f"t04-{label}-{uuid.uuid4().hex[:12]}@example.com"
    password = secrets.token_urlsafe(20)

    status, result = api("/api/customer/register", {
        "first_name": "Transaction",
        "last_name": label,
        "email": email,
        "password": password
    })

    check("Register customer", status == 201)

    account_id = int(result["customer"]["id"])

    status, result = api("/api/customer/login", {
        "email": email,
        "password": password
    })

    check("Customer login", status == 200)

    return account_id, result["token"]

def checkout_body(product, quantity):
    return {
        "shipping_city": "Nablus",
        "shipping_country": "PS",
        "request_key": uuid.uuid4().hex,
        "items": [
            {"product_id": str(product), "quantity": quantity}
        ]
    }

status, info = api("/api/test-db")

check(
    "Connected to full database",
    status == 200 and info["database"] == "shopdb_vendora_full"
)

for product in [PRODUCT_A, PRODUCT_B]:
    check(
        f"Dedicated test product {product}",
        sql(
            f"SELECT COUNT(*) FROM products "
            f"WHERE id={product} AND store_id={STORE_ID} "
            f"AND sku LIKE 'T04-%'"
        ) == "1"
    )

print("\n=== TEST 1: SUCCESSFUL CHECKOUT ===")

account_id, token = register_customer("Commit")

before = stock(PRODUCT_A)

check("Stock available", before >= 1)

status, result = api("/api/cart/items", {
    "product_id": str(PRODUCT_A),
    "quantity": 1
}, token)

check("Add to cart", status == 200)

body = checkout_body(PRODUCT_A, 1)

status, result = api("/api/orders", body, token)

print("Checkout HTTP status:", status)
print("Checkout message:", result.get("message"))

check("Checkout successful", status == 201)

order_id = int(result["orders"][0]["id"])

print("Order ID:", order_id)
print("Stock before:", before)
print("Stock after:", stock(PRODUCT_A))

check(
    "Stock deducted exactly once",
    stock(PRODUCT_A) == before - 1
)

check(
    "Order item committed",
    sql(
        f"SELECT COUNT(*) FROM order_items "
        f"WHERE order_id={order_id} AND product_id={PRODUCT_A}"
    ) == "1"
)

print("\n=== TEST 2: DUPLICATE CHECKOUT ===")

status, result = api("/api/orders", body, token)

print("Duplicate HTTP status:", status)

check(
    "Duplicate checkout detected",
    status == 200 and result.get("duplicate_request") is True
)

check(
    "Same order returned",
    int(result["orders"][0]["id"]) == order_id
)

check(
    "No second stock deduction",
    stock(PRODUCT_A) == before - 1
)

print("\n=== TEST 3: PAYMENT IDEMPOTENCY ===")

payment_body = {
    "order_id": str(order_id),
    "provider": "card"
}

status, result = api("/api/payments", payment_body, token)

print("First payment HTTP status:", status)

check("Payment successful", status == 201)

status, result = api("/api/payments", payment_body, token)

print("Duplicate payment HTTP status:", status)

check(
    "Duplicate payment detected",
    status == 200 and result.get("duplicate_payment") is True
)

check(
    "Only one captured payment",
    sql(
        f"SELECT COUNT(*) FROM payments "
        f"WHERE order_id={order_id} AND status='captured'"
    ) == "1"
)

check(
    "Order marked paid",
    sql(f"SELECT status FROM orders WHERE id={order_id}") == "paid"
)

print("\n=== TEST 4: FAILED CHECKOUT AND ROLLBACK ===")

failed_account, failed_token = register_customer("Rollback")

original_stock = stock(PRODUCT_B)

check("Stock available for rollback test", original_stock >= 1)

status, result = api("/api/cart/items", {
    "product_id": str(PRODUCT_B),
    "quantity": 1
}, failed_token)

check("Cart prepared", status == 200)

sql(
    f"UPDATE products SET stock_qty=0 "
    f"WHERE id={PRODUCT_B} AND store_id={STORE_ID}"
)

failed_body = checkout_body(PRODUCT_B, 1)
key = failed_body["request_key"]

try:
    status, result = api(
        "/api/orders", failed_body, failed_token
    )

    print("Failed checkout HTTP status:", status)
    print("Message:", result.get("message"))

    check("Insufficient stock rejected", status == 409)

    check(
        "Checkout request rolled back",
        sql(
            f"SELECT COUNT(*) FROM checkout_requests "
            f"WHERE customer_account_id={failed_account} "
            f"AND request_key='{key}'"
        ) == "0"
    )

    check(
        "No order created",
        sql(
            f"SELECT COUNT(*) FROM customer_order_links "
            f"WHERE customer_account_id={failed_account}"
        ) == "0"
    )

    check(
        "Stock did not become negative",
        stock(PRODUCT_B) == 0
    )

finally:
    sql(
        f"UPDATE products SET stock_qty={original_stock} "
        f"WHERE id={PRODUCT_B} AND store_id={STORE_ID} "
        f"AND stock_qty=0"
    )

print("\nALL T04 CHECKOUT TESTS PASSED")
