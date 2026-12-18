// Budgets, accounts and categories: create, edit and delete through the UI, and a budget
// that turns red once spending passes its limit. Everything created is E2E-prefixed and removed.
import { test, expect } from '../fixtures.js';
import { cleanup, seed, seedCategory, testClient, todayIST, PREFIX } from '../db.js';

const tag = `mng-${Date.now()}`;
let planningReady = false;
let budgetCat;

test.beforeAll(async () => {
    await cleanup();
    const { client } = await testClient();
    const { error } = await client.from('category_budgets').select('id').limit(1);
    planningReady = !error;
    budgetCat = await seedCategory(`${tag} snacks`);
    await seed([
        { title: `${tag} chips`, amount: 300, type: 'EXPENSE', date: todayIST(), category_id: budgetCat.id },
        { title: `${tag} samosa`, amount: 600, type: 'EXPENSE', date: todayIST(), category_id: budgetCat.id },
    ]);
});

test.afterAll(cleanup);

const sheet = (page) => page.getByRole('dialog');

test('budgets: a limit below this month\'s spending shows as over budget; edit brings it back; delete removes it', async ({ page }) => {
    test.skip(!planningReady, 'planning migration not applied on this project');
    const name = budgetCat.name;
    await page.goto('/dashboard/budgets');

    // A zero limit is refused before anything is saved
    await page.getByRole('button', { name: 'Add budget' }).first().click();
    await sheet(page).getByLabel('Category').selectOption({ label: name });
    await sheet(page).getByLabel('Monthly limit (₹)').fill('0');
    await sheet(page).getByRole('button', { name: 'Save' }).click();
    await expect(sheet(page)).toContainText('Enter an amount above zero.');

    // ₹900 spent against ₹500: over by ₹400, 180%
    await sheet(page).getByLabel('Monthly limit (₹)').fill('500');
    await sheet(page).getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Budget added')).toBeVisible();
    const row = page.getByRole('listitem').filter({ hasText: name });
    await expect(row).toContainText('₹400.00 over · 180%');
    await expect(row.getByRole('progressbar', { name: `${name} budget used` })).toHaveAttribute('aria-valuenow', '100');

    // A category that has a budget isn't offered again
    await page.getByRole('button', { name: 'Add budget' }).first().click();
    await expect(sheet(page).getByLabel('Category').locator('option', { hasText: name })).toHaveCount(0);
    await sheet(page).getByRole('button', { name: 'Cancel' }).click();

    // Raise it to ₹1,000: ₹100 left, 90% used, "near the limit"
    await row.getByRole('button', { name: `Edit ${name} budget` }).click();
    await sheet(page).getByLabel('Monthly limit (₹)').fill('1000');
    await sheet(page).getByRole('button', { name: 'Save' }).click();
    await expect(row).toContainText('₹100.00 left · 90% used');

    await row.getByRole('button', { name: `Delete ${name} budget` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText(`Removed the ${name} budget`)).toBeVisible();
    await expect(row).toHaveCount(0);
});

test('accounts: add, rename and delete; the balance shows with its sign', async ({ page }) => {
    test.skip(!planningReady, 'planning migration not applied on this project');
    const name = `${PREFIX}${tag} wallet`;
    await page.goto('/dashboard/accounts');

    await page.getByRole('button', { name: 'Add account' }).first().click();
    await sheet(page).getByLabel('Name').fill(name);
    await sheet(page).getByLabel('Current balance (₹)').fill('-250');
    await sheet(page).getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Account added')).toBeVisible();
    const card = page.getByRole('listitem').filter({ hasText: name });
    await expect(card).toContainText('₹250.00');
    await expect(card).toContainText(/[-−]₹250\.00/);

    await card.getByRole('button', { name: `Edit ${name}` }).click();
    await sheet(page).getByLabel('Name').fill(`${name} 2`);
    await sheet(page).getByRole('button', { name: 'Save' }).click();
    await expect(page.getByText('Account updated')).toBeVisible();
    const renamed = page.getByRole('listitem').filter({ hasText: `${name} 2` });
    await expect(renamed).toBeVisible();

    await renamed.getByRole('button', { name: `Delete ${name} 2` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText(`Deleted ${name} 2`)).toBeVisible();
    await expect(renamed).toHaveCount(0);
});

test('categories: create one, a blank name is refused, then delete it', async ({ page }) => {
    const name = `${PREFIX}${tag} books`;
    await page.goto('/dashboard/categories');

    await page.getByRole('button', { name: /New category/ }).first().click();
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByLabel(/^Name/)).toBeVisible(); // still open: nothing was saved

    await page.getByLabel(/^Name/).fill(name);
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByText(`Category "${name}" created!`)).toBeVisible();
    await expect(page.getByText(name, { exact: true })).toBeVisible();

    // No transactions use it, so it is deleted after a plain confirmation
    await page.getByRole('button', { name: `Delete ${name}` }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click();
    await expect(page.getByText(`"${name}" deleted.`)).toBeVisible();
    await expect(page.getByText(name, { exact: true })).toHaveCount(0);
});
