import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { parseBuffer, toRecords, parseDate, isoToDay, dayToISO, weekStart } from "../kit/src/core/index.js";
import { autoMap, mappingIsValid, prepareRows, countDuplicates, removeDuplicates, buildReport, availableWeeks, weekLabel, delta, workbookBytes, describeChange } from "../src/index.js";

const XLSX = createRequire(import.meta.url)("../kit/vendor/sheetjs/xlsx.full.min.js");
const csv = readFileSync(new URL("../data/ventas-ejemplo.csv", import.meta.url));
const table = parseBuffer(csv, "ventas-ejemplo.csv").tables[0];
const records = toRecords(table);
const { mapping } = autoMap(table.headers);
const { rows } = prepareRows(records, mapping);

// independent calculation straight from the raw CSV text (dd/mm/yyyy), not through the app's code
const raw = records.map((r) => {
  const [d, m, y] = r.Fecha.split("/").map(Number);
  const day = Math.round(Date.UTC(y, m - 1, d) / 86400000);
  return { day, week: day - ((((day + 3) % 7) + 7) % 7), order: r.Pedido, product: r.Producto, branch: r.Sucursal, seller: r.Vendedor, qty: Number(r.Cantidad), total: Number(r.Total) };
});
const sumWhere = (pred, f) => raw.filter(pred).reduce((s, r) => s + f(r), 0);
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.01, `${a} vs ${b}`);
const lastWeek = Math.max(...raw.map((r) => r.week));

test("columns of the Spanish export are recognized", () => {
  const m = autoMap(table.headers);
  assert.deepEqual(m.missingRequired, []);
  assert.equal(m.mapping.date, "Fecha");
  assert.equal(m.mapping.seller, "Vendedor");
  assert.equal(m.mapping.total, "Total");
  assert.ok(mappingIsValid(m.mapping));
});

test("other common header names are recognized, and gaps are reported", () => {
  const m = autoMap(["Folio", "Día", "Tienda", "Importe", "Cant"]);
  assert.deepEqual(m.mapping, { order: "Folio", date: "Día", branch: "Tienda", total: "Importe", quantity: "Cant" });
  const none = autoMap(["colA", "colB"]);
  assert.deepEqual(none.missingRequired, ["Fecha", "Total"]);
  assert.equal(mappingIsValid({ date: "colA", total: "colA" }), false, "one header cannot play two roles");
});

test("rows without a valid date or total are dropped and counted", () => {
  const out = prepareRows([{ f: "15/11/2026", t: "$1,200.50" }, { f: "no es fecha", t: "10" }, { f: "16/11/2026", t: "" }, { f: "17/11/2026", t: "(30)" }], { date: "f", total: "t" });
  assert.equal(out.rows.length, 2);
  assert.equal(out.dropped, 2);
  assert.equal(out.rows[0].total, 1200.5);
  assert.equal(out.rows[1].total, -30);
});

test("the latest week is chosen by default and the KPIs match an independent calculation", () => {
  const r = buildReport(rows);
  assert.equal(r.week.start, lastWeek);
  const cur = (x) => x.week === lastWeek, prv = (x) => x.week === lastWeek - 7;
  near(r.kpis.sales.cur, sumWhere(cur, (x) => x.total));
  near(r.kpis.sales.prev, sumWhere(prv, (x) => x.total));
  assert.equal(r.kpis.orders.cur, new Set(raw.filter(cur).map((x) => x.order)).size);
  assert.equal(r.kpis.units.cur, sumWhere(cur, (x) => x.qty));
  near(r.kpis.ticket.cur, r.kpis.sales.cur / r.kpis.orders.cur);
  near(r.kpis.sales.change.pct, (r.kpis.sales.cur - r.kpis.sales.prev) / r.kpis.sales.prev);
});

test("any other week can be chosen", () => {
  const weeks = availableWeeks(rows);
  assert.ok(weeks.length >= 52);
  const target = weeks[10].start;
  const r = buildReport(rows, { week: target });
  near(r.kpis.sales.cur, sumWhere((x) => x.week === target, (x) => x.total));
  assert.equal(r.week.label, weekLabel(target));
});

test("daily shape has 7 days and adds up to the week", () => {
  const r = buildReport(rows);
  assert.equal(r.daily.length, 7);
  near(r.daily.reduce((s, d) => s + d.cur, 0), r.kpis.sales.cur);
  near(r.daily.reduce((s, d) => s + d.prev, 0), r.kpis.sales.prev);
  assert.match(r.daily[0].label, /^lun \d+$/);
});

