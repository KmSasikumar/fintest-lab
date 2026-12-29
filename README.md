# FinTest Lab

I built FinTest Lab as my FinMaverick Financial Product Testing assignment. It is a
small finance app — an EMI calculator, a SIP calculator, and an expense tracker —
built the way I test financial products: strict validation on every input, money
math that is exact to the paise, and an automated test suite covering the cases
where finance apps usually break.

**Live demo:** deploy this folder as-is to GitHub Pages (static site, no build step).

## What I built

- **EMI calculator** — reducing-balance loan with a full month-by-month schedule.
  Interest is rounded monthly and the final instalment is adjusted, so the schedule
  always closes at exactly ₹0.00.
- **SIP calculator** — monthly investment estimate with invested-vs-gain split,
  clearly labelled as an estimate, never a guarantee.
- **Expense tracker** — add/delete expenses with category totals, saved in your
  browser (localStorage). Every field is validated and all errors show at once:
  try a negative amount, 3 decimal places, a future date, or 29 Feb 2026.

## Decisions I made, and why

- **Totals are summed in integer paise**, not floats — so ₹0.10 + ₹0.20 is exactly
  ₹0.30. Float drift in a total is a trust bug, not a rounding detail.
- **Zero interest is a real case**, not an error: a 0% loan splits the principal
  evenly instead of dividing by zero in the EMI formula.
- **Bad input clears the old result.** A stale EMI sitting next to an error message
  is how users act on wrong numbers.
- **Dates are validated as real calendar dates** — 29 Feb 2026 is rejected,
  29 Feb 2024 is accepted, and a due date anchored on 31 Jan lands on 28/29 Feb
  instead of spilling into March.
- **Expense titles are escaped before rendering**, so a title containing HTML or a
  script tag displays as text and never executes.
- **Corrupted local storage cannot crash the page** — stored data is re-validated
  on load and anything invalid is dropped.

## Run it

```bash
# any static server works; ES modules need http, not file://
python3 -m http.server 8000
# open http://localhost:8000
```

## Test it

```bash
node --test   # 31 tests, no dependencies to install
```

The suite covers money rounding (half-paise, float traps), EMI/SIP edge cases
(zero/negative/absurd inputs, schedule closing at ₹0.00, principal parts summing
back to the loan), leap-year and month-end date logic, expense validation
(all-fields-at-once errors), and expense summaries (empty list, exact paise totals).
The page and the tests import the same logic from `lib/finance.js`, so what is
tested is exactly what runs.

## Structure

```
index.html        page markup
styles.css        responsive styles (clean at 390 px, no horizontal scroll)
app.js            UI wiring, rendering, localStorage
lib/finance.js    pure finance logic — calculators, validation, dates
test/finance.test.js   automated tests (node --test)
TEST-PLAN.md      my financial-product test strategy, 32 sample test cases,
                  bug-report template and 3 sample bug reports
```

## Honest limitations

This is a front-end demo: expenses live in one browser, there is no account,
login, or server. The payment/auth/API test cases in TEST-PLAN.md (double-submit,
idempotency, session handling, IDOR) are written for a live backend and are the
first ones I would run against a staging environment.

— Sasi Kumar Yadav
