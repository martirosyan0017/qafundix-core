import { BRAND_COLORS, compactLogoSvg, faviconSvg } from './brand.js';
import { formatDuration } from './model.js';
import type { HistoryEntry, ReportTest, TestReport, TestStatus } from './types.js';

const STATUS_LABELS: Record<TestStatus, string> = {
  passed: 'Passed',
  failed: 'Failed',
  blocked: 'Blocked',
  skipped: 'Skipped',
  notRun: 'Not run',
};
const STATUS_ORDER: readonly TestStatus[] = ['failed', 'notRun', 'blocked', 'skipped', 'passed'];

export function escapeHtml(value: unknown): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** `2026-12-01 11:50:19 (UTC+4)` in the time zone of the machine that ran the tests. */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  const pad = (value: number) => String(Math.abs(value)).padStart(2, '0');
  const offset = -date.getTimezoneOffset();
  const zone =
    offset === 0
      ? 'UTC'
      : `UTC${offset > 0 ? '+' : '-'}${Math.floor(Math.abs(offset) / 60)}${offset % 60 ? `:${pad(offset % 60)}` : ''}`;
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())} (${zone})`
  );
}

export interface RenderOptions {
  /** Prefix for files copied next to the run (videos, traces), relative to this page. */
  assetBase?: string;
  /** Prefix from this page to the report folder, for links to earlier runs. */
  rootPrefix?: string;
}

function ring(report: TestReport): string {
  const { stats } = report;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const parts = stats.total
    ? STATUS_ORDER.slice()
        .reverse()
        .map((status) => {
          const length = (stats[status] / stats.total) * circumference;
          const arc = `<circle class="seg ${status}" r="${radius}" cx="60" cy="60" stroke-dasharray="${length.toFixed(2)} ${circumference.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}"/>`;
          offset += length;
          return length ? arc : '';
        })
        .join('')
    : '';
  return (
    `<div class="ring" role="img" aria-label="Pass rate ${stats.passRate}%">` +
    `<svg viewBox="0 0 120 120" aria-hidden="true"><circle class="track" r="${radius}" cx="60" cy="60"/>${parts}</svg>` +
    `<div class="ring-in"><b>${stats.passRate}%</b><span>Pass rate</span></div></div>`
  );
}

function tiles(report: TestReport): string {
  const { stats, run } = report;
  const tile = (kind: string, value: string | number, label: string) =>
    `<div class="tile ${kind}"><b>${escapeHtml(value)}</b><span>${label}</span></div>`;
  const bar = STATUS_ORDER.slice()
    .reverse()
    .filter((status) => stats[status] > 0)
    .map(
      (status) =>
        `<i class="${status}" style="flex-grow:${stats[status]}" title="${STATUS_LABELS[status]}: ${stats[status]}"></i>`,
    )
    .join('');
  return (
    `<div class="tiles">${tile('total', stats.total, 'Tests')}${tile('passed', stats.passed, 'Passed')}` +
    `${tile('failed', stats.failed, 'Failed')}${tile('blocked', stats.blocked, 'Blocked')}` +
    `${tile('skipped', stats.skipped, 'Skipped')}${tile('notRun', stats.notRun, 'Not run')}` +
    `${tile('time', formatDuration(run.durationMs), 'Duration')}</div>` +
    `<div class="stack" aria-hidden="true">${bar || '<i class="empty"></i>'}</div>`
  );
}

function chip(label: string, value: string | undefined, extra = '', href?: string): string {
  if (!value) return '';
  const content = href
    ? `<a href="${escapeHtml(href)}" target="_blank" rel="noopener">${escapeHtml(value)}</a>`
    : escapeHtml(value);
  return `<span class="kv ${extra}"><b>${label}</b><span>${content}</span></span>`;
}

function meta(report: TestReport): string {
  const { run, qase } = report;
  return (
    `<div class="meta-col"><div class="meta">` +
    chip('Started', formatDateTime(run.startedAt)) +
    chip('Environment', run.environment) +
    chip('Execution', run.executionType) +
    chip('Platform', run.platform) +
    chip('Device', run.device) +
    chip('OS', run.os) +
    chip('Run', run.ci ?? 'Local', '', run.ciUrl) +
    chip('Base URL', run.baseUrl) +
    chip('Qase', qase.label, `qase-${qase.state}`) +
    chip('Run ID', run.runId, 'mono') +
    `</div>` +
    (run.command
      ? `<details class="cmd"><summary>Run command</summary><code>${escapeHtml(run.command)}</code></details>`
      : '') +
    `</div>`
  );
}

function historyStrip(
  history: readonly HistoryEntry[],
  current: string,
  rootPrefix: string,
): string {
  if (history.length < 2) return '';
  const items = history
    .slice(0, 12)
    .reverse()
    .map((entry) => {
      const label = `${formatDateTime(entry.startedAt)} · ${entry.executionType} · ${entry.stats.passed}/${entry.stats.total} passed`;
      const height = Math.max(12, Math.round(entry.stats.passRate));
      const cls = `h ${entry.status}${entry.runId === current ? ' current' : ''}`;
      return `<a class="${cls}" href="${escapeHtml(`${rootPrefix}${entry.path}/index.html`)}" title="${escapeHtml(label)}" aria-label="${escapeHtml(label)}"><i style="height:${height}%"></i></a>`;
    })
    .join('');
  return `<div class="history"><span class="cap">Recent runs</span><div class="bars">${items}</div></div>`;
}

function qaseCell(test: ReportTest, report: TestReport): string {
  if (!test.qaseIds.length) return '<span class="qid none">—</span>';
  return test.qaseIds
    .map((id) => {
      const label = report.qase.project ? `${report.qase.project}-${id}` : `Q-${id}`;
      const url = report.qase.caseUrl?.replace('{id}', id);
      return url
        ? `<a class="qid" href="${escapeHtml(url)}" target="_blank" rel="noopener">${escapeHtml(label)}</a>`
        : `<span class="qid">${escapeHtml(label)}</span>`;
    })
    .join(' ');
}

function detail(test: ReportTest, assetBase: string): string {
  const parts: string[] = [];
  if (test.reason) parts.push(`<p class="reason">${escapeHtml(test.reason)}</p>`);
  if (test.error) {
    parts.push(`<pre class="msg">${escapeHtml(test.error.message)}</pre>`);
    if (test.error.location) parts.push(`<p class="loc">${escapeHtml(test.error.location)}</p>`);
    if (test.error.stack)
      parts.push(
        `<details class="sub"><summary>Stack trace</summary><pre>${escapeHtml(test.error.stack)}</pre></details>`,
      );
  }
  const images = test.attachments.filter((a) => a.dataUri);
  if (images.length)
    parts.push(
      `<div class="shots">${images
        .map(
          (a) =>
            `<a class="shot" href="#" data-zoom><img loading="lazy" alt="${escapeHtml(a.name)}" src="${a.dataUri}"><span>${escapeHtml(a.name)}</span></a>`,
        )
        .join('')}</div>`,
    );
  const files = test.attachments.filter((a) => a.path);
  if (files.length)
    parts.push(
      `<p class="files">${files
        .map((a) => `<a href="${escapeHtml(assetBase + a.path)}">${escapeHtml(a.name)}</a>`)
        .join('')}</p>`,
    );
  if (test.logs)
    parts.push(
      `<details class="sub"><summary>Logs</summary><pre>${escapeHtml(test.logs)}</pre></details>`,
    );
  return parts.join('');
}

function row(test: ReportTest, report: TestReport, slowest: number, assetBase: string): string {
  const search = [
    test.title,
    test.suite,
    test.file,
    test.feature,
    test.project,
    ...test.qaseIds,
    ...test.tags,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  const sub = [test.suite, test.project].filter(Boolean).join(' · ');
  const ran = test.status === 'passed' || test.status === 'failed' || test.durationMs > 0;
  const width = ran && slowest ? Math.max(2, Math.round((test.durationMs / slowest) * 100)) : 0;
  const flags = [
    test.flaky ? '<span class="flag">flaky</span>' : '',
    test.retries
      ? `<span class="flag">${test.retries} ${test.retries === 1 ? 'retry' : 'retries'}</span>`
      : '',
  ].join('');
  const head =
    `<span class="pill ${test.status}">${STATUS_LABELS[test.status]}</span>` +
    `<span class="ids">${qaseCell(test, report)}</span>` +
    `<span class="t"><b>${escapeHtml(test.title)}</b>${flags}<small>${escapeHtml(sub)}</small></span>` +
    `<span class="d"><span>${ran ? formatDuration(test.durationMs) : '—'}</span><span class="track">${width ? `<i style="width:${width}%"></i>` : ''}</span></span>`;
  const attrs = `class="row ${test.status}" data-status="${test.status}" data-feature="${escapeHtml(test.feature)}" data-search="${escapeHtml(search)}"`;
  const body = detail(test, assetBase);
  return body
    ? `<details ${attrs}><summary class="head">${head}</summary><div class="detail">${body}</div></details>`
    : `<div ${attrs}><div class="head">${head}</div></div>`;
}

function countPills(tests: readonly ReportTest[]): string {
  return STATUS_ORDER.slice()
    .reverse()
    .map((status) => {
      const count = tests.filter((test) => test.status === status).length;
      return count
        ? `<span class="pill ${status}">${count} ${STATUS_LABELS[status].toLowerCase()}</span>`
        : '';
    })
    .join('');
}

function groupBy<T>(items: readonly T[], key: (item: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const name = key(item);
    const group = groups.get(name);
    if (group) group.push(item);
    else groups.set(name, [item]);
  }
  return groups;
}

const failing = (tests: readonly ReportTest[]) =>
  tests.some((test) => test.status === 'failed' || test.status === 'notRun');
/** Features with failures first, then those with tests that did not run, then the rest. */
const severity = (tests: readonly ReportTest[]) =>
  tests.some((test) => test.status === 'failed') ? 2 : failing(tests) ? 1 : 0;

function results(report: TestReport, assetBase: string): string {
  const slowest = Math.max(0, ...report.tests.map((test) => test.durationMs));
  const openAll = report.tests.length <= 60;
  const features = [...groupBy(report.tests, (test) => test.feature)].sort(
    ([a, aTests], [b, bTests]) => severity(bTests) - severity(aTests) || a.localeCompare(b),
  );
  return features
    .map(([feature, tests]) => {
      const specs = [...groupBy(tests, (test) => test.file)]
        .map(([file, specTests]) => {
          const duration = specTests.reduce((sum, test) => sum + test.durationMs, 0);
          const open = openAll || failing(specTests) ? ' open' : '';
          return (
            `<details class="spec"${open}><summary><span class="name">${escapeHtml(file)}</span>` +
            `<span class="time">${formatDuration(duration)}</span><span class="counts">${countPills(specTests)}</span></summary>` +
            `<div class="rows">${specTests.map((test) => row(test, report, slowest, assetBase)).join('')}</div></details>`
          );
        })
        .join('');
      const passed = tests.filter((test) => test.status === 'passed').length;
      return (
        `<section class="feature" data-feature="${escapeHtml(feature)}"><h2>${escapeHtml(feature)}` +
        `<span class="pill ${failing(tests) ? 'failed' : 'passed'}">${passed} / ${tests.length}</span></h2>${specs}</section>`
      );
    })
    .join('');
}

function toolbar(report: TestReport): string {
  const { stats } = report;
  const filters: [string, string, number][] = [
    ['all', 'All', stats.total],
    ['failed', 'Failed', stats.failed],
    ['blocked', 'Blocked', stats.blocked],
    ['passed', 'Passed', stats.passed],
    ['skipped', 'Skipped', stats.skipped],
    ['notRun', 'Not run', stats.notRun],
  ];
  const features = [...new Set(report.tests.map((test) => test.feature))].sort((a, b) =>
    a.localeCompare(b),
  );
  return (
    `<div class="toolbar" role="search">` +
    `<div class="chips">${filters
      .map(
        ([value, label, count]) =>
          `<button type="button" class="fchip ${value}" data-filter="${value}" aria-pressed="${value === 'all'}">${label} <b>${count}</b></button>`,
      )
      .join('')}</div>` +
    `<select id="feature" aria-label="Feature"><option value="all">All features</option>${features
      .map((feature) => `<option value="${escapeHtml(feature)}">${escapeHtml(feature)}</option>`)
      .join('')}</select>` +
    `<input id="search" type="search" placeholder="Search title, file or Qase ID  ( / )" aria-label="Search tests" autocomplete="off">` +
    `<span class="fold"><button type="button" data-fold="open">Expand all</button><button type="button" data-fold="close">Collapse all</button></span>` +
    `</div>`
  );
}

function pageTitle(report: TestReport): string {
  const { stats, run, branding } = report;
  return `${run.status === 'passed' ? '✓' : '✕'} ${run.executionType} · ${stats.passed}/${stats.total} passed · ${branding.project} — ${branding.company ?? branding.product}`;
}

/** Relative luminance of a checked hex colour (0 black … 1 white). */
export function luminance(hex: string): number {
  const full = hex.length === 4 ? hex.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3') : hex;
  const channel = (index: number) => {
    const value = parseInt(full.slice(1 + index * 2, 3 + index * 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(1) + 0.0722 * channel(2);
}

/** CSS variables for a custom theme; header text turns dark on a light header. */
function themeCss(report: TestReport): string {
  const theme = report.branding.theme;
  if (!theme) return '';
  const vars: string[] = [];
  if (theme.accent) vars.push(`--orange:${theme.accent}`);
  if (theme.header) {
    vars.push(`--ink:${theme.header}`);
    if (luminance(theme.header) > 0.4)
      vars.push('--head-text:#16171a', '--head-soft:#3b3d45', '--head-muted:#5d6069');
  }
  return `<style>:root{${vars.join(';')}}</style>`;
}

/** The dashboard as one self-contained HTML page: no network, fonts or files needed. */
export function renderDashboard(report: TestReport, options: RenderOptions = {}): string {
  const { branding, run, stats } = report;
  const assetBase = options.assetBase ?? '';
  const rootPrefix = options.rootPrefix ?? '';
  const favicon = branding.favicon ?? `data:image/svg+xml,${encodeURIComponent(faviconSvg())}`;
  const faviconType = /^data:([^;,]+)/.exec(favicon)?.[1] ?? 'image/svg+xml';
  const lightHeader = branding.theme?.header ? luminance(branding.theme.header) > 0.4 : false;
  const logo = branding.logo
    ? `<img class="custom-logo" src="${escapeHtml(branding.logo)}" alt="${escapeHtml(branding.company ?? branding.project)}">`
    : `<span class="logo">${compactLogoSvg({ title: 'QAFundix', onDark: !lightHeader })}</span>`;
  const statusText =
    run.status === 'passed' ? 'Passed' : run.interrupted ? 'Failed · interrupted' : 'Failed';
  const identity = [
    branding.company ? `<span><b>Company</b>${escapeHtml(branding.company)}</span>` : '',
    `<span><b>Project</b>${escapeHtml(branding.project)}</span>`,
    `<span><b>Module</b>${escapeHtml(run.module === 'api' ? 'API' : run.module.charAt(0).toUpperCase() + run.module.slice(1))}</span>`,
  ].join('');
  const fileName = `${branding.project.replace(/[^\w.-]+/g, '-')}-report-${run.runId}.html`;
  const noQase =
    report.qase.state === 'not-configured' && !report.tests.some((test) => test.qaseIds.length);

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="generator" content="${escapeHtml(report.generator)}">
<title>${escapeHtml(pageTitle(report))}</title>
<link rel="icon" type="${escapeHtml(faviconType)}" href="${escapeHtml(favicon)}">
<style>${CSS}</style>${themeCss(report)}
</head>
<body class="${noQase ? 'no-qase' : ''}">
<header class="top">
  <div class="wrap top-in">
    <div class="brand">
      ${logo}
      <p class="eyebrow">${escapeHtml(branding.product)}</p>
      <h1>${escapeHtml(branding.title)}</h1>
      <p class="identity">${identity}</p>
    </div>
    <div class="actions">
      <button type="button" class="dl" id="download" data-name="${escapeHtml(fileName)}" title="Saves this report as one HTML file with results and failure screenshots. Screenshots can show personal data: check them before sharing.">Download report</button>
      <span class="result ${run.status}" role="status">${statusText}</span>
    </div>
  </div>
</header>
<main class="wrap">
  <section class="summary" aria-label="Summary">
    <div class="sum-top">${ring(report)}<div class="sum-main">${tiles(report)}</div></div>
    <div class="sum-meta">${meta(report)}${historyStrip(report.history, run.runId, rootPrefix)}</div>
  </section>
  ${stats.total ? toolbar(report) : ''}
  <div id="results">${stats.total ? results(report, assetBase) : '<p class="empty">No tests were found for this run.</p>'}</div>
  <p class="empty" id="empty" hidden>No tests match these filters.</p>
</main>
<footer class="wrap foot">
  <span>${compactLogoSvg({ onDark: false, title: '' }).replace('<svg', '<svg class="foot-logo"')}</span>
  <span>Generated by ${escapeHtml(report.generator)} · ${escapeHtml(formatDateTime(run.finishedAt))}</span>
</footer>
<div class="zoom" id="zoom" hidden><img alt=""></div>
<script>${SCRIPT}</script>
</body>
</html>
`;
}

