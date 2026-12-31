
CREATE DATABASE IF NOT EXISTS vendora_monitoring;

CREATE PROCEDURE vendora_monitoring.read_lock_metrics()
SQL SECURITY DEFINER
READS SQL DATA
SELECT
    NAME AS metric_name,
    `COUNT` AS metric_value
FROM information_schema.INNODB_METRICS
WHERE NAME IN ('lock_deadlocks', 'lock_timeouts')
AND STATUS = 'enabled'

UNION ALL

SELECT
    'lock_wait_relationships',
    COUNT(*)
FROM performance_schema.data_lock_waits;

CREATE USER 'vendora_monitor'@'localhost'
IDENTIFIED WITH auth_socket AS 'jana';

GRANT EXECUTE
ON PROCEDURE vendora_monitoring.read_lock_metrics
TO 'vendora_monitor'@'localhost';

