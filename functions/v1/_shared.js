export const API_VERSION = "1.0.0";
export const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type,Authorization,cf-turnstile-response",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin"
};
export const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff", ...CORS_HEADERS, ...extra }
});
export const error = (code, message, status = 400, details = undefined) => json({ error: { code, message, ...(details ? { details } : {}) } }, status, { "Cache-Control": "no-store" });
export const MODEL_LIST = [
  { id: "sip", version: API_VERSION, title: "SIP future value", inputs: ["monthly", "annualRate", "years"], assumptions: "Monthly contributions at the beginning of each month; annual nominal rate divided by 12." },
  { id: "loan-emi", version: API_VERSION, title: "Loan EMI", inputs: ["principal", "annualRate", "months"], assumptions: "Fixed monthly payment; constant annual rate divided by 12; excludes fees and insurance." },
  { id: "home-loan-emi", version: API_VERSION, title: "Home loan EMI", inputs: ["principal", "annualRate", "months"], assumptions: "Same amortization formula as loan EMI; excludes fees and insurance." },
  { id: "compound-interest", version: API_VERSION, title: "Compound interest", inputs: ["principal", "annualRate", "years", "compoundingPerYear"], assumptions: "Fixed nominal annual rate compounded at the selected frequency." },
  { id: "fixed-deposit", version: API_VERSION, title: "Fixed deposit maturity", inputs: ["principal", "annualRate", "years", "compoundingPerYear"], assumptions: "Fixed rate and periodic compounding; bank-specific tax and terms excluded." },
  { id: "lumpsum", version: API_VERSION, title: "Lump-sum growth", inputs: ["principal", "annualRate", "years", "compoundingPerYear"], assumptions: "Fixed nominal annual rate compounded at the selected frequency." },
  { id: "gst", version: API_VERSION, title: "GST estimate", inputs: ["amount", "rate", "mode"], assumptions: "Single user-supplied GST rate; no exemptions, cess or jurisdictional edge cases." },
  { id: "cagr", version: API_VERSION, title: "CAGR", inputs: ["startValue", "endValue", "years"], assumptions: "Positive starting and ending values over a positive duration." },
  { id: "inflation", version: API_VERSION, title: "Inflation projection", inputs: ["currentCost", "annualInflationRate", "years"], assumptions: "Constant annual inflation compounded yearly." },
  { id: "simple-interest", version: API_VERSION, title: "Simple interest", inputs: ["principal", "annualRate", "years"], assumptions: "Simple, non-compounding interest." },
  { id: "currency-converter", version: API_VERSION, title: "Currency conversion", inputs: ["amount", "rate", "from", "to"], assumptions: "Uses the exchange rate supplied in the request; live rates are available separately at /v1/fx." },
  { id: "recurring-deposit", version: API_VERSION, title: "Recurring deposit maturity", inputs: ["monthly", "annualRate", "years"], assumptions: "Equal monthly deposits at the end of each month; constant nominal annual rate divided by 12; bank-specific tax and terms excluded." },
  { id: "roi", version: API_VERSION, title: "Return on investment", inputs: ["initialCost", "finalValue", "years"], assumptions: "Endpoint gain and annualized return; ignores interim cash flows, fees, taxes and timing differences." },
  { id: "net-worth", version: API_VERSION, title: "Net worth", inputs: ["cash", "investments", "property", "liabilities"], assumptions: "Point-in-time assets less liabilities; values are supplied by the user and are not independently verified." },
  { id: "emergency-fund", version: API_VERSION, title: "Emergency fund target", inputs: ["monthlyExpenses", "targetMonths", "currentSavings", "monthlySaving"], assumptions: "Target equals monthly expenses multiplied by the selected months; excludes investment returns and inflation." },
  { id: "rule-of-72", version: API_VERSION, title: "Rule of 72", inputs: ["annualRate", "targetMultiple"], assumptions: "Rule-of-72 is an approximation; exact doubling/multiple time assumes a constant effective annual return and no contributions or withdrawals." },
  { id: "salary-hourly", version: API_VERSION, title: "Salary to hourly conversion", inputs: ["direction", "amount", "hoursPerWeek", "weeksPerYear"], assumptions: "Straight-line gross-pay conversion; excludes taxes, benefits, overtime and unpaid time not reflected in working weeks." },
  { id: "profit-margin", version: API_VERSION, title: "Gross and net profit margin", inputs: ["revenue", "cogs", "expenses"], assumptions: "Gross profit subtracts cost of goods sold; net profit also subtracts operating expenses. Margins are undefined when revenue is zero." }
];
const numeric = (v, name, { min = 0, max = 1e15, optional = false, fallback } = {}) => {
  if (optional && (v === undefined || v === null || v === "")) v = fallback;
  if (typeof v !== "number" || !Number.isFinite(v)) throw Object.assign(new Error(name + " must be a finite number."), { field: name });
  if (v < min || v > max) throw Object.assign(new Error(name + " must be between " + min + " and " + max + "."), { field: name });
  return v;
};
export function calculate(model, input) {
  const v = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const n = (key, options) => numeric(v[key], key, options);
  const rate = (key = "annualRate") => n(key, { min: 0, max: 1000 });
  const years = (key = "years") => n(key, { min: 0, max: 100 });
  const money = (label, value, emphasis = "") => ({ label, value, format: "currency", ...(emphasis ? { emphasis } : {}) });
  const number = (label, value) => ({ label, value, format: "number" });
  const percent = (label, value) => ({ label, value, format: "percent" });
  let results, assumptions;
  switch (model) {
    case "sip": {
      const monthly = n("monthly"), annualRate = rate(), duration = years(), months = Math.round(duration * 12), monthlyRate = annualRate / 1200;
      const invested = monthly * months, future = monthlyRate === 0 ? invested : monthly * ((Math.pow(1 + monthlyRate, months) - 1) / monthlyRate) * (1 + monthlyRate);
      results = [money("Total contributions", invested), money("Estimated growth", future - invested), money("Estimated future value", future, "positive")];
      assumptions = "Beginning-of-month contributions; monthly compounding; constant assumed annual rate.";
      break;
    }
    case "loan-emi":
    case "home-loan-emi": {
      const principal = n("principal"), annualRate = rate(), months = n("months", { min: 1, max: 1200 }), r = annualRate / 1200;
      const emi = r === 0 ? principal / months : principal * r * Math.pow(1 + r, months) / (Math.pow(1 + r, months) - 1);
      const total = emi * months;
      results = [money("Monthly EMI", emi, "positive"), money("Total repayment", total), money("Total interest", total - principal)];
      assumptions = "Fixed monthly payment and constant interest rate; fees, insurance and prepayments excluded.";
      break;
    }
    case "compound-interest":
    case "fixed-deposit":
    case "lumpsum": {
      const principal = n("principal"), annualRate = rate(), duration = years(), frequency = n("compoundingPerYear", { min: 1, max: 365, optional: true, fallback: model === "fixed-deposit" ? 4 : model === "lumpsum" ? 1 : 12 });
      const finalValue = principal * Math.pow(1 + annualRate / 100 / frequency, frequency * duration);
      results = [money("Principal", principal), money("Estimated interest / growth", finalValue - principal), money("Estimated final value", finalValue, "positive")];
      assumptions = "Fixed nominal annual rate compounded at the selected frequency; tax and fees excluded.";
      break;
    }
    case "gst": {
      const amount = n("amount"), taxRate = rate("rate"), mode = v.mode === undefined ? "exclusive" : v.mode;
      if (!["exclusive", "inclusive"].includes(mode)) throw Object.assign(new Error("mode must be 'inclusive' or 'exclusive'."), { field: "mode" });
      const base = mode === "inclusive" ? amount / (1 + taxRate / 100) : amount;
      const tax = mode === "inclusive" ? amount - base : amount * taxRate / 100;
      results = [money("Taxable amount", base), money("GST amount", tax), money("Total including GST", base + tax, "positive")];
      assumptions = "Single user-supplied rate; excludes cess, exemptions and jurisdiction-specific treatment.";
      break;
    }
    case "cagr": {
      const start = n("startValue", { min: Number.MIN_VALUE }), end = n("endValue", { min: Number.MIN_VALUE }), duration = years();
      if (duration === 0) throw Object.assign(new Error("years must be greater than zero for CAGR."), { field: "years" });
      const cagr = (Math.pow(end / start, 1 / duration) - 1) * 100;
      results = [money("Starting value", start), money("Ending value", end), percent("CAGR", cagr)];
      assumptions = "Annualized compound growth between two positive values; ignores interim cash flows.";
      break;
    }
    case "inflation": {
      const cost = n("currentCost"), annualInflationRate = rate("annualInflationRate"), duration = years(), future = cost * Math.pow(1 + annualInflationRate / 100, duration);
      results = [money("Current cost", cost), money("Estimated future cost", future, "positive"), money("Estimated increase", future - cost)];
      assumptions = "Constant annual inflation compounded yearly.";
      break;
    }
    case "simple-interest": {
      const principal = n("principal"), annualRate = rate(), duration = years(), interest = principal * annualRate / 100 * duration;
      results = [money("Principal", principal), money("Simple interest", interest), money("Total amount", principal + interest, "positive")];
      assumptions = "Interest does not compound.";
      break;
    }
    case "currency-converter": {
      const amount = n("amount"), fxRate = n("rate", { min: 0, max: 1e9 });
      const from = String(v.from || "").toUpperCase(), to = String(v.to || "").toUpperCase();
      if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) throw Object.assign(new Error("from and to must be three-letter currency codes."), { field: "from/to" });
      results = [number(from + " amount", amount), number("Converted amount (" + to + ")", amount * fxRate)];
      assumptions = "User-supplied exchange rate; provider spreads and fees excluded.";
      break;
    }
    case "recurring-deposit": {
      const monthly = n("monthly"), annualRate = rate(), duration = years();
      const months = Math.round(duration * 12), monthlyRate = annualRate / 1200;
      const invested = monthly * months;
      const maturity = monthlyRate === 0
        ? invested
        : monthly * (Math.pow(1 + monthlyRate, months) - 1) / monthlyRate;
      results = [money("Total deposits", invested), money("Estimated interest", maturity - invested), money("Estimated maturity value", maturity, "positive")];
      assumptions = "Equal deposits at each month end; constant nominal annual rate divided by 12; tax and bank-specific terms excluded.";
      break;
    }
    case "roi": {
      const initialCost = n("initialCost", { min: Number.MIN_VALUE });
      const finalValue = n("finalValue");
      const duration = n("years", { min: Number.MIN_VALUE, max: 100 });
      const gain = finalValue - initialCost;
      const roi = gain / initialCost * 100;
      const annualized = (Math.pow(finalValue / initialCost, 1 / duration) - 1) * 100;
      results = [money("Net gain / loss", gain), percent("Total ROI", roi), percent("Annualized ROI", annualized)];
      assumptions = "Endpoint comparison only; annualized ROI assumes a single initial outlay and a single final value with no interim cash flows.";
      break;
    }
    case "net-worth": {
      const cash = n("cash"), investments = n("investments"), property = n("property"), liabilities = n("liabilities");
      const assets = cash + investments + property;
      results = [money("Total assets", assets), money("Total liabilities", liabilities), money("Net worth", assets - liabilities)];
      assumptions = "Point-in-time assets less liabilities; user-supplied values are not independently verified.";
      break;
    }
    case "emergency-fund": {
      const monthlyExpenses = n("monthlyExpenses"), targetMonths = n("targetMonths", { min: 1, max: 60 });
      const currentSavings = n("currentSavings"), monthlySaving = n("monthlySaving");
      const target = monthlyExpenses * targetMonths;
      const gap = Math.max(0, target - currentSavings);
      const months = gap === 0 ? 0 : monthlySaving > 0 ? Math.ceil(gap / monthlySaving) : 0;
      results = [money("Emergency fund target", target), money("Additional savings needed", gap), number("Months to target (0 = funded or no monthly saving)", months)];
      assumptions = "Target equals monthly expenses multiplied by selected months; no interest, investment return or inflation is applied.";
      break;
    }
    case "rule-of-72": {
      const annualRate = rate();
      if (annualRate === 0) throw Object.assign(new Error("annualRate must be greater than zero for doubling-time estimates."), { field: "annualRate" });
      const targetMultiple = n("targetMultiple", { min: 1.0000001, max: 1000000, optional: true, fallback: 2 });
      const approximate = 72 / annualRate;
      const exactDoubling = Math.log(2) / Math.log(1 + annualRate / 100);
      const exactMultiple = Math.log(targetMultiple) / Math.log(1 + annualRate / 100);
      results = [number("Rule-of-72 estimate (years)", approximate), number("Exact doubling time (years)", exactDoubling), number("Approximation difference (years)", approximate - exactDoubling), number("Exact target-multiple time (years)", exactMultiple)];
      assumptions = "Rule-of-72 is approximate; exact values assume a constant effective annual return with no cash flows.";
      break;
    }
    case "salary-hourly": {
      const direction = v.direction === undefined ? "toHourly" : v.direction;
      if (!["toHourly", "toSalary"].includes(direction)) throw Object.assign(new Error("direction must be 'toHourly' or 'toSalary'."), { field: "direction" });
      const amount = n("amount");
      const hoursPerWeek = n("hoursPerWeek", { min: 1, max: 100 });
      const weeksPerYear = n("weeksPerYear", { min: 1, max: 52 });
      const totalHours = hoursPerWeek * weeksPerYear;
      results = direction === "toHourly"
        ? [number("Working hours per year", totalHours), money("Gross hourly rate", amount / totalHours)]
        : [number("Working hours per year", totalHours), money("Gross annual salary", amount * totalHours)];
      assumptions = "Straight-line gross-pay conversion; excludes taxes, benefits and overtime.";
      break;
    }
    case "profit-margin": {
      const revenue = n("revenue"), cogs = n("cogs"), expenses = n("expenses");
      const grossProfit = revenue - cogs, netProfit = grossProfit - expenses;
      const grossMargin = revenue === 0 ? null : grossProfit / revenue * 100;
      const netMargin = revenue === 0 ? null : netProfit / revenue * 100;
      results = [money("Gross profit", grossProfit), percent("Gross margin", grossMargin), money("Net profit", netProfit), percent("Net margin", netMargin)];
      assumptions = "Gross profit subtracts cost of goods sold; net profit also subtracts operating expenses. Margins are undefined when revenue is zero.";
      break;
    }
    default: throw Object.assign(new Error("Unsupported model. Use GET /v1/models to list supported models."), { unsupported: true });
  }
  if (results.some(r => r.value !== null && !Number.isFinite(r.value))) throw new Error("Calculation exceeded the supported numeric range.");
  return { results, assumptions };
}

export async function enforceRateLimit(env, key) {
  if (!env.PUBLIC_API_LIMITER || typeof env.PUBLIC_API_LIMITER.limit !== "function") {
    return error("RATE_LIMITER_NOT_CONFIGURED", "This operation is temporarily unavailable.", 503);
  }
  try {
    const result = await env.PUBLIC_API_LIMITER.limit({ key });
    if (result?.success) return null;
    return json(
      { error: { code: "RATE_LIMITED", message: "Too many requests. Please try again shortly." } },
      429,
      { "Cache-Control": "no-store", "Retry-After": "60" }
    );
  } catch {
    return error("RATE_LIMITER_UNAVAILABLE", "This operation is temporarily unavailable.", 503);
  }
}
