const db = require('../../backend/config/db');
const assert = require('node:assert/strict');

const table = 'vendora_t05_lab.inventory';

async function update(connection, id) {
    await connection.query(
        `UPDATE ${table} SET stock = stock - 1 WHERE id = ?`,
        [id]
    );
}

async function finish(connection, name, id) {
    try {
        await update(connection, id);
        await connection.commit();

        console.log(name, 'COMMITTED');
        return 'COMMITTED';

    } catch (error) {
        await connection.rollback();

        console.log(name, error.code, error.errno);
        console.log(name, 'ROLLED BACK');

        return error.code;
    }
}

async function ordered(connection, name) {
    await connection.beginTransaction();

    try {
        await update(connection, 1);
        await update(connection, 2);
        await connection.commit();

        console.log(name, 'COMMITTED');
        return 'COMMITTED';

    } catch (error) {
        await connection.rollback();
        console.log(name, error.code);
        return error.code;
    }
}

async function main() {
    const a = await db.getConnection();
    const b = await db.getConnection();

    try {
        await a.query('SET SESSION innodb_lock_wait_timeout = 5');
        await b.query('SET SESSION innodb_lock_wait_timeout = 5');

        await a.query(`UPDATE ${table} SET stock = 10`);

        console.log('\n=== TEST 1: INTENTIONAL DEADLOCK ===');

        await a.beginTransaction();
        await b.beginTransaction();

        await update(a, 1);
        console.log('Transaction A locked row 1');

        await update(b, 2);
        console.log('Transaction B locked row 2');

        console.log('A requests row 2; B requests row 1');

        const results = await Promise.all([
            finish(a, 'Transaction A', 2),
            finish(b, 'Transaction B', 1)
        ]);

        console.log('Results:', results);

        assert.equal(
            results.filter(r => r === 'ER_LOCK_DEADLOCK').length,
            1
        );

        assert.equal(
            results.filter(r => r === 'COMMITTED').length,
            1
        );

        const [afterDeadlock] = await a.query(
            `SELECT * FROM ${table} ORDER BY id`
        );

        console.table(afterDeadlock);

        assert.deepEqual(
            afterDeadlock.map(r => Number(r.stock)),
            [9, 9]
        );

        console.log('Deadlock detected: PASS');
        console.log('Victim rollback verified: PASS');
        console.log('Data consistency preserved: PASS');

        await a.query(`UPDATE ${table} SET stock = 10`);

        console.log('\n=== TEST 2: CONSISTENT LOCK ORDERING ===');
        console.log('Both transactions lock row 1, then row 2');

        const fixed = await Promise.all([
            ordered(a, 'Transaction A'),
            ordered(b, 'Transaction B')
        ]);

        assert.deepEqual(fixed, ['COMMITTED', 'COMMITTED']);

        const [afterOrdering] = await a.query(
            `SELECT * FROM ${table} ORDER BY id`
        );

        console.table(afterOrdering);

        assert.deepEqual(
            afterOrdering.map(r => Number(r.stock)),
            [8, 8]
        );

        console.log('Both transactions committed: PASS');
        console.log('Deadlock avoided: PASS');
        console.log('Data consistency preserved: PASS');

        console.log('\nALL DEADLOCK TESTS PASSED');

    } finally {
        try {
            await a.rollback();
            await b.rollback();
            await a.query(`UPDATE ${table} SET stock = 10`);
        } finally {
            a.release();
            b.release();
            await db.end();
        }
    }
}

main().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
