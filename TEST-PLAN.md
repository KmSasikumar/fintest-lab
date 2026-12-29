# Test Plan — Financial Product Testing

**By Sasi Kumar Yadav** · Financial Product Testing Intern assignment, FinMaverick

I am a full-stack developer, and I test financial products the way I build them:
I assume the money math is where trust is won or lost. A button that is slightly
misaligned costs a user a second. An EMI that is off by ₹40 a month, a balance
that never reaches zero, or a total that drifts by a paise costs the company
the user's trust — and in finance, that is the product.

This plan is how I would test a fintech product (payments, lending, investing,
or expense/budgeting features). Alongside it I built **FinTest Lab**, a working
EMI/SIP calculator and expense tracker in this repository, with an automated
test suite covering the exact cases in this plan. Where I give an example below,
you can run it in the demo and watch it behave.

---

## 1. What I test first, and why

My order of priority for any financial product:

1. **Money correctness** — calculations, rounding, totals, balances. Wrong money
   numbers are severity-1, always.
2. **Data integrity** — nothing saved twice, nothing lost, nothing half-saved
   when a request fails midway.
3. **Auth and session safety** — the wrong person seeing or moving money is the
   worst bug a fintech can ship.
4. **Validation and error handling** — every bad input gets a clear message and
   changes nothing.
5. **API contract** — the app and server agree on amounts, statuses and errors,
   including when the server says no.
6. **Performance under load** — salary day and market-open spikes are real.
7. **Usability, accessibility, mobile** — most Indian users are on a phone,
   often a budget Android on a slow network.

## 2. Scope

**In scope:** core user journeys (sign up, login, KYC steps where applicable,
add money / pay / invest / borrow flows), calculators and projections,
transaction history and statements, notifications, error and empty states,
session handling, and the APIs behind all of it.

**Out of scope for a first pass** (I flag these for the team instead of silently
skipping): third-party bank/NBFC settlement internals, regulatory reporting
formats, and penetration testing beyond basic security checks — those need
specialist access and sign-off.

**Entry criteria:** a build deployed to a test environment with seeded test
users and test money, requirements or at least acceptance criteria for the
feature, and a way to reset data between runs.
**Exit criteria:** all P1 test cases pass, no open severity-1 or severity-2
bugs, regression suite green, and known issues documented with workarounds.

## 3. Test strategy by area

### 3.1 Functional testing
- Walk every happy path end to end, then every branch: success, decline,
  timeout, user cancels midway, user goes back and resubmits.
- **Double-submit test on every money action:** double-tap Pay, refresh during
  processing, back-button after success. The user must be charged exactly once.
  I check the transaction list and balance, not just the success screen.
- State transitions: pending → success / failed / reversed. A transaction stuck
  in "pending" forever is a bug even if the money is right.
- Empty states (no transactions, no expenses), first-time user, and a user with
  a long history (pagination, search, filters, date ranges).

### 3.2 Money, rounding and edge cases — where I spend the most time
- **Zero, negative, blank, and text** in every amount field. Zero-amount
  transactions must be rejected, not processed.
- **Rounding:** half-paise cases (₹1.005 → ₹1.01), interest rounded monthly vs
  at the end, and the final instalment adjusted so a loan closes at exactly
  ₹0.00 — I have seen schedules end at ₹0.03 or −₹0.01 and confuse everyone.
- **Float traps:** 0.1 + 0.2 must total 0.30. I verify totals are summed in
  integer paise (or a decimal type), never raw floats. My demo does this and
  the test suite proves it.
- **Boundaries:** minimum and maximum amounts (₹1, daily limit, limit + ₹1),
  maximum tenure, rate = 0% (division-by-zero in the EMI formula), very high
  rates, single-month loans, 1-paise amounts.
- **Dates:** 29 Feb in leap and non-leap years, month-end due dates (31 Jan →
  28/29 Feb, not 3 Mar), future-dated entries, year boundaries, and timezone
  edges around midnight IST.
