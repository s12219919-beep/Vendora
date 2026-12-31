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
