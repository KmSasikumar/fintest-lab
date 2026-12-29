import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  roundMoney, toPaise, fromPaise, formatINR,
  calculateEMI, calculateSIP,
  isLeapYear, daysInMonth, parseISODate, addMonthsClamped,
  validateExpense, summarizeExpenses,
} from "../lib/finance.js";

describe("money rounding", () => {
  it("rounds half-up to paise", () => {
    assert.equal(roundMoney(1.005), 1.01);
    assert.equal(roundMoney(1.004), 1.0);
    assert.equal(roundMoney(2.675), 2.68);
  });
  it("keeps negative amounts symmetric", () => {
    assert.equal(roundMoney(-1.005), -1.01);
    assert.equal(roundMoney(0), 0);
  });
  it("rejects non-finite amounts instead of showing NaN", () => {
    assert.throws(() => roundMoney(Number.NaN), TypeError);
    assert.throws(() => roundMoney(Number.POSITIVE_INFINITY), TypeError);
  });
  it("sums in paise without float drift (0.1 + 0.2 = 0.3)", () => {
    assert.equal(fromPaise(toPaise(0.1) + toPaise(0.2)), 0.3);
    assert.equal(toPaise(19.99), 1999);
  });
  it("formats INR in Indian grouping", () => {
    assert.equal(formatINR(100000), "₹1,00,000.00");
    assert.equal(formatINR(1234.5), "₹1,234.50");
  });
});

describe("EMI calculator", () => {
  it("matches the known EMI for 1 lakh at 12% over 12 months", () => {
    const { emi, totalPayable } = calculateEMI({ principal: 100000, annualRatePct: 12, months: 12 });
    assert.equal(emi, 8884.88);
    assert.ok(Math.abs(totalPayable - 106618.53) < 0.05, `totalPayable=${totalPayable}`);
  });
  it("zero interest splits principal evenly, no division by zero", () => {
    const r = calculateEMI({ principal: 12000, annualRatePct: 0, months: 12 });
    assert.equal(r.emi, 1000);
    assert.equal(r.totalInterest, 0);
    assert.equal(r.totalPayable, 12000);
  });
  it("schedule always closes at exactly 0.00", () => {
    for (const input of [
      { principal: 500000, annualRatePct: 9.5, months: 60 },
      { principal: 99999, annualRatePct: 13.75, months: 37 },
      { principal: 1000, annualRatePct: 0, months: 3 },
      { principal: 2500000, annualRatePct: 8.4, months: 240 },
    ]) {
      const { schedule } = calculateEMI(input);
      assert.equal(schedule.length, input.months);
      assert.equal(schedule.at(-1).balance, 0, JSON.stringify(input));
    }
  });
  it("principal parts add back up to the loan amount", () => {
    const { schedule } = calculateEMI({ principal: 75000, annualRatePct: 11, months: 24 });
    const principalPaise = schedule.reduce((sum, row) => sum + toPaise(row.principal), 0);
    assert.equal(fromPaise(principalPaise), 75000);
  });
  it("single-month loan charges one month of interest", () => {
    const r = calculateEMI({ principal: 10000, annualRatePct: 12, months: 1 });
    assert.equal(r.totalInterest, 100);
    assert.equal(r.totalPayable, 10100);
  });
  it("rejects zero and negative principal", () => {
    assert.throws(() => calculateEMI({ principal: 0, annualRatePct: 10, months: 12 }), /greater than 0/);
    assert.throws(() => calculateEMI({ principal: -5000, annualRatePct: 10, months: 12 }), /greater than 0/);
  });
  it("rejects negative rate and absurd rate", () => {
    assert.throws(() => calculateEMI({ principal: 10000, annualRatePct: -1, months: 12 }), /negative/);
    assert.throws(() => calculateEMI({ principal: 10000, annualRatePct: 101, months: 12 }), /100%/);
  });
  it("rejects fractional, zero and over-long tenure", () => {
    assert.throws(() => calculateEMI({ principal: 10000, annualRatePct: 10, months: 12.5 }), /whole number/);
    assert.throws(() => calculateEMI({ principal: 10000, annualRatePct: 10, months: 0 }), /whole number/);
    assert.throws(() => calculateEMI({ principal: 10000, annualRatePct: 10, months: 601 }), /whole number/);
  });
  it("rejects empty / non-numeric input (blank form fields)", () => {
    assert.throws(() => calculateEMI({ principal: Number.NaN, annualRatePct: 10, months: 12 }), TypeError);
    assert.throws(() => calculateEMI({}), TypeError);
  });
});

