// Command palette, theme switch, the smarter dashboard and the planning pages (budgets,
// recurring, goals, accounts). The planning tables come from a migration the live project
// may not have yet: then each page must show its "needs a quick setup" state instead of failing.
import { test, expect } from '../fixtures.js';
import { seed, cleanup, categoryId, testClient, todayIST, PREFIX } from '../db.js';

const tag = `plan-${Date.now()}`;
let planningReady = false;

test.beforeAll(async () => {
    await cleanup();
    const { client } = await testClient();
    const { error } = await client.from('recurring_rules').select('id').limit(1);
    planningReady = !error;
    const food = await categoryId('Food');
    await seed([
        { title: `${tag} thali`, amount: 450, type: 'EXPENSE', date: todayIST(), category_id: food },
        { title: `${tag} pizza`, amount: 900, type: 'EXPENSE', date: todayIST(), category_id: food },
    ]);
});

test.afterAll(cleanup);

test('Ctrl+K opens the palette: go to a page, search transactions, Escape closes', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.keyboard.press('Control+k');
    const input = page.getByRole('combobox', { name: 'Command' });
    await expect(input).toBeFocused();
    await input.fill('budg');
    await expect(page.getByRole('option', { name: 'Budgets' })).toBeVisible();
    await page.keyboard.press('ArrowDown'); // past "Search transactions for…"
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/dashboard\/budgets$/);

    await page.getByRole('button', { name: 'Search and commands' }).click();
    await input.fill(`${tag} pizza`);
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/dashboard\/transactions\?q=/);
    await expect(page.getByText(`${PREFIX}${tag} pizza`).filter({ visible: true })).toHaveCount(1);

    await page.keyboard.press('Control+k');
    await expect(input).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(input).toBeHidden();
});

test('the palette adds an expense and switches the theme, which survives a reload', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.keyboard.press('Control+k');
    await page.getByRole('combobox', { name: 'Command' }).fill('add exp');
    await page.keyboard.press('ArrowDown'); // past "Search transactions for…"
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: '+ Add Expense' })).toBeVisible();
    await page.getByRole('button', { name: 'Close' }).click();

    await page.getByRole('button', { name: 'Switch to dark theme' }).click();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/dark/);
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await expect(page.locator('html')).not.toHaveClass(/dark/);
});

test('the dashboard explains this month in plain words', async ({ page }) => {
    await page.goto('/dashboard');
    const glance = page.getByRole('region', { name: 'This month at a glance' });
    await expect(glance).toBeVisible();
    await expect(glance).toContainText('Daily average');
    await expect(glance).toContainText('Biggest expense');
    await expect(glance.getByRole('list', { name: 'Top categories this month' })).toContainText('Food');
});

for (const [path, heading, feature] of [
    ['/dashboard/budgets', 'Budgets', 'Budgets'],
    ['/dashboard/recurring', 'Recurring', 'Recurring transactions'],
    ['/dashboard/goals', 'Goals', 'Savings goals'],
    ['/dashboard/accounts', 'Accounts', 'Accounts'],
]) {
    test(`${heading} page loads (or asks for setup)`, async ({ page }) => {
        await page.goto(path);
        await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();
        if (planningReady) {
            await expect(page.getByText(`${feature} needs a quick setup`)).toHaveCount(0);
            await expect(page.getByRole('button', { name: /^Add / }).first()).toBeVisible();
        } else {
            await expect(page.getByText(`${feature} needs a quick setup`)).toBeVisible();
        }
    });
}

test('goals: add one, put money in, see the monthly amount needed', async ({ page }) => {
    test.skip(!planningReady, 'planning migration not applied on this project');
    await page.goto('/dashboard/goals');
    await page.getByRole('button', { name: 'Add goal' }).click();
    await page.getByLabel('Name').fill(`${PREFIX}${tag} trip`);
    await page.getByLabel('Target (₹)').fill('12000');
    const deadline = new Date(Date.now() + 200 * 86400000).toISOString().slice(0, 10);
    await page.getByLabel('Deadline (optional)').fill(deadline);
    await page.getByRole('button', { name: 'Save' }).click();
    const card = page.getByRole('listitem').filter({ hasText: `${tag} trip` });
    await expect(card).toContainText('/month needed');
    await card.getByRole('button', { name: 'Add money' }).click();
    await page.getByLabel('Amount (₹)').fill('3000');
    await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
    await expect(card.getByRole('img', { name: /25% saved/ })).toBeVisible();
});

test('recurring: a monthly rule started in the past fills in its dates once', async ({ page }) => {
    test.skip(!planningReady, 'planning migration not applied on this project');
    const { client } = await testClient();
    const today = todayIST();
    const [y, m] = today.split('-').map(Number);
    const twoMonthsAgo = `${m <= 2 ? y - 1 : y}-${String(((m + 9) % 12) + 1).padStart(2, '0')}-01`;
    await page.goto('/dashboard/recurring');
    await page.getByRole('button', { name: 'Add rule' }).click();
    await page.getByLabel('Name').fill(`${PREFIX}${tag} rent`);
    await page.getByLabel('Amount (₹)').fill('100');
    await page.getByLabel('Next date').fill(twoMonthsAgo);
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText(/Added 3 recurring transactions/)).toBeVisible();
    // Running again (a reload) adds nothing more
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'Recurring' })).toBeVisible();
    const { count } = await client.from('transactions').select('id', { count: 'exact', head: true }).eq('title', `${PREFIX}${tag} rent`);
    expect(count).toBe(3);
});