- **Currency display:** Indian digit grouping (₹1,00,000.00, not ₹100,000.00),
  consistent 2-decimal display, negative amounts shown clearly.
- **Projections labelled as projections:** a SIP estimate must never read like a
  guaranteed return. I test the wording, not just the number.

### 3.3 Auth and session
- Login with wrong password, locked account after repeated failures, OTP expiry
  and OTP reuse, resend-OTP rate limiting.
- Session timeout: leave the app idle, then attempt a money action — it must
  ask for re-authentication, not silently succeed or crash.
- Logout actually ends the session: back-button and direct URL after logout
  must not show account data.
- One user's token must never read another user's data (I test this at the API
  level by swapping IDs — basic IDOR check).
- Password reset links expire and work once; sensitive actions (change bank
  account, change mobile number) ask for re-verification.

### 3.4 API testing
- Status codes and error bodies for bad input (400 with a useful message, not
  500), unauthenticated calls (401), and forbidden access (403).
- **Idempotency:** send the same payment request twice with the same
  idempotency key — one transaction, same response. This is the server-side
  twin of the double-tap test.
- Amount tampering: modify the amount in the request payload and confirm the
  server recomputes or rejects — the client is never trusted with money.
- Contract checks: field names, types (amount as string vs number), pagination
  shape, and that error responses never leak stack traces or internal IDs.
- Slow and failing dependencies: bank/UPI gateway timeout must produce a clear
  "pending / failed, money safe" state, never a duplicate debit on retry.

### 3.5 Performance
- Page/API response times on a mid-range Android and 4G throttling; calculators
  must feel instant, statements with 1,000+ rows must paginate, not freeze.
- Load behaviour around predictable spikes (salary day, market open, offer
  expiry): queueing and graceful "try again" beats timeouts and duplicates.
- Large inputs: maximum-length titles, 10,000-row exports, long histories.

### 3.6 Security basics (within a tester's remit)
- Input fields resist script injection: a title like `<script>alert(1)</script>`
  is stored and displayed as text, never executed. SQL-injection strings in
  search/login fields change nothing.
- Sensitive data is masked where it should be (account numbers, card digits),
  never present in URLs, logs, or error messages.
- HTTPS everywhere, secure cookie flags, and no account data cached after logout
  on a shared device.
- Rate limiting on login, OTP and money endpoints.

### 3.7 Regression
- Every bug I report gets a regression test case added to the suite before it
  is closed — a bug that came back once will come back again.
- Smoke suite (login, core money flow, balance/history) runs on every build;
  full regression before release. Calculator formulas are covered by automated
  unit tests so a formula change fails loudly in CI, not silently in production.
- I re-test fixed bugs on the exact build that claims the fix, plus the
  neighbouring flows the fix touched.

### 3.8 Mobile, accessibility, usability
- 360–430 px widths first: no horizontal scroll, tap targets big enough,
  numeric keypad for amount fields, forms usable one-handed.
- Screen-reader labels on inputs, errors announced and tied to their fields,
  colour is never the only signal (success/failure also has text/icon).
- Error messages say what happened and what to do next, in plain words —
  "Amount must be greater than 0", never "Invalid input" or an error code.

## 4. Sample test cases

From the suite I would run on a product like FinTest Lab. Expected results are
exact — "should work" is not an expected result.

