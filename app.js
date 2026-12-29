import {
  calculateEMI, calculateSIP, validateExpense, summarizeExpenses, formatINR,
} from "./lib/finance.js";

const $ = (id) => document.getElementById(id);
const num = (id) => {
  const raw = $(id).value.trim();
  return raw === "" ? Number.NaN : Number(raw);
};

function showError(id, message) {
  const el = $(id);
  el.textContent = message || "";
  el.hidden = !message;
}

// ---- EMI ----
function renderEMI() {
  try {
    const r = calculateEMI({
      principal: num("emi-principal"),
      annualRatePct: num("emi-rate"),
      months: num("emi-months"),
    });
    showError("emi-error", "");
    $("emi-result").innerHTML = `
      <div class="big"><small>Monthly EMI</small>${formatINR(r.emi)}</div>
      <dl class="kv">
        <dt>Total interest</dt><dd>${formatINR(r.totalInterest)}</dd>
        <dt>Total payable</dt><dd>${formatINR(r.totalPayable)}</dd>
        <dt>Final balance</dt><dd>${formatINR(r.schedule.at(-1).balance)}</dd>
      </dl>`;
    $("emi-schedule").innerHTML = r.schedule.map((row) => `
      <tr><td>${row.month}</td><td>${formatINR(row.payment)}</td>
      <td>${formatINR(row.interest)}</td><td>${formatINR(row.principal)}</td>
      <td>${formatINR(row.balance)}</td></tr>`).join("");
    $("emi-schedule-wrap").hidden = false;
  } catch (err) {
    // A finance UI never shows NaN or a stale result next to a bad input.
    $("emi-result").innerHTML = "";
    $("emi-schedule-wrap").hidden = true;
    showError("emi-error", err.message);
  }
}
$("emi-form").addEventListener("submit", (e) => { e.preventDefault(); renderEMI(); });

// ---- SIP ----
function renderSIP() {
  try {
    const r = calculateSIP({
      monthly: num("sip-monthly"),
      annualReturnPct: num("sip-return"),
      years: num("sip-years"),
    });
    showError("sip-error", "");
    const investedPct = r.futureValue > 0 ? Math.min(100, (r.invested / r.futureValue) * 100) : 100;
    $("sip-result").innerHTML = `
      <div class="big"><small>Estimated value after ${r.months / 12} years</small>${formatINR(r.futureValue)}</div>
      <div class="bar" role="img" aria-label="Invested ${formatINR(r.invested)}, estimated gain ${formatINR(r.gain)}">
        <i class="in" style="width:${investedPct}%"></i><i class="gain" style="width:${100 - investedPct}%"></i>
      </div>
      <div class="legend"><span>■ You invest</span><span>■ Estimated gain</span></div>
      <dl class="kv">
        <dt>You invest (${r.months} instalments)</dt><dd>${formatINR(r.invested)}</dd>
        <dt>Estimated gain</dt><dd>${formatINR(r.gain)}</dd>
      </dl>`;
  } catch (err) {
    $("sip-result").innerHTML = "";
    showError("sip-error", err.message);
  }
}
$("sip-form").addEventListener("submit", (e) => { e.preventDefault(); renderSIP(); });

// ---- Expenses (localStorage; corrupted storage must not crash the page) ----
const STORAGE_KEY = "fintest-lab-expenses-v1";
function loadExpenses() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((e) => validateExpense(e, "9999-12-31").ok);
  } catch {
    return [];
  }
}
let expenses = loadExpenses();

function saveExpenses() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(expenses)); } catch { /* private mode: keep working in-memory */ }
}

function renderExpenses() {
  const s = summarizeExpenses(expenses);
  const chips = [`<span class="chip total">Total <strong>${formatINR(s.total)}</strong></span>`,
    `<span class="chip">${s.count} expense${s.count === 1 ? "" : "s"}</span>`,
    `<span class="chip">Average <strong>${formatINR(s.average)}</strong></span>`];
  for (const [category, total] of Object.entries(s.byCategory)) {
    if (total > 0) chips.push(`<span class="chip">${category} <strong>${formatINR(total)}</strong></span>`);
  }
  $("exp-summary").innerHTML = chips.join("");

  const sorted = [...expenses].sort((a, b) => b.date.localeCompare(a.date));
  $("exp-list").innerHTML = sorted.map((e) => {
    const index = expenses.indexOf(e);
    const title = e.title.replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
    }[c]));
    return `<tr><td>${e.date}</td><td>${title}</td><td>${e.category}</td>
      <td class="num">${formatINR(e.amount)}</td>
      <td><button type="button" class="del" data-del="${index}" aria-label="Delete ${title}">Delete</button></td></tr>`;
  }).join("");
  $("exp-empty").hidden = expenses.length > 0;
}

$("exp-list").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-del]");
  if (!btn) return;
  expenses.splice(Number(btn.dataset.del), 1);
  saveExpenses();
  renderExpenses();
});

$("exp-form").addEventListener("submit", (e) => {
  e.preventDefault();
  const result = validateExpense({
    title: $("exp-title").value,
    amount: $("exp-amount").value,
    category: $("exp-category").value,
    date: $("exp-date").value,
  });
  for (const field of ["title", "amount", "category", "date"]) {
    $(`err-${field}`).textContent = result.errors[field] || "";
    $(`exp-${field}`).setAttribute("aria-invalid", result.errors[field] ? "true" : "false");
  }
  if (!result.ok) return;
  expenses.push(result.expense);
  saveExpenses();
  renderExpenses();
  e.target.reset();
  $("exp-date").value = new Date().toISOString().slice(0, 10);
  $("exp-title").focus();
});

$("exp-sample").addEventListener("click", () => {
  const today = new Date();
  const iso = (daysAgo) => new Date(today - daysAgo * 86400000).toISOString().slice(0, 10);
  expenses = [
    { title: "Groceries", amount: 1240.5, category: "Food", date: iso(1) },
    { title: "Metro card recharge", amount: 250, category: "Travel", date: iso(2) },
    { title: "Electricity bill", amount: 987.35, category: "Bills", date: iso(4) },
    { title: "Coffee", amount: 0.1, category: "Food", date: iso(0) },
    { title: "Tea", amount: 0.2, category: "Food", date: iso(0) },
  ];
  saveExpenses();
  renderExpenses();
});

$("exp-clear").addEventListener("click", () => {
  expenses = [];
  saveExpenses();
  renderExpenses();
});

// First paint: show real results, not blank boxes.
$("exp-date").value = new Date().toISOString().slice(0, 10);
renderEMI();
renderSIP();
renderExpenses();
