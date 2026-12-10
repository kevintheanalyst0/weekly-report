// From raw records (keyed by the client's headers) to clean rows the report can use, plus data-quality notes.
import { parseDate, parseNumber } from "../kit/src/core/index.js";
import { FIELDS } from "./columns.js";

const text = (v) => (v === null || v === undefined ? "" : String(v).trim());

/**
 * records: objects keyed by the client's headers. mapping: {fieldKey: header}.
 * Returns {rows, dropped}. Rows with no valid date or total are dropped and counted.
 */
export function prepareRows(records, mapping) {
  const rows = [];
  let dropped = 0;
  for (const rec of records) {
    const date = parseDate(rec[mapping.date]);
    const total = parseNumber(rec[mapping.total]);
    if (date === null || total === null) { dropped++; continue; }
    const row = { date, total };
    for (const f of FIELDS) {
      if (f.key === "date" || f.key === "total" || !mapping[f.key]) continue;
      row[f.key] = f.key === "quantity" ? parseNumber(rec[mapping[f.key]]) : text(rec[mapping[f.key]]);
    }
    rows.push(row);
  }
  return { rows, dropped };
}

const dupKey = (r) => [r.date, r.order ?? "", r.product ?? "", r.branch ?? "", r.seller ?? "", r.quantity ?? "", r.total].join("|");

/** Number of rows that exactly repeat an earlier row (same day, order, product, branch, seller, quantity, total). */
export function countDuplicates(rows) {
  const seen = new Set();
  let dupes = 0;
  for (const r of rows) {
    const k = dupKey(r);
    if (seen.has(k)) dupes++; else seen.add(k);
  }
  return dupes;
}

export function removeDuplicates(rows) {
  const seen = new Set();
  return rows.filter((r) => { const k = dupKey(r); if (seen.has(k)) return false; seen.add(k); return true; });
}
