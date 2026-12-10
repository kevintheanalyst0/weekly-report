// The weekly report itself: totals, comparison with the previous week, daily shape, products, branches, sellers.
import { Dataset, Engine, weekStart, dayToISO, dayToYMD, fmt } from "../kit/src/core/index.js";

const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const WEEKDAYS = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];

/** Change between this week and the previous one. pct is null when there is no previous value to compare. */
export function delta(cur, prev) {
  if (cur === null || prev === null || prev === undefined || cur === undefined) return { abs: null, pct: null, dir: null };
  const abs = cur - prev;
  const pct = prev !== 0 ? abs / Math.abs(prev) : null;
  const dir = Math.abs(abs) < 1e-9 ? "flat" : abs > 0 ? "up" : "down";
  return { abs, pct, dir };
}

/** "9–15 nov 2026", "26 oct – 1 nov 2026". */
export function weekLabel(start) {
  const a = dayToYMD(start), b = dayToYMD(start + 6);
  if (a.y !== b.y) return `${a.d} ${MONTHS[a.m - 1]} ${a.y} – ${b.d} ${MONTHS[b.m - 1]} ${b.y}`;
  if (a.m !== b.m) return `${a.d} ${MONTHS[a.m - 1]} – ${b.d} ${MONTHS[b.m - 1]} ${b.y}`;
  return `${a.d}–${b.d} ${MONTHS[b.m - 1]} ${b.y}`;
}

/** Weeks (Monday start) that have data, newest first, each with its number of lines. */
export function availableWeeks(rows) {
  const counts = new Map();
  for (const r of rows) { const w = weekStart(r.date); counts.set(w, (counts.get(w) || 0) + 1); }
  return [...counts].sort((x, y) => y[0] - x[0]).map(([start, lines]) => ({ start, lines, label: weekLabel(start) }));
}

function toEngine(rows) {
  const has = (k) => rows.length > 0 && rows[0][k] !== undefined;
  const schema = [{ name: "date", type: "date" }, { name: "total", type: "number" }];
  for (const k of ["order", "branch", "seller", "product", "category"]) if (has(k)) schema.push({ name: k, type: "text" });
  if (has("quantity")) schema.push({ name: "quantity", type: "number" });
  const records = rows.map((r) => ({ ...r, date: dayToISO(r.date) })); // ISO text keeps day numbers from being read as Excel serials
  return { engine: new Engine(Dataset.fromRecords(records, schema)), has };
}

const SUM = { name: "v", op: "sum", column: "total" };

function slice(engine, has, from, to) {
  engine.setRange("date", from, to);
  const out = { lines: engine.count() };
  out.sales = engine.totals([SUM]).v;
  out.orders = has("order") ? engine.totals([{ name: "o", op: "distinct", column: "order" }]).o : null;
  out.units = has("quantity") ? engine.totals([{ name: "u", op: "sum", column: "quantity" }]).u : null;
  out.daily = new Map(engine.query({ dims: ["date"], measures: [SUM] }).map((r) => [r.date, r.v]));
  const group = (dim) => (has(dim)
    ? new Map(engine.query({ dims: [dim], measures: [SUM, ...(has("quantity") ? [{ name: "u", op: "sum", column: "quantity" }] : [])] }).map((r) => [r[dim], { sales: r.v, units: r.u ?? null }]))
    : null);
  out.products = group("product");
  out.branches = group("branch");
  out.sellers = group("seller");
  engine.clear("date");
  return out;
}

function compare(curMap, prevMap, { limit, byShare } = {}) {
  if (!curMap) return [];
  const total = [...curMap.values()].reduce((s, x) => s + x.sales, 0);
  const rows = [...curMap].map(([name, c]) => {
    const p = prevMap && prevMap.get(name);
    return { name, sales: c.sales, units: c.units, prev: p ? p.sales : prevMap ? 0 : null, ...(byShare ? { share: total ? c.sales / total : null } : {}), change: delta(c.sales, p ? p.sales : prevMap ? 0 : null) };
  });
  rows.sort((a, b) => b.sales - a.sales);
  return limit ? rows.slice(0, limit) : rows;
}

/**
 * Build the report for one week. rows come from prepareRows(). `week` is a Monday day number (defaults to the latest).
 */
export function buildReport(rows, { week } = {}) {
  if (rows.length === 0) return null;
  const { engine, has } = toEngine(rows);
  const maxDay = rows.reduce((m, r) => (r.date > m ? r.date : m), -Infinity);
  const start = week ?? weekStart(maxDay);
  const end = start + 6;
  const prevStart = start - 7;
  const cur = slice(engine, has, start, end);
  const prev = slice(engine, has, prevStart, prevStart + 6);
  const prevHasData = prev.lines > 0;
  const P = (v) => (prevHasData ? v : null);

  const daysWithData = [...cur.daily.keys()].length;
  const kpis = {
    sales: { cur: cur.sales, prev: P(prev.sales), change: delta(cur.sales, P(prev.sales)) },
    orders: cur.orders === null ? null : { cur: cur.orders, prev: P(prev.orders), change: delta(cur.orders, P(prev.orders)) },
    units: cur.units === null ? null : { cur: cur.units, prev: P(prev.units), change: delta(cur.units, P(prev.units)) },
  };
  if (cur.orders) {
    const t = cur.sales / cur.orders;
    const pt = prevHasData && prev.orders ? prev.sales / prev.orders : null;
    kpis.ticket = { cur: t, prev: pt, change: delta(t, pt) };
  } else kpis.ticket = null;

  const daily = Array.from({ length: 7 }, (_, i) => ({
    label: `${WEEKDAYS[i]} ${dayToYMD(start + i).d}`, day: start + i,
    cur: cur.daily.get(start + i) ?? 0, prev: prevHasData ? (prev.daily.get(prevStart + i) ?? 0) : null,
    hasData: cur.daily.has(start + i),
  }));

  return {
    week: { start, end, label: weekLabel(start), partial: maxDay < end && start === weekStart(maxDay), daysWithData },
    prevWeek: { start: prevStart, label: weekLabel(prevStart), hasData: prevHasData },
    kpis, daily,
    products: compare(cur.products, prevHasData ? prev.products : null, { limit: 10 }),
    branches: compare(cur.branches, prevHasData ? prev.branches : null, { byShare: true }),
    sellers: compare(cur.sellers, prevHasData ? prev.sellers : null, { byShare: true }),
    lines: cur.lines,
    sections: { orders: has("order"), units: has("quantity"), products: has("product"), branches: has("branch"), sellers: has("seller") },
  };
}

/** "+12.4 %" / "−3.1 %" / "sin semana anterior". */
export function describeChange(change) {
  if (!change || change.dir === null) return "sin semana anterior";
  if (change.pct === null) return change.dir === "flat" ? "igual que la semana anterior" : "nuevo esta semana";
  const sign = change.dir === "up" ? "+" : change.dir === "down" ? "−" : "";
  return `${sign}${fmt.number(Math.abs(change.pct) * 100)} %`;
}
