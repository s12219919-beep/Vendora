import argparse
import datetime
import json
import subprocess
import sys
import time
import urllib.request

ES_URL = "http://127.0.0.1:9200"
INDEX = "vendora-mysql-metrics-full"

FIELDS = {
    "uptime_seconds": "Uptime",
    "threads_connected": "Threads_connected",
    "threads_running": "Threads_running",
    "max_used_connections": "Max_used_connections",
    "connections_total": "Connections",
    "aborted_connections": "Aborted_connects",
    "questions_total": "Questions",
    "slow_queries_total": "Slow_queries",
    "current_lock_waits": "Innodb_row_lock_current_waits",
    "lock_waits_total": "Innodb_row_lock_waits",
    "lock_wait_time_ms": "Innodb_row_lock_time",
    "buffer_pool_read_requests": "Innodb_buffer_pool_read_requests",
    "buffer_pool_reads": "Innodb_buffer_pool_reads",
    "buffer_pool_pages_total": "Innodb_buffer_pool_pages_total",
    "buffer_pool_pages_free": "Innodb_buffer_pool_pages_free",
    "buffer_pool_pages_dirty": "Innodb_buffer_pool_pages_dirty"
}

def collect():
    names = ", ".join("'" + value + "'" for value in FIELDS.values())

    sql = f"""
    SHOW GLOBAL STATUS
    WHERE Variable_name IN ({names});

    SHOW GLOBAL VARIABLES
    WHERE Variable_name IN (
        'max_connections',
        'innodb_buffer_pool_size'
    );

    SELECT 'mysql_version', VERSION();

    CALL vendora_monitoring.read_lock_metrics();
    """

    result = subprocess.run(
        [
            "mysql",
            "--protocol=SOCKET",
            "-u", "vendora_monitor",
            "--batch",
            "--skip-column-names",
            "--raw",
            "--connect-timeout=5"
        ],
        input=sql,
        text=True,
        capture_output=True,
        timeout=15
    )

    if result.returncode != 0:
        raise RuntimeError(result.stderr.strip())

    values = dict(
        line.split("\t", 1)
        for line in result.stdout.splitlines()
        if "\t" in line
    )

    document = {
        "@timestamp": datetime.datetime.now(
            datetime.timezone.utc
        ).isoformat(),
        "service": "mysql",
        "scope": "mysql_server",
        "database": "shopdb_vendora_full",
        "mysql_version": values["mysql_version"]
    }

    for field, variable in FIELDS.items():
        document[field] = int(values[variable])

    document["max_connections"] = int(values["max_connections"])

    document["buffer_pool_size_bytes"] = int(
        values["innodb_buffer_pool_size"]
    )

    document["deadlocks_total"] = int(values["lock_deadlocks"])

    document["lock_wait_relationships"] = int(
        values["lock_wait_relationships"]
    )

    if document["max_connections"] > 0:
        document["connection_usage_pct"] = round(
            100 * document["threads_connected"] /
            document["max_connections"], 4
        )

    requests = document["buffer_pool_read_requests"]
    reads = document["buffer_pool_reads"]

    if requests > 0 and 0 <= reads <= requests:
        document["buffer_pool_hit_pct"] = round(
            100 * (1 - reads / requests), 4
        )

    return document


def send(document):
    request = urllib.request.Request(
        f"{ES_URL}/{INDEX}/_doc",
        data=json.dumps(document).encode(),
        headers={"Content-Type": "application/json"},
        method="POST"
    )

    with urllib.request.urlopen(request, timeout=10) as response:
        result = json.load(response)

    if result.get("result") != "created":
        raise RuntimeError("Elasticsearch indexing failed")

    print(json.dumps(document), flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--interval", type=float, default=15)
    parser.add_argument("--samples", type=int, default=0)
    args = parser.parse_args()

    if args.interval < 1 or args.samples < 0:
        parser.error("Invalid sampling parameters")

    previous = None
    previous_time = None
    count = 0

    while args.samples == 0 or count < args.samples:
        try:
            document = collect()
            now = time.monotonic()

            if previous is not None:
                elapsed = now - previous_time

                uptime_delta = (
                    document["uptime_seconds"] -
                    previous["uptime_seconds"]
                )

                if elapsed > 0 and uptime_delta >= max(0, elapsed - 2):
                    document["sample_interval_seconds"] = round(
                        elapsed, 4
                    )

                    pairs = {
                        "slow_queries_delta": "slow_queries_total",
                        "deadlocks_delta": "deadlocks_total"
                    }

                    for field, counter in pairs.items():
                        delta = document[counter] - previous[counter]

                        if delta >= 0:
                            document[field] = delta

                    delta = (
                        document["questions_total"] -
                        previous["questions_total"]
                    )

                    if delta >= 0:
                        document["queries_per_second"] = round(
                            delta / elapsed, 4
                        )

            send(document)

            previous = document
            previous_time = now
            count += 1

        except Exception as error:
            print(f"Collector error: {error}", file=sys.stderr)

            if args.samples:
                raise

        if args.samples == 0 or count < args.samples:
            time.sleep(args.interval)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print("\nCollector stopped")
