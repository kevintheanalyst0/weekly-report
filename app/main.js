// Reporte semanal: drop the sales files, get the weekly report. Everything runs in the browser.
import { h, clear, Loading, parseFile, loadScript, download } from "../kit/src/ui/index.js";
import { parseBuffer, toRecords, IntakeError } from "../kit/src/core/index.js";
import { FIELDS, autoMap, mappingIsValid, prepareRows, countDuplicates, removeDuplicates, buildReport, availableWeeks, workbookBytes } from "../src/index.js";
import { dayToISO } from "../kit/src/core/index.js";
import { renderIntake, renderReport, renderMapping, enterPrintMode } from "./view.js";

const BRAND = "Cuadra"; // commercial brand (site and demos only), one line to change
const VENDOR = "kit/vendor/";
const app = document.getElementById("app");
const state = { headers: [], records: [], fileNames: [], mapping: null, dedupe: false, week: null, flash: null, view: null, last: null };

// ---------- loading files ----------
function bestTable(tables) {
  return [...tables].sort((a, b) => autoMap(a.headers).missingRequired.length - autoMap(b.headers).missingRequired.length || b.rows.length - a.rows.length)[0];
}

function tableToRecords(table) {
  return toRecords(table);
}

function resetState() {
  state.view?.dispose?.();
  Object.assign(state, { headers: [], records: [], fileNames: [], mapping: null, dedupe: false, week: null, flash: null, view: null, last: null });
}

function showIntake(message) {
  state.view?.dispose?.();
  state.view = null;
  renderIntake(app, { brand: BRAND, message, onFile: (f) => loadFiles([f]), onSample: loadSample });
}

async function loadFiles(files, { append = false } = {}) {
  clear(app);
  app.append(Loading("Leyendo tu archivo…"));
  try {
    const parsed = [];
    for (const f of files) parsed.push({ name: f.name, table: bestTable((await parseFile(f, { vendorBase: VENDOR })).tables) });
    ingest(parsed, { append });
  } catch (err) {
    const text = err instanceof IntakeError ? err.message : "No pudimos leer el archivo. Inténtalo con otro.";
    if (append && state.records.length) { state.flash = { kind: "error", text }; showAfterLoad(); } else showIntake({ kind: "error", text });
  }
}

function ingest(parsed, { append }) {
  if (!append) resetState();
  for (const { name, table } of parsed) {
    if (state.headers.length && table.headers.join("|") !== state.headers.join("|")) {
      state.flash = { kind: "error", text: `El archivo ${name} tiene columnas distintas a las del primero y no se agregó.` };
      continue;
    }
    if (!state.headers.length) state.headers = table.headers;
    state.records.push(...tableToRecords(table));
    state.fileNames.push(name);
  }
  if (!append || !state.mapping) {
    const m = autoMap(state.headers);
    state.mapping = m.mapping;
  }
  showAfterLoad();
}

async function loadSample() {
  clear(app);
  app.append(Loading("Cargando datos de ejemplo…"));
  try {
    const bytes = new Uint8Array(await (await fetch("data/ventas-ejemplo.csv")).arrayBuffer());
    const table = parseBuffer(bytes, "ventas-ejemplo.csv").tables[0];
    ingest([{ name: "datos de ejemplo", table }], { append: false });
  } catch {
    showIntake({ kind: "error", text: "No se pudieron cargar los datos de ejemplo." });
  }
}

// ---------- screens ----------
function showAfterLoad() {
  if (!mappingIsValid(state.mapping) || new URLSearchParams(location.search).has("mapping")) { showMapping(); return; } // ?mapping: review the column screen
  showReport();
}

function showMapping(message) {
  state.view?.dispose?.();
  state.view = null;
  const previewRows = state.records.slice(0, 4).map((r) => state.headers.map((hd) => r[hd]));
  renderMapping(app, {
    brand: BRAND, headers: state.headers, mapping: state.mapping || {}, fields: FIELDS, previewRows, message,
    onConfirm: (mapping) => { state.mapping = mapping; showReport(); },
    onCancel: () => { resetState(); showIntake(); },
  });
}