| ID | Area | Scenario / input | Expected result | Priority |
|----|------|------------------|-----------------|----------|
| TC-01 | EMI | ₹1,00,000 at 12% for 12 months | EMI = ₹8,884.88; total payable ≈ ₹1,06,618.53 | P1 |
| TC-02 | EMI | 0% interest, ₹12,000 / 12 months | EMI = ₹1,000.00, interest ₹0, no error/division-by-zero | P1 |
| TC-03 | EMI | Any valid loan, view full schedule | Final balance exactly ₹0.00; principal parts sum to loan amount | P1 |
| TC-04 | EMI | Principal = 0 and principal = −5,000 | Rejected: "Principal must be greater than 0"; no result shown | P1 |
| TC-05 | EMI | Rate = −1% and rate = 101% | Rejected with a specific message for each | P2 |
| TC-06 | EMI | Tenure = 12.5, 0, and 601 months | Rejected: whole months between 1 and 600 | P2 |
| TC-07 | EMI | Blank principal field, submit | Clear error; previous result cleared, no "NaN" anywhere | P1 |
| TC-08 | SIP | ₹5,000/mo, 0% return, 10 years | Value = ₹6,00,000 exactly; gain ₹0 | P1 |
| TC-09 | SIP | ₹5,000/mo, 12% return, 10 years | Value ≈ ₹11,61,695; invested ₹6,00,000; labelled an estimate | P1 |
| TC-10 | SIP | Negative return −10%, 5 years | Value below invested, above zero; loss shown, no crash | P2 |
| TC-11 | SIP | Monthly amount 0 / negative | Rejected: "Monthly amount must be greater than 0" | P1 |
| TC-12 | Money | Add expenses ₹0.10 and ₹0.20 | Total shows ₹0.30 exactly (no 0.30000000004) | P1 |
| TC-13 | Money | Amount ₹1.005 rounding | Rounds half-up to ₹1.01 consistently everywhere | P2 |
| TC-14 | Money | Amount with 3 decimals (₹10.999) | Rejected: at most 2 decimal places | P2 |
| TC-15 | Expense | Valid expense, all fields | Saved once, appears in list, totals and category split update | P1 |
| TC-16 | Expense | All fields invalid at once | Every field shows its own error in one submit; nothing saved | P2 |
| TC-17 | Expense | Future date | Rejected: "An expense cannot be dated in the future" | P2 |
| TC-18 | Dates | 29 Feb 2026 vs 29 Feb 2024 | 2026 rejected as not a real date; 2024 accepted | P1 |
| TC-19 | Dates | Due date 31 Jan + 1 month | Lands 28 Feb (29 Feb in a leap year), never 3 Mar | P1 |
| TC-20 | Expense | Delete an expense | Removed once; total/average/category totals recomputed correctly | P1 |
| TC-21 | Expense | Empty list | Total ₹0.00, average ₹0.00, friendly empty state — no NaN | P2 |
| TC-22 | Expense | Title = `<script>alert(1)</script>` | Displayed as plain text; no script executes | P1 |
| TC-23 | Payment | Double-tap Pay / resubmit after success | Exactly one debit, one transaction record | P1 |
| TC-24 | Payment | Same request retried with same idempotency key | One transaction; same response returned | P1 |
| TC-25 | Payment | Amount modified in API payload | Server rejects or recomputes; tampered amount never processed | P1 |
| TC-26 | Auth | Wrong password repeatedly | Account locks / rate-limited; correct password still handled per policy | P1 |
| TC-27 | Auth | Idle session, then attempt payment | Re-authentication required; payment not executed silently | P1 |
| TC-28 | Auth | Logout, then back-button / direct URL | No account data visible; redirected to login | P1 |
| TC-29 | Auth | User A's token requesting user B's transactions | 403/404; no data leaked | P1 |
| TC-30 | API | Malformed body, missing fields, wrong types | 400 with useful message; no 500, no stack trace | P2 |
| TC-31 | Performance | Statement with 1,000+ transactions on 4G | Paginated, first screen < 3s, no freeze | P2 |
| TC-32 | Mobile | Full flow at 390 px width | No horizontal scroll; numeric keypad on amounts; errors readable | P2 |

TC-01 to TC-22 and TC-32 are implemented and passing in this repository —
TC-01–TC-21 as automated tests (`node --test`, 31 tests), the rest verified in
the running demo. TC-23 to TC-31 need a live backend and are the first cases I
would run against FinMaverick's staging environment.

