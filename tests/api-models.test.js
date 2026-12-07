import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate, MODEL_LIST } from '../functions/v1/_shared.js';

const values = (model, inputs) => calculate(model, inputs).results.map(item => item.value);
const close = (actual, expected, label) => {
  const tolerance = Math.max(1e-8, Math.abs(expected) * 1e-10);
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance,
    `${label}: expected ${expected}, received ${actual}`);
};

test('API model registry exposes the five additional deterministic models', () => {
  const ids = new Set(MODEL_LIST.map(model => model.id));
  for (const id of ['recurring-deposit', 'roi', 'net-worth', 'emergency-fund', 'rule-of-72']) {
    assert.ok(ids.has(id), `missing API model: ${id}`);
  }
  assert.equal(MODEL_LIST.length, 18);
});

test('recurring deposit uses end-of-month annuity-immediate timing', () => {
  const monthly = 1000, annualRate = 6, years = 2, months = 24, rate = annualRate / 1200;
  const invested = monthly * months;
  const maturity = monthly * (Math.pow(1 + rate, months) - 1) / rate;
  const result = calculate('recurring-deposit', { monthly, annualRate, years });
  assert.match(result.assumptions, /month end/i);
  [invested, maturity - invested, maturity].forEach((expected, i) => close(result.results[i].value, expected, 'RD output ' + i));
});

test('ROI returns endpoint gain, total return and annualized return', () => {
  const initialCost = 1000, finalValue = 1450, years = 3;
  const expected = [450, 45, (Math.pow(1.45, 1 / years) - 1) * 100];
  values('roi', { initialCost, finalValue, years }).forEach((actual, i) => close(actual, expected[i], 'ROI output ' + i));
  assert.throws(() => calculate('roi', { initialCost: 0, finalValue: 100, years: 1 }), /initialCost/);
  assert.throws(() => calculate('roi', { initialCost: 100, finalValue: 120, years: 0 }), /years/);
});

test('net worth allows liabilities to exceed assets', () => {
  const expected = [3500000, 4200000, -700000];
  values('net-worth', { cash: 1000000, investments: 500000, property: 2000000, liabilities: 4200000 })
    .forEach((actual, i) => close(actual, expected[i], 'Net-worth output ' + i));
});

test('emergency fund reports the target gap and months to save', () => {
  const expected = [150000, 100000, 5];
  values('emergency-fund', { monthlyExpenses: 25000, targetMonths: 6, currentSavings: 50000, monthlySaving: 20000 })
    .forEach((actual, i) => close(actual, expected[i], 'Emergency-fund output ' + i));
  assert.equal(values('emergency-fund', { monthlyExpenses: 25000, targetMonths: 6, currentSavings: 200000, monthlySaving: 0 })[2], 0);
  assert.throws(() => calculate('emergency-fund', { monthlyExpenses: 25000, targetMonths: 0, currentSavings: 0, monthlySaving: 1000 }), /targetMonths/);
});

test('Rule of 72 exposes approximation and exact constant-return periods', () => {
  const rate = 8, multiple = 3;
  const expected = [72 / rate, Math.log(2) / Math.log(1 + rate / 100),
    72 / rate - Math.log(2) / Math.log(1 + rate / 100),
    Math.log(multiple) / Math.log(1 + rate / 100)];
  values('rule-of-72', { annualRate: rate, targetMultiple: multiple })
    .forEach((actual, i) => close(actual, expected[i], 'Rule-of-72 output ' + i));
  assert.throws(() => calculate('rule-of-72', { annualRate: 0 }), /annualRate/);
  assert.throws(() => calculate('rule-of-72', { annualRate: 8, targetMultiple: 1 }), /targetMultiple/);
});

test('new API models reject non-finite or missing numeric inputs', () => {
  assert.throws(() => calculate('recurring-deposit', { monthly: Infinity, annualRate: 6, years: 2 }), /monthly/);
  assert.throws(() => calculate('net-worth', { cash: 1, investments: 2, property: 3 }), /liabilities/);
});

test('salary-hourly converts both directions using explicit annual working hours', () => {
  const hourly = values('salary-hourly', { direction: 'toHourly', amount: 60000, hoursPerWeek: 40, weeksPerYear: 48 });
  close(hourly[0], 1920, 'annual working hours');
  close(hourly[1], 31.25, 'gross hourly rate');
  const annual = values('salary-hourly', { direction: 'toSalary', amount: 30, hoursPerWeek: 40, weeksPerYear: 48 });
  close(annual[0], 1920, 'annual working hours');
  close(annual[1], 57600, 'gross annual salary');
  assert.throws(() => calculate('salary-hourly', { direction: 'sideways', amount: 100, hoursPerWeek: 40, weeksPerYear: 48 }), /direction/);
});

test('profit margin separates gross and net profit and preserves undefined zero-revenue margins', () => {
  const result = calculate('profit-margin', { revenue: 50000, cogs: 28000, expenses: 9000 });
  const expected = [22000, 44, 13000, 26];
  result.results.forEach((item, i) => close(item.value, expected[i], 'Profit-margin output ' + i));
  const zero = calculate('profit-margin', { revenue: 0, cogs: 100, expenses: 50 });
  assert.equal(zero.results[1].value, null);
  assert.equal(zero.results[3].value, null);
  close(zero.results[0].value, -100, 'zero-revenue gross profit');
  close(zero.results[2].value, -150, 'zero-revenue net profit');
});
