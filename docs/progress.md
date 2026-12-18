# Progress: finish, polish, test, push

Stack found: React 19 + Vite 8, Tailwind v4 (CSS-first), react-router 7, recharts, Supabase JS
(auth + Postgres with RLS), Playwright E2E against the live test account; ml-service is FastAPI
(Python 3.13) with pytest, ruff and evaluation gates; migrations are replayed in CI with PGlite.

Last updated: 18 Dec 2026.

## DONE
- Archly theme, light and dark: tokens in `frontend/src/index.css`, Inter + JetBrains Mono,
  no-flash script in `index.html`, dot-grid canvas, one categories file (`src/lib/categories.js`),
  charts read colours from CSS and redraw on theme change (commit 153100e).
- Settings: the header name updates on save, Cancel button (72909c4).

## IN PROGRESS
- Responsive pass (phones 360–390, tablets 768, laptops 1024–1440, monitors 1920): content capped
  at 1400px, touch targets ≥ 44px on phones and tablets, long email truncates, shorter search
  placeholder. Google button shows at once (cached provider setting). Theme toggle top-right on
  the auth pages.

## TODO
1. Quality pass: unused files, console errors, `.env.example` completeness, a "service waking up"
   state for a paused Supabase project.
2. Frontend unit tests (Vitest): currency/date formatting, budget status, category mapping,
   recurring dates, goal plan.
3. Browser check of every page in light and dark at 375 / 768 / 1280; findings in
   `docs/browser-test-findings.md`, screenshots in `frontend/e2e/screenshots/` (git-ignored).
4. E2E: failure paths (wrong password, invalid amount, over budget, another user's data,
   ML service down); Chromium full suite, Firefox / WebKit / mobile on the cross-browser set;
   three clean runs.
5. CI: add frontend unit tests and an E2E job.
6. `docs/final-report.md`.

## BLOCKED
(none yet)
