// The visual pass: every page in light and dark, at phone, tablet and laptop widths. Saves a
// screenshot of each to e2e/screenshots/ (git-ignored) and writes what it measured to
// e2e/screenshots/findings.json: console errors, horizontal overflow, elements wider than the
// screen, and tap targets under 44 px on phones. Run: E2E_SCREENSHOTS=1 npx playwright test --project=browser-check
import fs from 'node:fs';
import { test, expect } from './fixtures.js';
import { cleanup, seed, seedCategory, categoryId, testClient, todayIST, PREFIX } from './db.js';

const OUT = 'e2e/screenshots';
const WIDTHS = [375, 768, 1280];
const THEMES = ['light', 'dark'];
const PUBLIC = [['home', '/'], ['login', '/login'], ['register', '/register'], ['forgot-password', '/forgot-password'], ['not-found', '/no-such-page']];
const APP = [
    ['dashboard', '/dashboard'], ['transactions', '/dashboard/transactions'], ['reports', '/dashboard/analytics'],
    ['categories', '/dashboard/categories'], ['budgets', '/dashboard/budgets'], ['recurring', '/dashboard/recurring'],
    ['goals', '/dashboard/goals'], ['accounts', '/dashboard/accounts'], ['settings', '/dashboard/settings'],
];
const findings = [];
let userId = '';

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
    fs.mkdirSync(OUT, { recursive: true });
    await cleanup();
    const { client, userId: id } = await testClient();
    userId = id;
    const today = todayIST();
    const food = await categoryId('Food');
    const snacks = await seedCategory('Snacks');
    await seed([
        { title: 'Salary', amount: 52000, type: 'INCOME', date: today, category_id: null },
        { title: 'Groceries at the market', amount: 1840.5, type: 'EXPENSE', date: today, category_id: food },
        { title: 'Samosa and chai', amount: 960, type: 'EXPENSE', date: today, category_id: snacks.id },
        { title: 'Metro card top-up', amount: 500, type: 'EXPENSE', date: today, category_id: await categoryId('Transport') },
    ]);
    // Planning rows, when the planning tables exist on this project
    await client.from('category_budgets').insert([{ category_id: snacks.id, monthly_limit: 800 }]);
    await client.from('accounts').insert([{ name: `${PREFIX}HDFC savings`, kind: 'bank', opening_balance: 24500 }]);
    await client.from('savings_goals').insert([{ name: `${PREFIX}Goa trip`, target_amount: 30000, saved_amount: 9000, deadline: '2027-06-30' }]);
    const next = new Date(Date.now() + 9 * 86400000).toISOString().slice(0, 10);
    await client.from('recurring_rules').insert([{ title: `${PREFIX}Rent`, amount: 15000, type: 'EXPENSE', frequency: 'monthly', anchor_day: Number(next.slice(8, 10)), next_date: next }]);
});

test.afterAll(async () => {
    fs.writeFileSync(`${OUT}/findings.json`, JSON.stringify(findings, null, 2));
    await cleanup();
});

for (const [group, pages, signedIn] of [['public', PUBLIC, false], ['app', APP, true]]) {
    test.describe(group, () => {
        if (!signedIn) test.use({ storageState: { cookies: [], origins: [] } });

        for (const theme of THEMES) {
            for (const width of WIDTHS) {
                test(`${theme} ${width}px`, async ({ page }) => {
                    test.setTimeout(180_000);
                    await page.setViewportSize({ width, height: width < 768 ? 812 : 900 });
                    await page.addInitScript(([t, id]) => {
                        localStorage.setItem('et-theme', t);
                        localStorage.removeItem('et-last-activity');
                        localStorage.setItem(`et-onboarded:${id}`, '2026-01-01');
                    }, [theme, userId]);
                    const errors = [];
                    page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
                    page.on('pageerror', (err) => errors.push(err.message));

                    for (const [name, path] of pages) {
                        errors.length = 0;
                        await page.goto(path);
                        if (signedIn) await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
                        await page.waitForLoadState('networkidle').catch(() => {});
                        await page.waitForTimeout(400);
                        const m = await page.evaluate((phone) => {
                            const vw = document.documentElement.clientWidth;
                            const offscreen = (el) => {
                                for (let n = el; n; n = n.parentElement) {
                                    const s = getComputedStyle(n);
                                    if (s.display === 'none' || s.visibility === 'hidden') return true;
                                    if (n.tagName === 'ASIDE' && n.getBoundingClientRect().right <= 0) return true;
                                    if (/(auto|scroll|hidden)/.test(s.overflowX) && n !== document.body && n !== document.documentElement) return true;
                                }
                                return false;
                            };
                            const wide = [...document.querySelectorAll('body *')]
                                .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.right > vw + 1 && !offscreen(el.parentElement || el); })
                                .slice(0, 5).map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ').slice(0, 3).join('.')}`);
                            const small = phone ? [...document.querySelectorAll('a[href], button, input[type=checkbox], select, [role=button]')]
                                .filter((el) => {
                                    const r = el.getBoundingClientRect();
                                    if (!r.width || offscreen(el)) return false;
                                    const after = getComputedStyle(el, '::after');
                                    const hit = after.content !== 'none' && after.position === 'absolute' ? 44 : 0;
                                    return Math.max(r.width, hit) < 44 || Math.max(r.height, hit) < 44;
                                })
                                .map((el) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`) : [];
                            return { overflow: document.documentElement.scrollWidth - vw, wide, small };
                        }, width < 768);
                        const file = `${OUT}/${name}-${theme}-${width}.png`;
                        await page.screenshot({ path: file, fullPage: true });
                        findings.push({ page: name, theme, width, ...m, errors: [...new Set(errors)] });
                    }
                });
            }
        }
    });
}
