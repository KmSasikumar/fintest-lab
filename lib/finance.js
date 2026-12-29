// FinTest Lab — pure finance logic.
// Money rule I follow everywhere: calculate, then round to paise (2 decimals)
// at the boundary. Totals that add many amounts are summed in integer paise
// so 0.1 + 0.2 style float drift can never leak into a displayed total.

export const CATEGORIES = ["Food", "Travel", "Bills", "Shopping", "Health", "Other"];

export function roundMoney(value) {
  if (!Number.isFinite(value)) throw new TypeError("Amount must be a finite number.");
  // Half-up to 2 decimals, with a tiny epsilon so 1.005 -> 1.01, not 1.00.
  const sign = value < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(value) + Number.EPSILON) * 100)) / 100;
}

export function toPaise(rupees) {
  if (!Number.isFinite(rupees)) throw new TypeError("Amount must be a finite number.");
  return Math.round(roundMoney(rupees) * 100);
}

export function fromPaise(paise) {
  if (!Number.isInteger(paise)) throw new TypeError("Paise must be an integer.");
  return paise / 100;
}

export function formatINR(value) {
  if (!Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(roundMoney(value));
}

function requireFinite(name, value) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError(`${name} must be a number.`);
  }
}

/**
 * EMI for a reducing-balance loan.
 * EMI = P * r * (1+r)^n / ((1+r)^n - 1), r = monthly rate.
 * Zero-interest loans split the principal evenly — no division by zero.
 * The schedule rounds interest monthly and adjusts the final instalment
 * so the closing balance is exactly 0.00, never -0.01 or 0.03 left over.
 */
export function calculateEMI({ principal, annualRatePct, months } = {}) {
  requireFinite("Principal", principal);
  requireFinite("Annual rate", annualRatePct);
  requireFinite("Tenure", months);
  if (principal <= 0) throw new RangeError("Principal must be greater than 0.");
  if (principal > 100_000_000) throw new RangeError("Principal must be 10 crore or less.");
  if (annualRatePct < 0) throw new RangeError("Interest rate cannot be negative.");
  if (annualRatePct > 100) throw new RangeError("Interest rate must be 100% or less.");
  if (!Number.isInteger(months) || months < 1 || months > 600) {
    throw new RangeError("Tenure must be a whole number of months between 1 and 600.");
  }

  const r = annualRatePct / 1200;
  const rawEmi = r === 0 ? principal / months : (principal * r * (1 + r) ** months) / ((1 + r) ** months - 1);
  const emi = roundMoney(rawEmi);

  let balance = roundMoney(principal);
  let totalInterestPaise = 0;
  let totalPayablePaise = 0;
  const schedule = [];

  for (let month = 1; month <= months; month += 1) {
    const interest = roundMoney(balance * r);
    let principalPart;
    let payment;
    if (month === months) {
      principalPart = balance;
      payment = roundMoney(principalPart + interest);
    } else {
      payment = emi;
      principalPart = roundMoney(payment - interest);
      if (principalPart <= 0) {
        throw new RangeError("EMI does not cover monthly interest. Reduce the rate or tenure.");
      }
    }
    balance = roundMoney(balance - principalPart);
    totalInterestPaise += toPaise(interest);
    totalPayablePaise += toPaise(payment);
    schedule.push({ month, payment, interest, principal: principalPart, balance });
  }

  return {
    emi,
    totalInterest: fromPaise(totalInterestPaise),
    totalPayable: fromPaise(totalPayablePaise),
    schedule,
  };
}

/**
 * SIP future value, instalment at the start of each month (annuity due):
 * FV = P * (((1+i)^n - 1) / i) * (1+i). Zero return = money put in, exactly.
 */
