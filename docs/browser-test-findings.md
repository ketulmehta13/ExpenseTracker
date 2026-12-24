# Browser test findings

How it was checked: `frontend/e2e/browser-check.spec.js` opened every page in Chrome, light and
dark, at 375 px (phone), 768 px (tablet) and 1280 px (laptop): 14 pages × 2 themes × 3 widths,
84 screenshots in `frontend/e2e/screenshots/` (git-ignored). On each page it recorded console
errors, horizontal overflow, elements wider than the screen, and tap targets under 44 px on
phones; then the screenshots were looked at by eye. Run it again with
`E2E_SCREENSHOTS=1 E2E_CHANNEL=chrome npx playwright test --project=browser-check`.

Pages: home, login, register, forgot password, 404, dashboard, transactions, reports,
categories, budgets, recurring, goals, accounts, settings.

## Found and fixed

| Where | What was wrong | Fix |
| --- | --- | --- |
| Budgets, Recurring, Goals, Accounts forms | Each keystroke sent focus back to the first field, so typing an amount went into the category select | The form sheet's open effect no longer re-runs on every render |
| Same forms | Error messages stayed after the field was corrected; nothing told screen readers the field was wrong | Errors clear on edit; fields get `aria-invalid` and a described-by message |
| Transactions, 768–1279 px | Period chips were cut off ("All t…") and ran into the Spent / Earned totals | Chips and totals stack until 1280 px |
| Login, Register (375 px) | Sign in / Create account and the Google button were 40–42 px tall | At least 44 px |
| Transactions checkboxes | The 44 px touch area covered the checkbox itself, so clicks landed on the label | The touch area sits behind the control |
| Phones and tablets, all signed-in pages | Several icon buttons, chips and links under 44 px | Raised to 44 px below 1024 px wide (earlier commit 52adfd2) |
| Wide monitors | Content stretched across 1920 px | Capped at 1400 px |
| Landing page | Headline "Your money, in plain English." | "Master your money flow." |

## Checked and fine

- No horizontal scrolling on any page, theme or width.
- No console errors on any page (with the ML service faked as up).
- Dark theme: text, cards, charts and budget colours all read clearly.

## Left as is

- Transactions row actions (Edit / Delete) show on hover with a mouse; on touch screens they are
  always visible. Intentional.
- The landing page's dashboard picture (`dashboard-preview.jpg`) predates the Archly theme.