describe("SIP calculator", () => {
  it("zero return returns exactly the money invested", () => {
    const r = calculateSIP({ monthly: 5000, annualReturnPct: 0, years: 10 });
    assert.equal(r.invested, 600000);
    assert.equal(r.futureValue, 600000);
    assert.equal(r.gain, 0);
  });
  it("grows money at a positive return (5k/mo, 12%, 10y)", () => {
    const r = calculateSIP({ monthly: 5000, annualReturnPct: 12, years: 10 });
    assert.equal(r.invested, 600000);
    // Annuity-due FV ≈ ₹11.62 lakh; allow a rupee of rounding tolerance.
    assert.ok(Math.abs(r.futureValue - 1161695) < 5, `fv=${r.futureValue}`);
    assert.equal(r.gain, roundMoney(r.futureValue - r.invested));
  });
  it("negative return shrinks value but never below zero", () => {
    const r = calculateSIP({ monthly: 1000, annualReturnPct: -10, years: 5 });
    assert.ok(r.futureValue > 0 && r.futureValue < r.invested);
    assert.ok(r.gain < 0);
  });
  it("rejects zero/negative monthly amount", () => {
    assert.throws(() => calculateSIP({ monthly: 0, annualReturnPct: 12, years: 5 }), /greater than 0/);
    assert.throws(() => calculateSIP({ monthly: -100, annualReturnPct: 12, years: 5 }), /greater than 0/);
  });
  it("rejects out-of-range duration and return", () => {
    assert.throws(() => calculateSIP({ monthly: 1000, annualReturnPct: 12, years: 0 }), /whole number/);
    assert.throws(() => calculateSIP({ monthly: 1000, annualReturnPct: 12, years: 2.5 }), /whole number/);
    assert.throws(() => calculateSIP({ monthly: 1000, annualReturnPct: 150, years: 5 }), /between/);
  });
});

describe("dates — leap years and month-end due dates", () => {
  it("knows leap years, including century rules", () => {
    assert.equal(isLeapYear(2024), true);
    assert.equal(isLeapYear(2026), false);
    assert.equal(isLeapYear(2000), true);
    assert.equal(isLeapYear(1900), false);
  });
  it("February has 29 days only in a leap year", () => {
    assert.equal(daysInMonth(2024, 2), 29);
    assert.equal(daysInMonth(2026, 2), 28);
    assert.equal(daysInMonth(2026, 4), 30);
  });
  it("rejects impossible dates like 29 Feb 2026 and 31 Apr", () => {
    assert.equal(parseISODate("2026-02-29"), null);
    assert.deepEqual(parseISODate("2024-02-29"), { year: 2024, month: 2, day: 29 });
    assert.equal(parseISODate("2026-04-31"), null);
    assert.equal(parseISODate("29-12-2026"), null);
    assert.equal(parseISODate(""), null);
  });
  it("clamps a 31st due date into February instead of spilling to March", () => {
    assert.equal(addMonthsClamped("2026-01-31", 1), "2026-02-28");
    assert.equal(addMonthsClamped("2024-01-31", 1), "2024-02-29");
    assert.equal(addMonthsClamped("2026-01-31", 2), "2026-03-31");
    assert.equal(addMonthsClamped("2026-12-15", 1), "2027-01-15");
    assert.equal(addMonthsClamped("2026-03-31", -1), "2026-02-28");
  });
});

describe("expense validation", () => {
  const today = "2026-12-29";
  it("accepts a clean expense and trims the title", () => {
    const r = validateExpense(
      { title: "  Metro card ", amount: "250.50", category: "Travel", date: "2026-12-28" }, today);
    assert.equal(r.ok, true);
    assert.deepEqual(r.expense, { title: "Metro card", amount: 250.5, category: "Travel", date: "2026-12-28" });
  });
  it("blocks zero, negative and over-limit amounts", () => {
    for (const amount of [0, -10, 1000001]) {
      const r = validateExpense({ title: "Test", amount, category: "Food", date: today }, today);
      assert.equal(r.ok, false);
      assert.ok(r.errors.amount, `amount=${amount}`);
    }
  });
  it("blocks amounts with more than 2 decimal places", () => {
    const r = validateExpense({ title: "Test", amount: 10.999, category: "Food", date: today }, today);
    assert.equal(r.ok, false);
    assert.match(r.errors.amount, /2 decimal/);
  });
  it("blocks blank/short titles and unknown categories", () => {
    const r = validateExpense({ title: " ", amount: 100, category: "Crypto", date: today }, today);
    assert.equal(r.ok, false);
    assert.ok(r.errors.title && r.errors.category);
  });
  it("blocks future-dated and impossible dates", () => {
    const future = validateExpense({ title: "Test", amount: 100, category: "Food", date: "2026-12-30" }, today);
    assert.match(future.errors.date, /future/);
    const impossible = validateExpense({ title: "Test", amount: 100, category: "Food", date: "2026-02-29" }, today);
    assert.match(impossible.errors.date, /real calendar/);
  });
  it("reports every bad field at once, not one at a time", () => {
    const r = validateExpense({ title: "", amount: -1, category: "", date: "nope" }, today);
    assert.deepEqual(Object.keys(r.errors).sort(), ["amount", "category", "date", "title"]);
  });
});

describe("expense summary", () => {
  it("empty list totals zero, average zero — no NaN, no divide-by-zero", () => {
    const s = summarizeExpenses([]);
    assert.equal(s.total, 0);
    assert.equal(s.average, 0);
    assert.equal(s.count, 0);
  });
  it("totals and category split add up exactly in paise", () => {
    const s = summarizeExpenses([
      { title: "A", amount: 0.1, category: "Food", date: "2026-12-01" },
      { title: "B", amount: 0.2, category: "Food", date: "2026-12-02" },
      { title: "C", amount: 999.99, category: "Bills", date: "2026-12-03" },
    ]);
    assert.equal(s.total, 1000.29);
    assert.equal(s.byCategory.Food, 0.3);
    assert.equal(s.byCategory.Bills, 999.99);
    assert.equal(s.byCategory.Travel, 0);
    assert.equal(s.count, 3);
  });
});
