#!/usr/bin/env node
/**
 * Sweetleaves Paid Media Weekly Report -> data.json
 *
 * Converts the wide-format weekly report CSV (one column-pair per week:
 * value, Var % LW) into a clean JSON the dashboard reads. Handles the real
 * Google Sheets export: a multi-line title cell, "SECTION —" divider rows,
 * 1x/0x ROAS formatting, #DIV/0! and "-" blanks.
 *
 * Usage (run from inside the sweetleaves folder):
 *   cd /Users/morganavenia/Dashboards/sweetleaves
 *   node build/parse-report.mjs
 *
 * Optional args: node build/parse-report.mjs [inputCsv] [outputJson]
 * Defaults: input = data/sweetleaves_raw.csv, output = data/sweetleaves.json
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dir = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dir, "..");
const inPath = resolve(root, process.argv[2] || "data/sweetleaves_raw.csv");
const outPath = resolve(root, process.argv[3] || "data/sweetleaves.json");

// --- full-file CSV parser (handles quoted fields AND quoted newlines) ---
function parseCsv(text) {
  const rows = [];
  let row = [], cur = "", inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { cur += '"'; i++; }
        else inQ = false;
      } else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
    else if (c === "\r") { /* skip */ }
    else cur += c;
  }
  if (cur.length || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

// --- value coercion ---
function toNum(raw) {
  if (raw == null) return null;
  let s = String(raw).trim();
  if (s === "" || s === "-" || s === "—" || s === "#DIV/0!" || s === "N/A") return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (/^\d*:\d{2}$/.test(s)) {                       // time :53 or 1:06 -> seconds
    const [m, sec] = s.split(":");
    const v = (m === "" ? 0 : parseInt(m, 10)) * 60 + parseInt(sec, 10);
    return neg ? -v : v;
  }
  s = s.replace(/[$,%\s]/g, "").replace(/x$/i, "");   // strip $ , % space, trailing x
  if (s === "" || s === "-") return null;
  const n = parseFloat(s);
  if (Number.isNaN(n)) return null;
  return neg ? -n : n;
}

const text = readFileSync(inPath, "utf8");
const rows = parseCsv(text);

// locate header rows dynamically
const labelIdx = rows.findIndex((r) => (r[0] || "").trim().toUpperCase() === "DATA SOURCE");
if (labelIdx < 1) throw new Error('Could not find the "DATA SOURCE" header row in the CSV.');
const labelRow = rows[labelIdx];
const weekNumRow = rows[labelIdx - 1];

const ytdCol = labelRow.findIndex((c) => (c || "").trim() === "YTD");
const qtdCol = labelRow.findIndex((c) => (c || "").trim() === "QTD");

const weekCols = [];
for (let c = 2; c < (ytdCol === -1 ? labelRow.length : ytdCol); c += 2) weekCols.push(c);
const weeks = weekCols.map((c) => ({
  id: (weekNumRow[c] || "").trim(),
  label: (labelRow[c] || "").trim(),
  col: c,
})).filter((w) => /^W\d+/.test(w.id));

const metrics = [];
for (let r = labelIdx + 1; r < rows.length; r++) {
  const row = rows[r];
  let source = (row[0] || "").trim();
  const name = (row[1] || "").trim();
  if (!name) continue;

  const values = weeks.map((w) => toNum(row[w.col]));
  const ytd = ytdCol === -1 ? null : toNum(row[ytdCol]);
  const qtd = qtdCol === -1 ? null : toNum(row[qtdCol]);
  const hasData = values.some((v) => v != null) || ytd != null || qtd != null;

  // skip "GA4 — SITE PERFORMANCE" style section dividers (no source, no data)
  if (!source && !hasData) continue;
  // ROI row ships with an empty source cell — keep its key stable
  if (!source) source = /roi/i.test(name) ? "ROI" : "";

  metrics.push({ key: `${source}|${name}`, source, name, values, ytd, qtd });
}

// trim trailing weeks where every metric is null (future/empty weeks)
let lastIdx = -1;
for (let i = 0; i < weeks.length; i++)
  if (metrics.some((m) => m.values[i] != null)) lastIdx = i;
const keep = lastIdx + 1;
const weeksOut = weeks.slice(0, keep).map(({ id, label }) => ({ id, label }));
for (const m of metrics) m.values = m.values.slice(0, keep);

const out = {
  meta: {
    client: "Sweetleaves",
    title: "Paid Media Performance",
    year: 2026,
    generated: new Date().toISOString().slice(0, 10),
    weeksReported: keep,
    lastWeek: weeksOut[keep - 1] || null,
  },
  weeks: weeksOut,
  metrics,
};

writeFileSync(outPath, JSON.stringify(out, null, 2));
console.log(
  `Wrote ${outPath}\n  weeks: ${keep} (through ${out.meta.lastWeek?.id} ${out.meta.lastWeek?.label})\n  metrics: ${metrics.length}`
);
