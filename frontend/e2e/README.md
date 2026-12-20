# End-to-end tests (Playwright)

The regression guard for the live app's main flows: sign-in, Dashboard, add/edit/delete,
search and filters, Reports, Settings, Quick Add, the 618 px mobile layout, and totals that
agree between the database, Transactions, Reports and Dashboard.

## Setup (once)

1. Create a **dedicated test account** on the site. Its email must contain `e2e` or `test`,
   otherwise the suite refuses to run (a guard against using a real account).
2. Create `frontend/.env.e2e.local` (git-ignored, never commit it):

   ```
   E2E_EMAIL=your-e2e-account@example.com
   E2E_PASSWORD=...
   ```

3. `npm install` and `npx playwright install chromium`.

## Run

```
npm test                  # unit tests (Vitest), no account or server needed
npm run test:e2e          # every E2E test in Chromium, plus the 618 px layout
npm run test:e2e:all      # also Firefox, WebKit (Safari's engine) and a Pixel 7 phone
npm run test:e2e:public   # only the signed-out pages (no account needed)
```

`test:e2e:all` needs the other browsers once: `npx playwright install firefox webkit`.
On GitHub the same run happens on every push to main, once the repository has the secrets
`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `E2E_EMAIL` and `E2E_PASSWORD`.

To use the Google Chrome already installed instead of Playwright's Chromium (whose download
stalled on this PC), set `E2E_CHANNEL=chrome`, e.g. in Git Bash: `E2E_CHANNEL=chrome npm run test:e2e`.

The suite starts its own dev server on port 5181. It talks to the Supabase project in
`.env.local`, as the test account only. Every row it creates (transactions, categories,
accounts, goals, recurring rules, and budgets on its own categories) has a name starting with
`E2E `, and those rows are deleted at the end of the run (also after failures). Profile
name and budget are put back. The ML service is not called: its replies are faked in the
browser (`fixtures.js`), so Quick Add tests check the app's side of the flow.
