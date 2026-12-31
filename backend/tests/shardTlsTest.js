const mysql = require('mysql2/promise');
const fs = require('fs');
const os = require('os');
const path = require('path');

async function main() {

    const servers = [
        [3307, 101, 'shard0-ca.pem'],
        [3308, 102, 'shard1-ca.pem'],
        [3309, 103, 'replica0-ca.pem']
    ];

    const certDir = process.env.SHARD_TLS_CA_DIR ||
        path.join(
            os.homedir(),
            '.config',
            'vendora-sharding',
            'certs'
        );

    for (const [port, expectedId, certificate] of servers) {

        const connection = await mysql.createConnection({
            host: '127.0.0.1',
            port,
            user: 'vendora_catalog',
            password: process.env.SHARD_DB_PASSWORD,
            database: 'vendora_shard',
            ssl: {
                ca: fs.readFileSync(
                    path.join(certDir, certificate)
                ),
                rejectUnauthorized: true,
                verifyIdentity: false
            }
        });

        try {
            const [[server]] = await connection.query(
                'SELECT @@server_id AS server_id'
            );

            const [[tls]] = await connection.query(
                "SHOW SESSION STATUS LIKE 'Ssl_cipher'"
            );

            if (
                Number(server.server_id) !== expectedId ||
                !tls.Value
            ) {
                throw new Error('TLS verification failed');
            }

            console.log('Port:', port);
            console.log('Server ID:', server.server_id);
            console.log('TLS Cipher:', tls.Value);
            console.log('Secure connection: PASS\n');

        } finally {
            await connection.end();
        }
    }

    console.log('ALL TLS CONNECTION TESTS PASSED');
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
