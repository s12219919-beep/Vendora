CREATE DATABASE vendora_t02_write_bench_precise;

USE vendora_t02_write_bench_precise;

SET autocommit = 1;

SET @thread_id = (
    SELECT THREAD_ID
    FROM performance_schema.threads
    WHERE PROCESSLIST_ID = CONNECTION_ID()
);

CREATE TABLE orders_without LIKE shopdb_vendora_full.orders;
CREATE TABLE orders_with LIKE shopdb_vendora_full.orders;

ALTER TABLE orders_without
DROP INDEX idx_vendora_orders_status;

CREATE TABLE payments_without LIKE shopdb_vendora_full.payments;
CREATE TABLE payments_with LIKE shopdb_vendora_full.payments;

ALTER TABLE payments_without
DROP INDEX idx_vendora_payments_status_currency_amount;

CREATE TEMPORARY TABLE orders_input ENGINE=InnoDB AS
SELECT *
FROM shopdb_vendora_full.orders
ORDER BY id
LIMIT 100000;

ALTER TABLE orders_input ADD PRIMARY KEY (id);

CREATE TEMPORARY TABLE payments_input ENGINE=InnoDB AS
SELECT *
FROM shopdb_vendora_full.payments
ORDER BY id
LIMIT 100000;

ALTER TABLE payments_input ADD PRIMARY KEY (id);

TRUNCATE TABLE orders_without;



INSERT INTO orders_without
SELECT *
FROM orders_input
ORDER BY id;

SELECT
    1 AS trial,
    'orders' AS table_name,
    'without' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE orders_with;



INSERT INTO orders_with
SELECT *
FROM orders_input
ORDER BY id;

SELECT
    1 AS trial,
    'orders' AS table_name,
    'with' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE payments_without;



INSERT INTO payments_without
SELECT *
FROM payments_input
ORDER BY id;

SELECT
    1 AS trial,
    'payments' AS table_name,
    'without' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE payments_with;



INSERT INTO payments_with
SELECT *
FROM payments_input
ORDER BY id;

SELECT
    1 AS trial,
    'payments' AS table_name,
    'with' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE orders_with;



INSERT INTO orders_with
SELECT *
FROM orders_input
ORDER BY id;

SELECT
    2 AS trial,
    'orders' AS table_name,
    'with' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE orders_without;



INSERT INTO orders_without
SELECT *
FROM orders_input
ORDER BY id;

SELECT
    2 AS trial,
    'orders' AS table_name,
    'without' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE payments_with;



INSERT INTO payments_with
SELECT *
FROM payments_input
ORDER BY id;

SELECT
    2 AS trial,
    'payments' AS table_name,
    'with' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE payments_without;



INSERT INTO payments_without
SELECT *
FROM payments_input
ORDER BY id;

SELECT
    2 AS trial,
    'payments' AS table_name,
    'without' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE orders_without;



INSERT INTO orders_without
SELECT *
FROM orders_input
ORDER BY id;

SELECT
    3 AS trial,
    'orders' AS table_name,
    'without' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE orders_with;



INSERT INTO orders_with
SELECT *
FROM orders_input
ORDER BY id;

SELECT
    3 AS trial,
    'orders' AS table_name,
    'with' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE payments_without;



INSERT INTO payments_without
SELECT *
FROM payments_input
ORDER BY id;

SELECT
    3 AS trial,
    'payments' AS table_name,
    'without' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE payments_with;



INSERT INTO payments_with
SELECT *
FROM payments_input
ORDER BY id;

SELECT
    3 AS trial,
    'payments' AS table_name,
    'with' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE orders_with;



INSERT INTO orders_with
SELECT *
FROM orders_input
ORDER BY id;

SELECT
    4 AS trial,
    'orders' AS table_name,
    'with' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE orders_without;



INSERT INTO orders_without
SELECT *
FROM orders_input
ORDER BY id;

SELECT
    4 AS trial,
    'orders' AS table_name,
    'without' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE payments_with;



INSERT INTO payments_with
SELECT *
FROM payments_input
ORDER BY id;

SELECT
    4 AS trial,
    'payments' AS table_name,
    'with' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;


TRUNCATE TABLE payments_without;



INSERT INTO payments_without
SELECT *
FROM payments_input
ORDER BY id;

SELECT
    4 AS trial,
    'payments' AS table_name,
    'without' AS new_index,
    ROWS_AFFECTED AS inserted_rows,
    ROUND(TIMER_WAIT / 1000000000, 2) AS insert_ms
FROM performance_schema.events_statements_history
WHERE THREAD_ID = @thread_id
AND SQL_TEXT LIKE 'INSERT INTO %'
ORDER BY EVENT_ID DESC
LIMIT 1;
