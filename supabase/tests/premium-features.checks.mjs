// Checks for 20261217000000_budgets_recurring_goals_accounts.sql, shared by the fresh-schema
// test (uuid ids) and the legacy-upgrade test (bigint ids). The caller applies the migration
// (twice) first and passes two existing users.
import assert from 'node:assert/strict';

export async function premiumFeatureChecks({ db, asRole, check, userA, userB }) {
  const as = (user, sql, params) => asRole('authenticated', user, async () => (await db.query(sql, params)).rows);
  const { rows: cats } = await db.query(`SELECT id FROM categories WHERE user_id IS NULL ORDER BY name LIMIT 1`);
  const globalCategory = cats[0].id;

  await check('accounts are private and balances add up from their transactions', async () => {
    const [acc] = await as(userA, `INSERT INTO accounts (name, kind, opening_balance) VALUES ('HDFC', 'bank', 1000) RETURNING id, user_id`);
    assert.equal(acc.user_id, userA);
    await as(userA, `INSERT INTO transactions (user_id, title, amount, type, date, account_id)
                     VALUES ($1, 'Salary', 500, 'INCOME', '2026-12-01', $2), ($1, 'Rent', 300, 'EXPENSE', '2026-12-02', $2)`,
    [userA, acc.id]);
    const [bal] = await as(userA, `SELECT balance::float, transaction_count FROM account_balances WHERE id = $1`, [acc.id]);
    assert.deepEqual(bal, { balance: 1200, transaction_count: 2 });
    assert.equal((await as(userB, `SELECT * FROM account_balances`)).length, 0);
    assert.equal((await as(userB, `SELECT * FROM accounts`)).length, 0);
    // Bob can't book a transaction on Alice's account, even knowing its id
    await assert.rejects(
      as(userB, `INSERT INTO transactions (user_id, title, amount, type, date, account_id)
                 VALUES ($1, 'Sneaky', 5, 'EXPENSE', '2026-12-02', $2)`, [userB, acc.id]),
      /account not found/,
    );
    await assert.rejects(asRole('anon', null, () => db.query('SELECT * FROM accounts')), /permission denied/);
  });

  await check('a budget is one per category, on a category the user can see', async () => {
    const [b] = await as(userA, `INSERT INTO category_budgets (category_id, monthly_limit) VALUES ($1, 5000) RETURNING user_id`, [globalCategory]);
    assert.equal(b.user_id, userA);
    await assert.rejects(
      as(userA, `INSERT INTO category_budgets (category_id, monthly_limit) VALUES ($1, 10)`, [globalCategory]),
      /duplicate key/,
    );
    const [own] = await as(userA, `INSERT INTO categories (name) VALUES ('Alice private') RETURNING id`);
    await assert.rejects(
      as(userB, `INSERT INTO category_budgets (category_id, monthly_limit) VALUES ($1, 10)`, [own.id]),
      /row-level security/,
    );
    assert.equal((await as(userB, `SELECT * FROM category_budgets`)).length, 0);
  });

  await check('recurring generation is idempotent and keeps the day of the month', async () => {
    const [rule] = await as(userA,
      `INSERT INTO recurring_rules (title, amount, type, category_id, frequency, anchor_day, next_date)
       VALUES ('Gym', 999, 'EXPENSE', $1, 'monthly', 31, '2026-01-31') RETURNING id`, [globalCategory]);
    const run = async () => (await as(userA, `SELECT generate_due_recurring('2026-04-01') AS n`))[0].n;
    assert.equal(await run(), 3);
    assert.equal(await run(), 0);
    const dates = await as(userA, `SELECT date::text FROM transactions WHERE recurring_rule_id = $1 ORDER BY date`, [rule.id]);
    assert.deepEqual(dates.map((r) => r.date), ['2026-01-31', '2026-02-28', '2026-03-31']);
    const [next] = await as(userA, `SELECT next_date::text FROM recurring_rules WHERE id = $1`, [rule.id]);
    assert.equal(next.next_date, '2026-04-30');
    // Even if next_date is moved back, a date is never created twice
    await as(userA, `UPDATE recurring_rules SET next_date = '2026-01-31' WHERE id = $1`, [rule.id]);
    assert.equal(await run(), 0);
    // Someone else's run never touches Alice's rules
    assert.equal((await as(userB, `SELECT generate_due_recurring('2026-12-01') AS n`))[0].n, 0);
    await assert.rejects(asRole('anon', null, () => db.query(`SELECT generate_due_recurring()`)), /permission denied/);
  });

  await check('weekly rules step by seven days', async () => {
    await as(userB, `INSERT INTO recurring_rules (title, amount, frequency, anchor_day, next_date)
                     VALUES ('Milk', 70, 'weekly', 1, '2026-03-01')`);
    assert.equal((await as(userB, `SELECT generate_due_recurring('2026-03-20') AS n`))[0].n, 3);
    const [rule] = await as(userB, `SELECT next_date::text FROM recurring_rules WHERE title = 'Milk'`);
    assert.equal(rule.next_date, '2026-03-22');
  });

  await check('savings goals are private', async () => {
    const [goal] = await as(userA, `INSERT INTO savings_goals (name, target_amount, saved_amount) VALUES ('Goa trip', 30000, 5000) RETURNING emoji, user_id`);
    assert.deepEqual(goal, { emoji: '🎯', user_id: userA });
    assert.equal((await as(userB, `SELECT * FROM savings_goals`)).length, 0);
    await assert.rejects(
      as(userB, `INSERT INTO savings_goals (user_id, name, target_amount) VALUES ($1, 'x', 1)`, [userA]),
      /row-level security/,
    );
  });

  await check('deleting an account keeps its transactions; deleting the user removes everything', async () => {
    await as(userA, `DELETE FROM accounts WHERE name = 'HDFC'`);
    const kept = await as(userA, `SELECT account_id FROM transactions WHERE title IN ('Salary', 'Rent')`);
    assert.deepEqual(kept.map((r) => r.account_id), [null, null]);
    await db.query(`DELETE FROM auth.users WHERE id = $1`, [userB]);
    for (const table of ['accounts', 'category_budgets', 'recurring_rules', 'savings_goals']) {
      const { rows } = await db.query(`SELECT count(*)::int AS n FROM ${table} WHERE user_id = $1`, [userB]);
      assert.equal(rows[0].n, 0, `${table} still has rows`);
    }
  });
}