export function calculateSIP({ monthly, annualReturnPct, years } = {}) {
  requireFinite("Monthly amount", monthly);
  requireFinite("Expected return", annualReturnPct);
  requireFinite("Duration", years);
  if (monthly <= 0) throw new RangeError("Monthly amount must be greater than 0.");
  if (monthly > 10_000_000) throw new RangeError("Monthly amount must be 1 crore or less.");
  if (annualReturnPct < -50 || annualReturnPct > 100) {
    throw new RangeError("Expected return must be between -50% and 100%.");
  }
  if (!Number.isInteger(years) || years < 1 || years > 50) {
    throw new RangeError("Duration must be a whole number of years between 1 and 50.");
  }

  const n = years * 12;
  const i = annualReturnPct / 1200;
  const invested = roundMoney(monthly * n);
  const rawFv = i === 0 ? invested : monthly * (((1 + i) ** n - 1) / i) * (1 + i);
  const futureValue = roundMoney(rawFv);
  return {
    invested,
    futureValue,
    gain: roundMoney(futureValue - invested),
    months: n,
  };
}

// ---- Dates: leap years and month-end clamping are classic fintech traps ----

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year, month) {
  // month: 1-12
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError("Month must be between 1 and 12.");
  }
  return [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1];
}

export function parseISODate(value) {
  if (typeof value !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { year: y, month: m, day: d };
}

function toISODate({ year, month, day }) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * Add months to a date, clamping the day to the target month's last day.
 * 31 Jan + 1 month = 28/29 Feb (not 3 Mar). This is how a monthly due date
 * anchored on the 31st must behave.
 */
export function addMonthsClamped(isoDate, monthsToAdd) {
  const parsed = parseISODate(isoDate);
  if (!parsed) throw new RangeError("Date must be a real date in YYYY-MM-DD format.");
  if (!Number.isInteger(monthsToAdd)) throw new RangeError("Months to add must be a whole number.");
  const total = parsed.year * 12 + (parsed.month - 1) + monthsToAdd;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const day = Math.min(parsed.day, daysInMonth(year, month));
  return toISODate({ year, month, day });
}

// ---- Expenses ----

export function validateExpense(input = {}, todayISO = toISODate({
  year: new Date().getFullYear(),
  month: new Date().getMonth() + 1,
  day: new Date().getDate(),
})) {
  const errors = {};
  const title = typeof input.title === "string" ? input.title.trim() : "";
  const amount = typeof input.amount === "string" ? Number(input.amount) : input.amount;
  const category = typeof input.category === "string" ? input.category.trim() : "";
  const date = typeof input.date === "string" ? input.date.trim() : "";

  if (title.length < 2) errors.title = "Give the expense a title of at least 2 characters.";
  if (title.length > 60) errors.title = "Keep the title within 60 characters.";

  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    errors.amount = "Enter the amount as a number.";
  } else if (amount <= 0) {
    errors.amount = "Amount must be greater than 0.";
  } else if (amount > 1_000_000) {
    errors.amount = "Amount must be 10 lakh or less for a single expense.";
  } else if (Math.abs(amount * 100 - Math.round(amount * 100)) > 1e-9) {
    errors.amount = "Amount can have at most 2 decimal places (paise).";
  }

  if (!CATEGORIES.includes(category)) errors.category = "Pick a category from the list.";

  if (!parseISODate(date)) {
    errors.date = "Enter a real calendar date.";
  } else if (parseISODate(todayISO) && date > todayISO) {
    errors.date = "An expense cannot be dated in the future.";
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    errors: {},
    expense: { title, amount: roundMoney(amount), category, date },
  };
}

export function summarizeExpenses(expenses = []) {
  let totalPaise = 0;
  const byCategoryPaise = {};
  for (const category of CATEGORIES) byCategoryPaise[category] = 0;

  for (const expense of expenses) {
    const paise = toPaise(expense.amount);
    totalPaise += paise;
    if (expense.category in byCategoryPaise) byCategoryPaise[expense.category] += paise;
  }

  const byCategory = {};
  for (const [category, paise] of Object.entries(byCategoryPaise)) {
    byCategory[category] = fromPaise(paise);
  }
  const count = expenses.length;
  return {
    count,
    total: fromPaise(totalPaise),
    average: count === 0 ? 0 : roundMoney(fromPaise(totalPaise) / count),
    byCategory,
  };
}