const CSS = `
:root{--ink:${BRAND_COLORS.black};--char:${BRAND_COLORS.charcoal};--orange:${BRAND_COLORS.orange};
--head-text:#fff;--head-soft:#c9cad0;--head-muted:#8d8f98;
--bg:#f4f4f1;--card:#fff;--text:#16171a;--muted:#686a72;--line:#e3e3de;--soft:#f0f0ec;
--passed:#1f9d57;--failed:#e0453f;--blocked:#7b61d1;--skipped:#8c9098;--notRun:#3f434b;
--passed-bg:#e3f4ea;--failed-bg:#fde8e7;--blocked-bg:#eeeafb;--skipped-bg:#eeeff1;--notRun-bg:#e6e7ea;
--mono:ui-monospace,"Cascadia Mono",Consolas,"SF Mono",monospace;
font-family:"Segoe UI Variable Text","Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;color:var(--text);background:var(--bg)}
@media (prefers-color-scheme:dark){:root{--bg:#0f1012;--card:#17181b;--text:#ececee;--muted:#9c9ea6;--line:#2a2b30;--soft:#1e1f23;
--notRun:#a3a6ad;--passed-bg:#143222;--failed-bg:#3a1717;--blocked-bg:#251f3d;--skipped-bg:#24262a;--notRun-bg:#24262a}}
*{box-sizing:border-box}body{margin:0;font-size:14px;line-height:1.45;-webkit-font-smoothing:antialiased}
.wrap{max-width:1180px;margin:0 auto;padding:0 24px}
button,select,input{font:inherit;color:inherit}
a{color:inherit}
.top{background:var(--ink);color:var(--head-text);padding:26px 0 92px;border-bottom:3px solid var(--orange)}
.top-in{display:flex;justify-content:space-between;align-items:flex-start;gap:24px}
.logo svg{height:30px;width:auto;display:block}.custom-logo{max-height:40px;max-width:220px;display:block}
.eyebrow{margin:18px 0 2px;font-size:11px;letter-spacing:.16em;text-transform:uppercase;color:var(--orange);font-weight:600}
h1{margin:0;font-size:26px;line-height:1.2;font-weight:700;letter-spacing:-.01em}
.identity{display:flex;flex-wrap:wrap;gap:6px 18px;margin:8px 0 0;color:var(--head-soft);font-size:13px}
.identity b{font-weight:500;color:var(--head-muted);margin-right:6px;font-size:11px;text-transform:uppercase;letter-spacing:.08em}
.actions{display:flex;gap:10px;align-items:center;flex-shrink:0;padding-top:2px}
.dl{background:var(--head-text);color:var(--ink);border:0;border-radius:8px;padding:9px 16px;font-weight:600;cursor:pointer}
.dl:hover{background:var(--orange);color:#fff}.dl:focus-visible{outline:2px solid var(--orange);outline-offset:3px}
.result{border-radius:8px;padding:8px 16px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;font-size:13px;border:1.5px solid}
.result.passed{color:#7ee2a6;border-color:#2f7a4d;background:#10281a}.result.failed{color:#ff9c97;border-color:#8a2e2a;background:#2c1312}
.summary{background:var(--card);border:1px solid var(--line);border-radius:14px;margin-top:-68px;padding:24px;position:relative}
.sum-top{display:flex;gap:28px;align-items:center}
.ring{position:relative;width:148px;height:148px;flex-shrink:0}
.ring svg{width:100%;height:100%;transform:rotate(-90deg)}
.ring circle{fill:none;stroke-width:13}.ring .track{stroke:var(--soft)}
.seg.passed{stroke:var(--passed)}.seg.failed{stroke:var(--failed)}.seg.blocked{stroke:var(--blocked)}.seg.skipped{stroke:var(--skipped)}.seg.notRun{stroke:var(--notRun)}
.ring-in{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center}
.ring-in b{font-size:30px;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.ring-in span{font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
.sum-main{flex:1;min-width:0}
.tiles{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:10px}
.tile{background:var(--soft);border-radius:10px;padding:12px 14px;border-left:3px solid var(--muted)}
.tile b{display:block;font-size:24px;font-weight:700;font-variant-numeric:tabular-nums;line-height:1.15;white-space:nowrap}
.tile span{font-size:11px;letter-spacing:.09em;text-transform:uppercase;color:var(--muted)}
.tile.total{border-color:var(--text)}.tile.time{border-color:var(--orange)}.tile.time b{font-size:20px;line-height:1.45}
.tile.passed{border-color:var(--passed)}.tile.passed b{color:var(--passed)}.tile.failed{border-color:var(--failed)}.tile.failed b{color:var(--failed)}
.tile.blocked{border-color:var(--blocked)}.tile.blocked b{color:var(--blocked)}.tile.skipped{border-color:var(--skipped)}.tile.notRun{border-color:var(--notRun)}
.stack{display:flex;height:8px;border-radius:99px;overflow:hidden;margin-top:14px;background:var(--soft);gap:2px}
.stack i{display:block;min-width:4px}.stack .passed{background:var(--passed)}.stack .failed{background:var(--failed)}.stack .blocked{background:var(--blocked)}.stack .skipped{background:var(--skipped)}.stack .notRun{background:var(--notRun)}
.sum-meta{display:flex;justify-content:space-between;gap:20px;align-items:flex-end;border-top:1px solid var(--line);margin-top:22px;padding-top:16px}
.meta{display:flex;flex-wrap:wrap;gap:8px}
.kv{display:inline-flex;gap:8px;align-items:baseline;background:var(--soft);border-radius:7px;padding:6px 10px;font-size:13px}
.kv b{font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);font-weight:600}
.kv.mono span{font-family:var(--mono);font-size:12px}.kv a{color:var(--orange);text-decoration:none}.kv a:hover{text-decoration:underline}
.kv.qase-enabled span{color:var(--passed)}.kv.qase-incomplete span{color:var(--failed)}.kv.qase-off span,.kv.qase-not-configured span{color:var(--muted)}
.meta-col{flex:1;min-width:0}.cmd{margin-top:10px;font-size:13px;color:var(--muted)}.cmd summary{cursor:pointer}
.cmd code{display:block;margin-top:6px;font-family:var(--mono);font-size:12px;background:var(--soft);padding:8px 10px;border-radius:7px;color:var(--text);overflow-x:auto;white-space:pre}
.history{flex-shrink:0;text-align:right}.cap{font-size:10.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);font-weight:600}
.bars{display:flex;gap:4px;height:40px;align-items:flex-end;margin-top:6px;justify-content:flex-end}
.h{display:flex;align-items:flex-end;width:12px;height:100%;background:var(--soft);border-radius:3px;overflow:hidden}
.h i{display:block;width:100%}.h.passed i{background:var(--passed)}.h.failed i{background:var(--failed)}
.h.current{outline:2px solid var(--orange);outline-offset:1px}
.toolbar{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:26px 0 18px}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.fchip{border:1px solid var(--line);background:var(--card);border-radius:99px;padding:6px 13px;cursor:pointer;font-size:13px}
.fchip b{font-weight:600;margin-left:3px;font-variant-numeric:tabular-nums}
.fchip:hover{border-color:var(--muted)}.fchip[aria-pressed=true]{background:var(--text);color:var(--card);border-color:var(--text)}
.fchip:focus-visible,select:focus-visible,input:focus-visible,.fold button:focus-visible,summary:focus-visible{outline:2px solid var(--orange);outline-offset:2px}
select,input[type=search]{border:1px solid var(--line);background:var(--card);border-radius:8px;padding:7px 10px;font-size:13px}
input[type=search]{flex:1;min-width:200px}
.fold{display:flex;gap:4px}.fold button{border:0;background:none;color:var(--muted);cursor:pointer;font-size:13px;padding:6px 8px;border-radius:6px}.fold button:hover{color:var(--text);background:var(--soft)}
.feature{margin-bottom:26px}
.feature h2{display:flex;align-items:center;gap:10px;font-size:13px;letter-spacing:.12em;text-transform:uppercase;margin:0 0 10px;font-weight:700}
.spec{background:var(--card);border:1px solid var(--line);border-radius:12px;margin-bottom:10px;overflow:hidden}
.spec>summary{display:flex;align-items:center;gap:12px;padding:12px 16px;cursor:pointer;list-style:none;border-bottom:1px solid transparent}
.spec[open]>summary{border-bottom-color:var(--line)}
.spec>summary::before,.row>summary .pill::before{content:""}
.spec>summary::-webkit-details-marker,.row>summary::-webkit-details-marker{display:none}
.spec>summary::before{width:7px;height:7px;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);transform:rotate(-45deg);transition:transform .15s;margin-right:2px}
.spec[open]>summary::before{transform:rotate(45deg)}
.spec .name{font-family:var(--mono);font-size:13px;font-weight:600}.spec .time{font-family:var(--mono);font-size:12px;color:var(--muted)}
.counts{margin-left:auto;display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
.pill{display:inline-block;border-radius:99px;padding:2px 10px;font-size:12px;font-weight:600;white-space:nowrap;letter-spacing:0;text-transform:none}
.pill.passed{background:var(--passed-bg);color:var(--passed)}.pill.failed{background:var(--failed-bg);color:var(--failed)}
.pill.blocked{background:var(--blocked-bg);color:var(--blocked)}.pill.skipped{background:var(--skipped-bg);color:var(--skipped)}.pill.notRun{background:var(--notRun-bg);color:var(--notRun)}
.row{border-top:1px solid var(--line)}.rows>.row:first-child{border-top:0}
.head{display:grid;grid-template-columns:92px 96px minmax(0,1fr) 150px;gap:14px;align-items:center;padding:11px 16px;list-style:none}
.no-qase .head{grid-template-columns:92px minmax(0,1fr) 150px}.no-qase .ids{display:none}
details.row>summary{cursor:pointer}details.row>summary:hover,details.row[open]>summary{background:var(--soft)}
.row.failed{box-shadow:inset 3px 0 var(--failed)}.row.notRun{box-shadow:inset 3px 0 var(--notRun)}
.head .pill{text-align:center}
.qid{font-family:var(--mono);font-size:12px;font-weight:600;color:var(--orange);text-decoration:none}.qid.none{color:var(--muted);font-weight:400}a.qid:hover{text-decoration:underline}
.t{min-width:0}.t b{font-weight:600}.t small{display:block;color:var(--muted);font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.flag{display:inline-block;margin-left:8px;font-size:11px;padding:0 7px;border-radius:99px;border:1px solid var(--line);color:var(--muted);vertical-align:1px}
.d{text-align:right;font-family:var(--mono);font-size:12px;color:var(--muted)}
.d .track{display:flex;justify-content:flex-end;margin-top:6px;height:4px}.d i{display:block;height:4px;border-radius:99px;background:var(--orange);opacity:.75;max-width:100%}
.detail{padding:4px 16px 16px 122px;border-top:1px dashed var(--line)}
.no-qase .detail{padding-left:122px}
.msg{white-space:pre-wrap;word-break:break-word;font-family:var(--mono);font-size:12.5px;background:var(--failed-bg);border-radius:8px;padding:10px 12px;margin:12px 0 6px}
.loc{font-family:var(--mono);font-size:12px;color:var(--muted);margin:0 0 6px}
.reason{margin:12px 0 4px;color:var(--muted)}
.sub{margin-top:8px}.sub summary{cursor:pointer;color:var(--muted);font-size:13px}
.sub pre{white-space:pre-wrap;word-break:break-word;font-family:var(--mono);font-size:12px;background:var(--soft);border-radius:8px;padding:10px 12px;max-height:420px;overflow:auto}
.shots{display:flex;flex-wrap:wrap;gap:10px;margin-top:10px}
.shot{display:block;width:180px;text-decoration:none;color:var(--muted);font-size:11.5px}
.shot img{display:block;width:100%;max-height:320px;object-fit:contain;object-position:top;border:1px solid var(--line);border-radius:8px;background:var(--soft);cursor:zoom-in}
.shot span{display:block;margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.files{display:flex;gap:12px;margin:10px 0 0}.files a{color:var(--orange);font-size:13px}
.empty{color:var(--muted);text-align:center;padding:40px 0}
.foot{display:flex;justify-content:space-between;align-items:center;gap:16px;color:var(--muted);font-size:12px;padding-top:10px;padding-bottom:36px}
.foot-logo{height:16px;width:auto;display:block;opacity:.8}
@media (prefers-color-scheme:dark){.foot-logo path[fill="${BRAND_COLORS.black}"]{fill:#fff}.foot-logo g[stroke="${BRAND_COLORS.black}"]{stroke:#fff}}
.zoom{position:fixed;inset:0;background:rgba(0,0,0,.86);display:flex;align-items:center;justify-content:center;padding:24px;cursor:zoom-out;z-index:10}
.zoom[hidden]{display:none}.zoom img{max-width:100%;max-height:100%;border-radius:8px}
@media (max-width:980px){.tiles{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media (max-width:720px){.wrap{padding:0 14px}.top{padding:18px 0 84px}.top-in{flex-direction:column;gap:14px}h1{font-size:21px}
.sum-top{flex-direction:column;gap:18px}.sum-main{width:100%}.tiles{grid-template-columns:repeat(2,minmax(0,1fr))}.summary{padding:16px}
.sum-meta{flex-direction:column;align-items:stretch}.history{text-align:left}.bars{justify-content:flex-start}
.head,.no-qase .head{grid-template-columns:auto minmax(0,1fr);gap:6px 10px}.head .ids{grid-column:2;grid-row:1;justify-self:end}
.no-qase .head .ids{display:none}.head .t{grid-column:1/-1}.head .d{grid-column:1/-1;text-align:left;display:flex;align-items:center;gap:10px}.head .d .track{flex:1;margin:0;justify-content:flex-start}
.detail,.no-qase .detail{padding:4px 14px 14px}.spec>summary{flex-wrap:wrap}.counts{margin-left:0;justify-content:flex-start;flex-basis:100%}
.toolbar input[type=search]{min-width:100%}.fold{display:none}.shot{width:calc(50% - 5px)}}
@media print{.toolbar,.dl,.fold,.history{display:none}.top{padding-bottom:20px;print-color-adjust:exact;-webkit-print-color-adjust:exact}.summary{margin-top:16px}details>*{display:block}}
`;

