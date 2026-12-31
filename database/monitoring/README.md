# Vendora Elasticsearch and Kibana Monitoring

Tested with Elasticsearch and Kibana 8.19.26.

## Setup

Create the full API logs index:

curl -X PUT http://localhost:9200/vendora-api-logs-full \
  -H 'Content-Type: application/json' \
  --data-binary @database/monitoring/api-logs-mapping.json

Set the following environment variable in backend/.env.full:

ELASTICSEARCH_LOGS_INDEX=vendora-api-logs-full

Restart the backend.

Import vendora-kibana-dashboard.ndjson through Kibana
Stack Management > Saved Objects > Import.

## Monitoring Dashboard

- Total API requests
- Average response time
- P95 response time
- Requests over time
- HTTP status distribution
- Response time by endpoint

## Alert Configuration

Name: Vendora HTTP Error Alert
Type: Elasticsearch query
Data view: Vendora Full API Logs
KQL: status_code >= 400
Aggregation: Count
Threshold: Above 4
Time window: 5 minutes
Check interval: 1 minute

Configure a persistent encrypted saved objects key
before creating the rule. Never commit encryption keys.

## Validation

Product search was tested against 60,003 indexed products.

The monitoring dashboard initially recorded 61 requests,
with an average response time of 8.798 ms and P95 of 24.96 ms.

Live monitoring was verified by increasing the request
count from 61 to 71.

Ten intentional HTTP 400 responses triggered an Active
alert. The alert subsequently changed to Recovered
after the matching requests expired from the time window.

Alerting was tested inside Kibana without external connectors.
The local development environment does not use production
authentication or TLS.

## T09 - MySQL Database Health Monitoring

Tested with MySQL 8.4.11 and Elasticsearch/Kibana 8.19.26.

### Architecture

MySQL -> Python Metrics Collector -> Elasticsearch -> Kibana

The collector samples server-wide MySQL metrics every 15 seconds.
It uses a dedicated monitoring account with restricted privileges.

### Installation

On a fresh local installation, verify that the auth_socket plugin
is active. Adjust the Linux username in mysql-monitor-setup.sql
to match the local operating system account.

Run the setup SQL once:

```bash
sudo mysql < database/monitoring/mysql-monitor-setup.sql
```

Create the metrics index:

```bash
curl -X PUT http://localhost:9200/vendora-mysql-metrics-full \
  -H 'Content-Type: application/json' \
  --data-binary @database/monitoring/mysql-metrics-mapping.json
```

Start continuous monitoring:

```bash
python3 -u database/monitoring/mysql_metrics_collector.py --interval 15
```

Keep the collector running to receive live metrics.
Automatic startup is not configured.

Import vendora-mysql-health-dashboard.ndjson through
Kibana > Stack Management > Saved Objects > Import.

### Database Health Dashboard

The dashboard contains six metric cards:

- Current MySQL connections
- Connection utilization percentage
- Buffer pool hit ratio
- Total slow queries
- Total deadlocks
- Current lock waits

It also includes four time-series visualizations:

- Connections over time
- Queries per second
- New slow queries
- Lock waits over time

The metrics are server-wide, not restricted to an individual schema.
Slow query and deadlock totals are cumulative counters.
Delta and rate values depend on valid consecutive samples.

### Alert Configuration

Use Elasticsearch query rules with the
Vendora MySQL Metrics data view.

| Rule | KQL condition |
| --- | --- |
| Vendora MySQL Lock Wait Alert | current_lock_waits > 0 |
| Vendora MySQL Slow Queries Alert | slow_queries_delta >= 5 |
| Vendora MySQL Connection Alert | connection_usage_pct >= 80 |

Common settings:

- Aggregation: Count
- Threshold: Above 0
- Time window: 2 minutes
- Check interval: 1 minute
- Exclude previous matches: Disabled
- Actions: None

The rules must be recreated separately from the dashboard export.

### Validation

The collector successfully indexed three initial MySQL samples.

Baseline measurements included:

- 10 connected threads out of 300 maximum connections
- Approximately 3.33% connection utilization
- Approximately 99.88% cumulative buffer pool hit ratio
- Zero current lock waits
- Zero recorded deadlocks

Lock wait detection was tested using two concurrent transactions
on an isolated InnoDB test table. The alert transitioned from
Active to Recovered.

Slow query detection was tested using 40 SELECT SLEEP(1)
statements with a session-level long_query_time of 0.5 seconds.

Connection alert activation was tested with eight additional
temporary MySQL connections and a temporary threshold of 5%.
The normal monitoring threshold is 80%. Actual saturation
at 80% was not tested.

These tests do not modify application data.

Alerts are displayed inside Kibana.
External notifications and production authentication/TLS
are not configured in this local development environment.


### Observed Test Results

- Current lock waits increased from 0 to 1 and returned to 0.
- Lock wait relationships increased to 1 and returned to 0.
- No deadlocks or lock timeouts occurred during the lock wait test.
- The cumulative slow query counter reached 401 after testing.
- Connected threads increased from 10 to 18 and returned to 10.
- Connection utilization increased from 3.33% to 6%.
- All three alerts transitioned from Active to Recovered.
- The connection alert threshold was restored to 80%.

