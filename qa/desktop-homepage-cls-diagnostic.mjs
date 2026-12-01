import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runLighthouse } from './lighthouse-runner.mjs';

const baseUrl = new URL(process.env.BASE_URL || 'https://wealtharrays.com');
if (!['wealtharrays.com', '127.0.0.1'].includes(baseUrl.hostname)) throw new Error('Desktop Lighthouse BASE_URL host is not allowlisted.');
const base = baseUrl.origin;
const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-desktop-home-cls-'));
if (process.env.GITHUB_ENV) fs.appendFileSync(process.env.GITHUB_ENV, 'WA_DESKTOP_CLS_OUTPUT_DIR=' + outputDir + '\\n');
const runsPerRoute = 3;
const url = base + '/';
fs.mkdirSync(outputDir, { recursive: true });

function numeric(report, key) {
  const value = report.audits?.[key]?.numericValue;
  return Number.isFinite(value) ? value : null;
}

function auditItems(report, key) {
  return (report.audits?.[key]?.details?.items || []).map(item => ({
    score: item.score ?? null,
    node: item.node ? {
      type: item.node.nodeType ?? null,
      selector: item.node.selector ?? null,
      snippet: item.node.snippet ?? null,
      boundingRect: item.node.boundingRect ?? null
    } : null,
    cause: item.cause ?? null,
    subItems: item.subItems?.items?.slice(0, 8) ?? []
  }));
}

const runs = [];
for (let run = 1; run <= runsPerRoute; run++) {
  const reportPath = path.join(outputDir, 'desktop-home-run' + run + '.json');
  console.log('\n=== Desktop homepage Lighthouse run ' + run + '/' + runsPerRoute + ': ' + url + ' ===');
  runLighthouse([
    url,
    '--preset=desktop',
    '--form-factor=desktop',
    '--screenEmulation.mobile=false',
    '--screenEmulation.width=1440',
    '--screenEmulation.height=900',
    '--screenEmulation.deviceScaleFactor=1',
    '--throttling-method=simulate',
    '--throttling.rttMs=40',
    '--throttling.throughputKbps=10240',
    '--throttling.cpuSlowdownMultiplier=1',
    '--only-categories=performance,best-practices',
    '--output=json',
    '--output-path=' + reportPath,
    '--save-assets',
    '--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage'
  ], 'Desktop homepage Lighthouse run ' + run + '/' + runsPerRoute);

  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  const row = {
    run,
    performance: report.categories?.performance?.score == null ? null : Math.round(report.categories.performance.score * 100),
    cls: numeric(report, 'cumulative-layout-shift'),
    lcpMs: numeric(report, 'largest-contentful-paint'),
    tbtMs: numeric(report, 'total-blocking-time'),
    clsElements: auditItems(report, 'layout-shift-elements'),
    clsCulprits: auditItems(report, 'layout-shift-culprits'),
    reportPath
  };
  runs.push(row);
  console.log(JSON.stringify(row));
}

const values = runs.map(row => row.cls).filter(value => value != null).sort((a, b) => a - b);
const summary = {
  generatedAt: new Date().toISOString(),
  url,
  environment: {
    preset: 'desktop',
    viewport: '1440x900 CSS px, DPR 1',
    network: 'simulated desktop: 40 ms RTT, 10240 Kbps',
    cpu: '1x slowdown',
    runsPerRoute: runsPerRoute,
    note: 'Diagnostic only; no release gate is applied. CLS culprits are retained from Lighthouse audits and trace assets are uploaded for inspection.'
  },
  medianCls: values.length === runsPerRoute ? values[Math.floor(values.length / 2)] : null,
  runs
};
const summaryPath = path.join(outputDir, 'desktop-homepage-cls-summary.json');
fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
console.log('\nDesktop homepage CLS diagnostic written to ' + summaryPath);