const SCRIPT = `(function(){
var d=document,q=function(s,r){return(r||d).querySelector(s)},qa=function(s,r){return Array.prototype.slice.call((r||d).querySelectorAll(s))};
var state={status:'all',feature:'all',text:''},rows=qa('.row'),search=q('#search'),feature=q('#feature');
function apply(){var t=state.text.trim().toLowerCase(),shown=0,filtering=state.status!=='all'||state.feature!=='all'||t;
rows.forEach(function(r){var ok=(state.status==='all'||r.dataset.status===state.status)&&(state.feature==='all'||r.dataset.feature===state.feature)&&(!t||r.dataset.search.indexOf(t)>=0);r.hidden=!ok;if(ok)shown++});
qa('.spec').forEach(function(s){s.hidden=!q('.row:not([hidden])',s);if(filtering&&!s.hidden)s.open=true});
qa('.feature').forEach(function(f){f.hidden=!q('.spec:not([hidden])',f)});
var e=q('#empty');if(e)e.hidden=shown>0||!rows.length;
qa('[data-filter]').forEach(function(b){b.setAttribute('aria-pressed',String(b.dataset.filter===state.status))})}
qa('[data-filter]').forEach(function(b){b.addEventListener('click',function(){state.status=b.dataset.filter;apply()})});
if(feature)feature.addEventListener('change',function(){state.feature=feature.value;apply()});
if(search)search.addEventListener('input',function(){state.text=search.value;apply()});
qa('[data-fold]').forEach(function(b){b.addEventListener('click',function(){var open=b.dataset.fold==='open';qa('.spec').forEach(function(s){s.open=open})})});
d.addEventListener('keydown',function(ev){if(ev.key==='/'&&search&&d.activeElement!==search){ev.preventDefault();search.focus()}
if(ev.key==='Escape'){if(!zoom.hidden){zoom.hidden=true}else if(search&&d.activeElement===search){search.value='';state.text='';apply()}}});
var zoom=q('#zoom'),zimg=q('img',zoom);
qa('[data-zoom]').forEach(function(a){a.addEventListener('click',function(ev){ev.preventDefault();var img=q('img',a);zimg.src=img.src;zimg.alt=img.alt;zoom.hidden=false})});
zoom.addEventListener('click',function(){zoom.hidden=true});
var dl=q('#download');if(dl)dl.addEventListener('click',function(){var saved={status:state.status,feature:state.feature,text:state.text};
state.status='all';state.feature='all';state.text='';apply();zoom.hidden=true;zimg.removeAttribute('src');
var html='<!DOCTYPE html>\\n'+d.documentElement.outerHTML;state.status=saved.status;state.feature=saved.feature;state.text=saved.text;apply();
var url=URL.createObjectURL(new Blob([html],{type:'text/html'})),a=d.createElement('a');a.href=url;a.download=dl.dataset.name||'qafundix-report.html';d.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},1000)});
})();`;
