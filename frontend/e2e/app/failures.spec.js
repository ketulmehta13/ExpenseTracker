// Failure paths: another user's data stays out of reach, and the app keeps working when the
// ML service or the database can't be reached.
import { createClient } from '@supabase/supabase-js';
import { test, expect } from '../fixtures.js';
import { cleanup, testClient, todayIST, PREFIX } from '../db.js';

const OTHER_USER = '00000000-0000-4000-8000-000000000001';

test.afterAll(cleanup);

test('row level security: another user\'s rows can be neither read nor written', async () => {
    const { client, userId } = await testClient();

    // Every table answers only with the signed-in user's own rows
    for (const table of ['transactions', 'profiles', 'category_budgets', 'accounts', 'savings_goals', 'recurring_rules']) {
        const column = table === 'profiles' ? 'id' : 'user_id';
        const { data, error } = await client.from(table).select(column).limit(200);
        if (error && /does not exist|schema cache/i.test(error.message)) continue; // planning tables not set up
        expect(error, table).toBeNull();
        expect(data.every((r) => r[column] === userId), `${table} leaks other users' rows`).toBe(true);
    }

    // Writing a row for someone else is refused
    const { error: insertError } = await client.from('transactions').insert({
        title: `${PREFIX}not mine`, amount: 1, type: 'EXPENSE', date: todayIST(), notes: '', is_recurring: false, user_id: OTHER_USER,
    });
    expect(insertError?.message).toMatch(/row-level security|violates/i);

    // An update aimed at another user's rows changes nothing
    const { data: updated, error: updateError } = await client
        .from('transactions').update({ title: 'hijacked' }).eq('user_id', OTHER_USER).select('id');
    expect(updateError).toBeNull();
    expect(updated).toEqual([]);

    // Signed out, nothing comes back at all
    const anon = createClient(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: anonRows } = await anon.from('transactions').select('id').limit(1);
    expect(anonRows ?? []).toEqual([]);
});

test('with the ML service down, the dashboard still loads and Quick Add says to add manually', async ({ page }) => {
    // Registered after the fixture's fake, so it wins: every ML call fails at the network
    await page.route('http://ml.e2e.invalid/**', (route) => route.abort('connectionrefused'));
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText('Something went wrong')).toHaveCount(0);

    const input = page.getByPlaceholder('Try: "spent 450 on groceries yesterday"');
    await input.fill('chai 20');
    await input.press('Enter');
    await expect(page.getByText("Quick add isn't available right now. Please add the transaction manually.")).toBeVisible();

    // The manual path still works
    await page.goto('/dashboard/transactions');
    await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible();
    expect(errors).toEqual([]);
});

test('with the database unreachable, a banner explains it and Retry clears it once it is back', async ({ page }) => {
    let down = true;
    await page.route('**/auth/v1/health', (route) => (down ? route.abort('connectionrefused') : route.continue()));

    await page.goto('/dashboard');
    const banner = page.getByRole('status').filter({ hasText: "Can't reach the server right now" });
    await expect(banner).toBeVisible();

    down = false;
    await banner.getByRole('button', { name: 'Retry' }).click();
    await expect(banner).toBeHidden();
});
