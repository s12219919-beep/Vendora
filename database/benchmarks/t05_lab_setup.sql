CREATE DATABASE IF NOT EXISTS vendora_t05_lab;

CREATE TABLE IF NOT EXISTS vendora_t05_lab.inventory (
    id INT PRIMARY KEY,
    stock INT NOT NULL
) ENGINE=InnoDB;

INSERT IGNORE INTO vendora_t05_lab.inventory
VALUES (1, 10), (2, 10);

GRANT SELECT, UPDATE
ON vendora_t05_lab.inventory
TO 'vendora_app'@'localhost';
