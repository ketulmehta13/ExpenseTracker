// Bulk selection on Transactions: select page / all matching, bulk delete with Undo,
// bulk category change. Seeds its own rows and checks the database directly.
import { test, expect } from '../fixtures.js';
import { seed, cleanup, categoryId, testClient, todayIST, PREFIX } from '../db.js';

const tag = `bulk-${Date.now()}`;
const today = todayIST();

const search = (page, text) => page.getByPlaceholder('Search title or category…').fill(text);
const bar = (page) => page.getByRole('toolbar', { name: 'Bulk actions' });
const rowCheckbox = (page, title) => page.getByRole('checkbox', { name: `Select ${PREFIX}${title}`, exact: true });

/** How many of this suite's rows whose title starts with `text` are still in the database. */
async function countInDb(text) {
    const { client } = await testClient();
    const { count, error } = await client.from('transactions')
        .select('id', { count: 'exact', head: true }).like('title', `${PREFIX}${text}%`);
    if (error) throw error;
    return count;
}

test.beforeAll(async () => {
    await cleanup();
    const food = await categoryId('Food');
    const rows = [];
    // 30 expenses: more than one page of 25
    for (let i = 1; i <= 30; i++) {
        rows.push({ title: `${tag} item ${String(i).padStart(2, '0')}`, amount: 100, type: 'EXPENSE', date: today, category_id: food });
    }
    rows.push({ title: `${tag} refund`, amount: 500, type: 'INCOME', date: today, category_id: null });
    await seed(rows);
});

test.afterAll(cleanup);

test('the header checkbox selects the page, then every matching row', async ({ page }) => {
    await page.goto('/dashboard/transactions');
    await search(page, tag);
    await expect(page.getByText(/^31 of \d+ transactions$/)).toBeVisible();

    await page.getByRole('checkbox', { name: 'Select all on this page' }).check();
    await expect(bar(page)).toContainText('25 selected');
    await expect(page.getByText('All 25 on this page selected.')).toBeVisible();

    await page.getByRole('button', { name: 'Select all 31 matching?' }).click();
    await expect(bar(page)).toContainText('31 selected');
    await expect(bar(page)).toContainText('₹3,500.00'); // 30 × ₹100 + ₹500
    await expect(page.getByText('All 31 matching transactions selected.')).toBeVisible();

    // Escape clears the selection
    await page.keyboard.press('Escape');
    await expect(bar(page)).toBeHidden();
});

test('select all matching respects the filters, and changing a filter clears the selection', async ({ page }) => {
    await page.goto(`/dashboard/transactions?q=${encodeURIComponent(tag)}&type=EXPENSE`);
    await expect(page.getByText(/^30 of \d+ transactions$/)).toBeVisible();
    await page.getByRole('checkbox', { name: 'Select all on this page' }).check();
    await page.getByRole('button', { name: 'Select all 30 matching?' }).click();
    await expect(bar(page)).toContainText('30 selected');
    await expect(bar(page)).toContainText('₹3,000.00'); // the income row is filtered out

    // The filters live in the URL, so a refresh keeps them
    await page.reload();
    await expect(page.getByText(/^30 of \d+ transactions$/)).toBeVisible();
    await page.getByRole('checkbox', { name: 'Select all on this page' }).check();
    await expect(bar(page)).toContainText('25 selected');

    await page.getByRole('button', { name: 'This month', exact: true }).click();
    await expect(bar(page)).toBeHidden();
});

test('shift+click selects a range', async ({ page }) => {
    await page.goto(`/dashboard/transactions?q=${encodeURIComponent(`${tag} item`)}`);
    await expect(page.getByText(/^30 of \d+ transactions$/)).toBeVisible();
    const boxes = page.locator('tbody').getByRole('checkbox');
    await boxes.nth(1).check();
    await boxes.nth(4).click({ modifiers: ['Shift'] });
    await expect(bar(page)).toContainText('4 selected');
    await bar(page).getByRole('button', { name: 'Clear selection' }).click();
    await expect(bar(page)).toBeHidden();
});

test('bulk delete can be undone, and nothing is deleted on the server', async ({ page }) => {
    await page.goto(`/dashboard/transactions?q=${encodeURIComponent(`${tag} item 0`)}`);
    await expect(page.getByText(/^9 of \d+ transactions$/)).toBeVisible(); // items 01–09
    await rowCheckbox(page, `${tag} item 01`).check();
    await rowCheckbox(page, `${tag} item 02`).check();
    await bar(page).getByRole('button', { name: 'Delete' }).click();
    await expect(page.getByRole('heading', { name: 'Delete 2 transactions (₹200.00)?' })).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();

    // Removed from the list at once, with a toast offering Undo
    await expect(page.getByText(/^7 of \d+ transactions$/)).toBeVisible();
    await expect(page.getByText(`${PREFIX}${tag} item 01`)).toHaveCount(0);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByText('Restored 2 transactions')).toBeVisible();
    await expect(page.getByText(/^9 of \d+ transactions$/)).toBeVisible();

    // Well after the Undo window: still in the database
    await page.waitForTimeout(7000);
    expect(await countInDb(`${tag} item 01`)).toBe(1);
    expect(await countInDb(`${tag} item 02`)).toBe(1);
});

test('bulk delete is sent once the Undo window ends', async ({ page }) => {
    await page.goto(`/dashboard/transactions?q=${encodeURIComponent(`${tag} item 2`)}`);
    await expect(page.getByText(/^10 of \d+ transactions$/)).toBeVisible(); // items 20–29
    await rowCheckbox(page, `${tag} item 21`).check();
    await rowCheckbox(page, `${tag} item 22`).check();
    await rowCheckbox(page, `${tag} item 23`).check();
    await bar(page).getByRole('button', { name: 'Delete' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText('Deleted 3 transactions')).toBeVisible();

    await expect.poll(() => countInDb(`${tag} item 2`), { timeout: 15_000 }).toBe(7);
    await expect(page.getByText(/^7 of \d+ transactions$/)).toBeVisible();
});

test('bulk category change moves every selected row', async ({ page }) => {
    const travel = await categoryId('Travel');
    await page.goto(`/dashboard/transactions?q=${encodeURIComponent(`${tag} item 1`)}`);
    await expect(page.getByText(/^10 of \d+ transactions$/)).toBeVisible(); // items 10–19
    await rowCheckbox(page, `${tag} item 11`).check();
    await rowCheckbox(page, `${tag} item 12`).check();
    await bar(page).getByRole('button', { name: 'Change category' }).click();
    await page.getByLabel('New category').selectOption({ label: 'Travel' });
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByText('Moved 2 transactions to Travel')).toBeVisible();
    await expect(page.getByRole('row', { name: new RegExp(`${tag} item 11`) })).toContainText('Travel');

    const { client } = await testClient();
    const { data, error } = await client.from('transactions').select('title,category_id')
        .in('title', [`${PREFIX}${tag} item 11`, `${PREFIX}${tag} item 12`]);
    if (error) throw error;
    expect(data).toHaveLength(2);
    data.forEach((row) => expect(String(row.category_id)).toBe(String(travel)));
});