function showReport() {
  state.view?.dispose?.();
  const { rows, dropped } = prepareRows(state.records, state.mapping);
  if (rows.length === 0) {
    showMapping({ kind: "error", text: "No encontramos filas con una fecha y un total válidos. Revisa que elegiste bien las columnas." });
    return;
  }
  const dupes = countDuplicates(rows);
  const use = state.dedupe ? removeDuplicates(rows) : rows;
  const weeks = availableWeeks(use);
  const week = weeks.some((w) => w.start === state.week) ? state.week : weeks[0].start;
  state.week = week;
  const report = buildReport(use, { week });
  const negatives = use.filter((r) => r.total < 0).length;
  const missing = FIELDS.filter((f) => !f.required && !state.mapping[f.key]).map((f) => f.label);

  const notes = [];
  if (state.flash) { notes.push(state.flash); state.flash = null; }
  if (dropped > 0) notes.push({ kind: "info", text: `${dropped.toLocaleString("es-MX")} filas se omitieron porque no tenían una fecha o un total válidos.` });
  if (dupes > 0 && !state.dedupe) notes.push({ kind: "info", text: `Hay ${dupes.toLocaleString("es-MX")} filas repetidas. Si cargaste dos veces el mismo archivo, los totales saldrían duplicados.`, action: { label: "Quitar repetidas", run: () => { state.dedupe = true; showReport(); } } });
  if (state.dedupe && dupes > 0) notes.push({ kind: "ok", text: `Se quitaron ${dupes.toLocaleString("es-MX")} filas repetidas.`, action: { label: "Volver a incluirlas", run: () => { state.dedupe = false; showReport(); } } });
  if (negatives > 0) notes.push({ kind: "info", text: `Incluye ${negatives.toLocaleString("es-MX")} líneas con total negativo (por ejemplo, devoluciones); restan del total.` });
  if (missing.length) notes.push({ kind: "info", text: `No encontramos estas columnas: ${missing.join(", ")}. Las secciones que dependen de ellas no aparecen.`, action: { label: "Revisar columnas", run: () => showMapping() } });

  const ctx = {
    report, weeks, notes, brand: BRAND, rowCount: use.length, fileNames: state.fileNames,
    onWeek: (w) => { state.week = w; showReport(); },
    onReset: () => { resetState(); showIntake(); },
    onAddFiles: (files) => loadFiles(files, { append: true }),
    onExcel: () => exportExcel(report, notes),
  };
  state.last = ctx;
  state.view = renderReport(app, ctx);
}

async function exportExcel(report = state.last.report, notes = state.last.notes) {
  await loadScript(`${VENDOR}sheetjs/xlsx.full.min.js`);
  const bytes = workbookBytes({ XLSX: window.XLSX, report, notes: notes.map((n) => n.text), title: `Reporte semanal · ${BRAND}` });
  download(`reporte-semanal-${dayToISO(report.week.start)}.xlsx`, bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  return bytes;
}

// hooks for the browser self-test
window.__app = { state, loadFile: (f) => loadFiles([f]), addFiles: (fs) => loadFiles(fs, { append: true }), exportExcel, buildBytes: async () => { await loadScript(`${VENDOR}sheetjs/xlsx.full.min.js`); const { report, notes } = state.last; return workbookBytes({ XLSX: window.XLSX, report, notes: notes.map((n) => n.text) }); } };

showIntake();
if (new URLSearchParams(location.search).has("sample")) loadSample();
// ?printmode applies the same chart-to-image swap the print button triggers, so `tools/print-pdf.mjs` can check the layout
if (new URLSearchParams(location.search).has("printmode")) setTimeout(enterPrintMode, 1800);
