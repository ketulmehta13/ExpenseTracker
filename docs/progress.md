# Progress: finish, polish, test, push

Stack found: React 19 + Vite 8, Tailwind v4 (CSS-first), react-router 7, recharts, Supabase JS
(auth + Postgres with RLS), Playwright E2E against the live test account; ml-service is FastAPI
(Python 3.13) with pytest, ruff and evaluation gates; migrations are replayed in CI with PGlite.

Last updated: 24 Dec 2026.

## DONE
- Archly theme, light and dark (153100e). Settings: header name updates on save, Cancel (72909c4).
- Responsive pass: content capped at 1400px, 44px touch targets on phones and tablets, instant
  Google button, theme toggle on the auth pages (52adfd2).
- Banner for an unreachable or paused database, retrying on its own (0d5aeeb).
- Vitest unit tests: formatting, budget status, recurring dates, goals, categories, periods,
  auth messages (ca25d11).
- E2E: budgets, accounts, categories, row level security, ML service down, database down
  (4a6c07b). Every environment variable documented (67365b3).
- Forms on Budgets / Recurring / Goals / Accounts: focus no longer jumps back to the first field
  on each keystroke; errors clear on edit; too-large amounts refused. Overall monthly limit
  ("All spending") on Budgets with a warning after an expense passes it (913e227).
- Landing headline "Master your money flow." (a71c4ce). Screenshot pass of every page, light
  and dark, at 375 / 768 / 1280, and its fixes (see docs/browser-test-findings.md).
- Firefox, WebKit and Pixel 7 Playwright projects; CI runs unit tests, and E2E on main once the
  secrets exist.

## IN PROGRESS
- Firefox: a few tests time out in full runs (Transactions slow to load on this PC); they pass alone.

## TODO
- (none) See `docs/final-report.md` and `docs/browser-test-findings.md`.

## BLOCKED
- E2E in CI needs repository secrets: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`,
  `E2E_EMAIL`, `E2E_PASSWORD` (GitHub → Settings → Secrets and variables → Actions). Until then
  the job is skipped with a notice.
