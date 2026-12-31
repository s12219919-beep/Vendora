const db = require('../../backend/config/db');
const assert = require('node:assert/strict');

const {
    retryTransaction
} = require('../../backend/services/transactionRetry');

const table = 'vendora_t05_lab.inventory';

let arrived = 0;
let deadlocks = 0;
let releaseBarrier;

const attempts = { A: 0, B: 0 };

const barrier = new Promise(resolve => {
    releaseBarrier = resolve;
});

const timer = setTimeout(releaseBarrier, 10000);

async function run(name, ids) {
    return retryTransaction(async attempt => {
        attempts[name]++;

        const connection = await db.getConnection();
        let commitStarted = false;

        try {
            await connection.query(
                'SET SESSION innodb_lock_wait_timeout = 5'
            );

            await connection.beginTransaction();

            console.log(`Transaction ${name}: attempt ${attempt}`);

            await connection.query(
                `UPDATE ${table} SET stock = stock - 1 WHERE id = ?`,
                [ids[0]]
            );

            if (attempt === 1) {
                arrived++;

                if (arrived === 2) {
                    releaseBarrier();
                }

                await barrier;
            }

            await connection.query(
                `UPDATE ${table} SET stock = stock - 1 WHERE id = ?`,
                [ids[1]]
            );

            commitStarted = true;
            await connection.commit();

            console.log(`Transaction ${name}: COMMITTED`);

        } catch (error) {
            await connection.rollback();

            if (!commitStarted) {
                error.transactionRolledBack = true;
            }

            if (error.code === 'ER_LOCK_DEADLOCK') {
                deadlocks++;
            }

            console.log(
                `Transaction ${name}: ${error.code}, ROLLED BACK`
            );

            throw error;

        } finally {
            connection.release();
        }
    }, `T05-${name}`);
}

async function main() {
    try {
        await db.query(`UPDATE ${table} SET stock = 10`);

        const results = await Promise.allSettled([
            run('A', [1, 2]),
            run('B', [2, 1])
        ]);

        assert(results.every(r => r.status === 'fulfilled'));

        const [rows] = await db.query(
            `SELECT * FROM ${table} ORDER BY id`
        );

        console.table(rows);

        console.log('Deadlocks detected:', deadlocks);
        console.log('Transaction attempts:', attempts);

        assert.equal(deadlocks, 1);
        assert.equal(attempts.A + attempts.B, 3);
        assert.deepEqual(
            rows.map(row => Number(row.stock)),
            [8, 8]
        );

        console.log('Real MySQL deadlock: PASS');
        console.log('Automatic retry: PASS');
        console.log('Both transactions committed: PASS');
        console.log('No duplicate stock deduction: PASS');

        console.log('\nALL TRANSACTION RETRY TESTS PASSED');

    } finally {
        clearTimeout(timer);
        await db.query(`UPDATE ${table} SET stock = 10`);
        await db.end();
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
