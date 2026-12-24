# Final report: finish, polish, test, push

December 2026. Everything below is on `main`.

## What was finished and fixed

**Theme and layout**
- Archly theme in light and dark: one set of colour tokens, charts that follow the theme, theme
  toggle on every page including sign-in and the landing page. The saved choice keeps the
  existing `et-theme` key.
- Responsive pass: phones (360–390 px), tablets (768), laptops (1024–1440) and monitors (1920,
  content capped at 1400 px). Touch targets of 44 px on phones and tablets.
- Landing page headline: "Master your money flow."

**Budgets and planning**
- Overall monthly limit: Budgets → Add budget → "All spending". Shown as its own card (amber
  from 75%, red when over), and saving an expense past it shows a warning; within 10% it says
  what's left. It is the same value as the monthly budget in Settings and on the Dashboard.
- The form bug on Budgets, Recurring, Goals and Accounts: focus jumped back to the first field
  on every keystroke. Fixed; errors also clear when a field is edited, and amounts too large to
  store are refused with a clear message.

**Quality**
- Banner when the database can't be reached (a free Supabase project pauses when idle): it
  explains, retries on its own, and has a Retry button.
- Sign-in: the Google button shows at once instead of after a few seconds.
- Category form and actions labelled for screen readers.
- Every environment variable documented in `.env.example` and `ml-service/.env.example`.
- Row level security: every table answers only with the signed-in user's rows (checked by a test).
  No `service_role` key in the frontend.

## Tests

| Suite | Result |
| --- | --- |
| Unit tests (Vitest, new) | 52 passed |
| E2E Chromium (public, signed-in, 618 px) | 57 of 57 after one test fix |
| E2E Firefox | 52 of 55 in the full run; the 3 passed when run again on their own |
| E2E WebKit | all passed after one test fix |
| E2E phone (Pixel 7) | all passed once the signed-out tests ran without a saved sign-in |
| Screenshot pass, 84 shots | no overflow, no console errors; findings in `docs/browser-test-findings.md` |

New E2E tests cover: budgets (create, over budget, edit, delete), the overall monthly limit and
its warning, accounts, categories, forms keeping focus while typing, another user's rows being
unreadable and unwritable, the ML service down, and the database down.

**Not fully met:** three clean runs in a row on every browser. Chromium, WebKit and the phone are
green; in Firefox on this PC the Transactions list sometimes takes over 10 seconds to load in a
full run, so a few tests time out there and pass on their own. It did not show in other
browsers; to look at next with a Firefox trace (`test-results/`).

## BLOCKED: needs you

E2E in GitHub Actions. The job is in `.github/workflows/ci.yml` and skips itself until these
repository secrets exist. GitHub → the repository → Settings → Secrets and variables → Actions →
New repository secret, four times:

- `VITE_SUPABASE_URL`: the same value as in `frontend/.env.local`
- `VITE_SUPABASE_ANON_KEY`: the same value as in `frontend/.env.local`
- `E2E_EMAIL`, `E2E_PASSWORD`: the test account from `frontend/.env.e2e.local`

Then it runs on every push to main, in Chromium, Firefox, WebKit and on a phone.

## New dependencies and variables

- `vitest` (dev dependency), with `npm test`.
- Playwright Firefox and WebKit browsers: `npx playwright install firefox webkit` (local only;
  CI installs them itself). New scripts: `npm run test:e2e:all`.
- No new environment variables for the app. Documented: `E2E_EMAIL`, `E2E_PASSWORD`,
  `E2E_CHANNEL`, the edge-function secrets, and the ML service's OCR and chatbot settings.
- No new database migration: the overall limit uses the existing `profiles.monthly_budget`.

## Commits

- 52adfd2 fix: responsive layouts and touch targets, instant Google button, auth theme toggle
- 0d5aeeb feat: explain an unreachable or paused database with a retrying banner
- ca25d11 test: unit tests for formatters, budgets, recurring dates, goals and categories
- 4a6c07b test(e2e): budgets, accounts, categories, row level security and outage paths
- 67365b3 docs: document every environment variable and track progress
- 913e227 feat(budgets): overall monthly limit with a warning past it; fix form focus jumping
- 094a4b1 test(e2e): Firefox, WebKit and phone projects, screenshot pass, E2E in CI
- a71c4ce style(landing): headline reads "Master your money flow"
- 0fbec36 test(e2e): run signed-out pages on the phone without a saved sign-in; exact heading match
- and the commit with this report, the browser findings and the last layout fixes