## 5. How I report bugs

A bug report should let a developer reproduce the issue without asking me a
single question. My template:

```markdown
**Title:** [Area] Short, specific summary (what + where)
**Severity:** S1 blocker / S2 major / S3 minor / S4 cosmetic
**Priority:** P1 fix now / P2 this sprint / P3 backlog
**Environment:** Build/version, device, OS, browser, network, test account
**Preconditions:** State needed before starting
**Steps to reproduce:**
1. ...
2. ...
**Expected result:** What should happen (exact values for money)
**Actual result:** What happened (exact values, error text)
**Evidence:** Screenshot / screen recording / API request-response
**Impact:** Who is affected and how badly (money wrong? data lost? cosmetic?)
**Regression:** Worked in build X / never worked / unknown
```

### Sample bug 1 — money correctness (the kind I hunt first)
**Title:** [EMI] Loan schedule ends with ₹0.03 balance instead of ₹0.00
**Severity:** S2 · **Priority:** P1
**Environment:** FinTest Lab build 1.0, Chrome on Android, 390 px
**Steps:** 1) EMI: principal ₹99,999, rate 13.75%, tenure 37 months.
2) Calculate. 3) Open the month-by-month schedule and read the last row.
**Expected:** Final balance ₹0.00; final instalment adjusted for rounding.
**Actual:** Final balance ₹0.03; total payable does not match EMI × 37.
**Impact:** User sees money still owed after the last instalment; support
tickets and loss of trust in every other number on the screen.
**Fix direction:** Round interest monthly and adjust the final instalment so
principal parts sum exactly to the loan amount. (Implemented and covered by an
automated test in this repo.)

### Sample bug 2 — validation / data integrity
**Title:** [Expense] Negative amount accepted, reduces the monthly total
**Severity:** S2 · **Priority:** P1
**Environment:** Expense tracker, any browser
**Steps:** 1) Add expense, title "Refund", amount −500, category Other, today.
2) Submit. 3) Check the total.
**Expected:** Rejected — "Amount must be greater than 0"; nothing saved.
**Actual:** Expense saved; total drops by ₹500 with no explanation.
**Impact:** Totals become unreliable; a user can silently corrupt their own
records, and downstream reports inherit the error.
**Fix direction:** Validate amount > 0 on client and server; add boundary tests
for 0, negative, and over-limit values.

### Sample bug 3 — session safety
**Title:** [Auth] Account data visible via back-button after logout
**Severity:** S1 · **Priority:** P1
**Environment:** Web app, Chrome, shared-device scenario
**Steps:** 1) Log in, open transactions. 2) Log out. 3) Press browser Back.
**Expected:** Login screen; no cached account data.
**Actual:** Transaction list renders from cache with balances visible.
**Impact:** Anyone with the device sees another person's finances — a privacy
breach even though no money moved.
**Fix direction:** No-store cache headers on authenticated pages, session
invalidation on logout, re-check auth on page restore.

## 6. Tools I use

Browser devtools (network throttling, device emulation, request inspection),
Postman/curl for API and idempotency checks, `node --test` for automated unit
tests around money logic, and a simple spreadsheet or tracker for test-case
status until the team tool (Jira/TestRail or similar) takes over. I pick tools
that fit the team's stack — the discipline matters more than the brand.

## 7. What I would do in my first weeks at FinMaverick

1. Learn the product's money flows end to end and map where a wrong number
   would hurt most; write P1 cases for those paths first.
2. Run the TC-23–TC-31 style checks (double-submit, idempotency, session,
   IDOR) against staging and report with evidence.
3. Start the regression suite from every bug found, automated where the logic
   is pure (calculators, validation) and scripted/manual where it is not.
4. Agree severity definitions and exit criteria with the team so "ready to
   ship" means the same thing to everyone.
