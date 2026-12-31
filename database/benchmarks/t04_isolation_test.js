const db = require('../../backend/config/db');
const assert = require('node:assert/strict');

const table = 'vendora_t05_lab.inventory';

async function test(level, expected) {
    const a = await db.getConnection();
    const b = await db.getConnection();

    try {
        await b.query(`UPDATE ${table} SET stock = 10 WHERE id = 1`);

        await a.query(
            `SET SESSION TRANSACTION ISOLATION LEVEL ${level}`
        );

        await a.beginTransaction();

        const [first] = await a.query(
            `SELECT stock FROM ${table} WHERE id = 1`
        );

        await b.beginTransaction();

        await b.query(
            `UPDATE ${table} SET stock = 9 WHERE id = 1`
        );

        const [uncommitted] = await a.query(
            `SELECT stock FROM ${table} WHERE id = 1`
        );

        await b.commit();

        const [second] = await a.query(
            `SELECT stock FROM ${table} WHERE id = 1`
        );

        await a.commit();

        const [latest] = await a.query(
            `SELECT stock FROM ${table} WHERE id = 1`
        );

        console.log('\nIsolation level:', level);
        console.log('Session A first read:', first[0].stock);
        console.log('Before Session B commit:', uncommitted[0].stock);
        console.log('After Session B commit:', second[0].stock);
        console.log('After Session A commit:', latest[0].stock);

        assert.equal(Number(first[0].stock), 10);
        assert.equal(Number(uncommitted[0].stock), 10);
        assert.equal(Number(second[0].stock), expected);
        assert.equal(Number(latest[0].stock), 9);

        console.log('Dirty read prevented: PASS');
        console.log('Isolation behavior: PASS');

    } finally {
        try {
            await a.rollback();
            await b.rollback();
            await b.query(
                `UPDATE ${table} SET stock = 10 WHERE id = 1`
            );
        } finally {
            a.release();
            b.release();
        }
    }
}

async function main() {
    try {
        await test('REPEATABLE READ', 10);
        await test('READ COMMITTED', 9);

        console.log('\nALL ISOLATION TESTS PASSED');
    } finally {
        await db.end();
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