test("products, branches and sellers match and shares add up", () => {
  const r = buildReport(rows);
  const curRows = raw.filter((x) => x.week === lastWeek);
  const byProduct = new Map();
  for (const x of curRows) byProduct.set(x.product, (byProduct.get(x.product) || 0) + x.total);
  const top = [...byProduct].sort((a, b) => b[1] - a[1])[0];
  assert.equal(r.products[0].name, top[0]);
  near(r.products[0].sales, top[1]);
  assert.equal(r.products.length, 10);
  assert.equal(r.branches.length, 4);
  near(r.branches.reduce((s, b) => s + b.share, 0), 1);
  near(r.sellers.reduce((s, b) => s + b.sales, 0), r.kpis.sales.cur);
  assert.ok(r.branches.every((b) => b.change.dir !== null));
});

test("an incomplete latest week is flagged", () => {
  const cutoff = isoToDay("2026-11-11"); // a Wednesday
  const partial = rows.filter((x) => x.date <= cutoff);
  const r = buildReport(partial);
  assert.equal(r.week.partial, true);
  assert.equal(r.week.daysWithData, 3);
  assert.equal(buildReport(rows).week.partial, false);
});

test("a week with no previous week says so instead of inventing a comparison", () => {
  const firstWeek = Math.min(...raw.map((x) => x.week));
  const r = buildReport(rows, { week: firstWeek });
  assert.equal(r.prevWeek.hasData, false);
  assert.equal(r.kpis.sales.prev, null);
  assert.equal(r.kpis.sales.change.dir, null);
  assert.equal(describeChange(r.kpis.sales.change), "sin semana anterior");
});

test("with only date and total, the report still works and hides what it cannot show", () => {
  const slim = prepareRows(records, { date: "Fecha", total: "Total" }).rows;
  const r = buildReport(slim);
  assert.equal(r.kpis.orders, null);
  assert.equal(r.kpis.ticket, null);
  assert.deepEqual(r.products, []);
  near(r.kpis.sales.cur, sumWhere((x) => x.week === lastWeek, (x) => x.total));
  assert.equal(r.sections.products, false);
});

test("loading the same file twice is detected and can be undone", () => {
  assert.equal(countDuplicates(rows), 0);
  const doubled = [...rows, ...rows];
  assert.equal(countDuplicates(doubled), rows.length);
  const wrong = buildReport(doubled);
  const right = buildReport(removeDuplicates(doubled));
  near(wrong.kpis.sales.cur, buildReport(rows).kpis.sales.cur * 2);
  near(right.kpis.sales.cur, buildReport(rows).kpis.sales.cur);
});

test("changes are described in Spanish", () => {
  assert.equal(describeChange(delta(110, 100)), "+10 %");
  assert.equal(describeChange(delta(90, 100)), "−10 %");
  assert.equal(describeChange(delta(5, 0)), "nuevo esta semana");
  assert.equal(describeChange(delta(5, null)), "sin semana anterior");
  assert.equal(delta(100, 100).dir, "flat");
});

test("week labels read naturally", () => {
  assert.equal(weekLabel(isoToDay("2026-11-09")), "9–15 nov 2026");
  assert.equal(weekLabel(isoToDay("2026-10-26")), "26 oct – 1 nov 2026");
  assert.equal(weekLabel(isoToDay("2025-12-29")), "29 dic 2025 – 4 ene 2026");
});

test("the Excel download has one sheet per section with the right numbers", () => {
  const r = buildReport(rows);
  const bytes = workbookBytes({ XLSX, report: r, notes: ["Aviso de prueba"] });
  const wb = XLSX.read(bytes, { type: "array" });
  assert.deepEqual(wb.SheetNames, ["Resumen", "Por día", "Productos", "Sucursales", "Vendedores", "Avisos"]);
  const resumen = XLSX.utils.sheet_to_json(wb.Sheets["Resumen"], { header: 1 });
  const ventas = resumen.find((row) => row[0] === "Ventas");
  near(ventas[1], r.kpis.sales.cur);
  const productos = XLSX.utils.sheet_to_json(wb.Sheets["Productos"], { header: 1 });
  assert.equal(productos.length, 11);
});

test("speed: a full year of lines becomes a report quickly", () => {
  const t0 = performance.now();
  buildReport(rows);
  const ms = performance.now() - t0;
  console.log(`  perf: report from ${rows.length} lines in ${ms.toFixed(0)} ms`);
  assert.ok(ms < 1500, `too slow: ${ms}`);
});
