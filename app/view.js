// Screens for the report. Built from the kit's components; the numbers come from ../src.
import { h, clear, Button, Card, Banner, Dropzone, createChart, PALETTE } from "../kit/src/ui/index.js";
import { fmt as coreFmt } from "../kit/src/core/index.js";
import { describeChange } from "../src/index.js";

const money = (v) => coreFmt.money(v);

function deltaLine(change) {
  const arrow = change && change.dir === "up" ? "▲ " : change && change.dir === "down" ? "▼ " : "";
  const cls = change && change.dir ? change.dir : "";
  return h("div", { class: `rp-delta ${cls}` }, `${arrow}${describeChange(change)}`);
}

function kpiTile(label, kpi, format, hintPrefix) {
  return h("section", { class: "kit-card kit-kpi span-3" },
    h("div", { class: "kit-kpi-label" }, label),
    h("div", { class: `kit-kpi-value${label === "Ventas" && kpi && kpi.change && kpi.change.dir ? ` tone-${kpi.change.dir === "up" ? "good" : "bad"}` : ""}` }, kpi ? format(kpi.cur) : "—"),
    kpi ? deltaLine(kpi.change) : null,
    kpi && kpi.prev !== null ? h("div", { class: "kit-kpi-hint" }, `${hintPrefix}: ${format(kpi.prev)}`) : null);
}

function dailyChart(host, report) {
  const echarts = window.echarts;
  const chart = echarts.init(host, null, { renderer: "canvas" });
  const hasPrev = report.prevWeek.hasData;
  chart.setOption({
    animationDuration: 260,
    textStyle: { fontFamily: '"Hanken Grotesk", -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", system-ui, sans-serif' },
    grid: { left: 8, right: 12, top: hasPrev ? 34 : 18, bottom: 6, containLabel: true },
    legend: hasPrev ? { top: 0, right: 0, icon: "roundRect", itemWidth: 10, itemHeight: 10, textStyle: { color: "#4d5772", fontSize: 12 }, data: ["Esta semana", "Semana anterior"] } : undefined,
    tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(27,34,54,0.92)", borderColor: "rgba(27,34,54,0.92)", padding: [9, 13], extraCssText: "border-radius:12px;box-shadow:0 12px 32px rgba(10,16,28,.28);", textStyle: { color: "#ffffff", fontSize: 13 }, axisPointer: { type: "shadow", shadowStyle: { color: "rgba(20,30,50,0.045)" } }, valueFormatter: (v) => (v === null || v === undefined ? "—" : money(v)) },
    xAxis: { type: "category", data: report.daily.map((d) => d.label), axisTick: { show: false }, axisLine: { lineStyle: { color: "rgba(58,74,128,0.22)" } }, axisLabel: { color: "#4d5772", fontSize: 12 } },
    yAxis: { type: "value", axisLabel: { color: "#7b86a3", fontSize: 11, formatter: (v) => coreFmt.moneyCompact(v) }, splitLine: { lineStyle: { color: "rgba(58,74,128,0.14)", type: "dashed" } } },
    series: [
      ...(hasPrev ? [{ name: "Semana anterior", type: "bar", data: report.daily.map((d) => d.prev), itemStyle: { color: "#c9d0e6", borderRadius: [8, 8, 3, 3] }, barMaxWidth: 22 }] : []),
      { name: "Esta semana", type: "bar", data: report.daily.map((d) => (d.hasData ? { value: d.cur, itemStyle: { color: !hasPrev || d.prev === null || d.prev === undefined ? "#4a5ba6" : d.cur >= d.prev ? "#1f9d6a" : "#d4443a", borderRadius: [8, 8, 3, 3] } } : null)), itemStyle: { color: "#4a5ba6", borderRadius: [8, 8, 3, 3] }, barMaxWidth: 22 },
    ],
  });
  const ro = new ResizeObserver(() => chart.resize());
  ro.observe(host);
  return { dispose() { ro.disconnect(); chart.dispose(); }, resize: () => chart.resize() };
}

function barCard(title, items, className) {
  const host = h("div", { class: "kit-chart" });
  const card = Card({ title, className, children: [host] });
  const chart = createChart(host, {});
  chart.setData({
    kind: "hbar", labels: items.map((i) => i.name), raw: items.map((i) => i.name), values: items.map((i) => i.sales),
    selected: new Set(), formatFn: money, formatName: "money",
  });
  return { card, chart };
}

function productsCard(report) {
  const rows = report.products.map((p, i) => h("tr", {},
    h("td", { class: "rank" }, String(i + 1)), h("td", { class: "name", title: p.name }, p.name),
    h("td", { class: "num" }, money(p.sales)),
    h("td", { class: "num" }, h("span", { class: `rp-delta ${p.change.dir || ""}`, style: "margin:0" }, `${p.change.dir === "up" ? "▲ " : p.change.dir === "down" ? "▼ " : ""}${describeChange(p.change)}`)),
    report.sections.units ? h("td", { class: "num" }, coreFmt.int(p.units)) : null));
  return Card({ title: "Productos más vendidos", className: "span-7", children: [h("div", { class: "rp-scroll" }, h("table", { class: "rp-table" },
    h("thead", {}, h("tr", {}, h("th", {}, "#"), h("th", {}, "Producto"), h("th", { class: "num" }, "Ventas"), h("th", { class: "num" }, "vs. semana anterior"), report.sections.units ? h("th", { class: "num" }, "Unidades") : null)),
    h("tbody", {}, rows)))] });
}

/** Charts are canvases; swap them for images right before printing so they always print. */
export function enterPrintMode() {
  if (document.body.classList.contains("rp-printing")) return;
  for (const host of document.querySelectorAll(".kit-chart")) {
    const chart = window.echarts.getInstanceByDom(host);
    if (!chart) continue;
    const img = h("img", { class: "rp-print-img", alt: "", src: chart.getDataURL({ type: "png", pixelRatio: 2, backgroundColor: "#ffffff" }) });
    host.after(img);
  }
  document.body.classList.add("rp-printing");
}

export function exitPrintMode() {
  document.body.classList.remove("rp-printing");
  document.querySelectorAll(".rp-print-img").forEach((i) => i.remove());
}

/** Header + report screen. `ctx` carries callbacks and data from main.js. */
export function renderReport(root, ctx) {
  const { report, weeks, notes, brand } = ctx;
  clear(root);
  const disposers = [];

  const weekSelect = h("select", { class: "rp-select", "aria-label": "Elegir semana", onchange: (e) => ctx.onWeek(Number(e.target.value)) },
    weeks.map((w) => h("option", { value: String(w.start), selected: w.start === report.week.start }, `Semana del ${w.label}`)));
  const addInput = h("input", { type: "file", multiple: true, accept: ".xlsx,.xls,.csv,.txt", class: "kit-sr", "aria-label": "Agregar archivos", onchange: (e) => { ctx.onAddFiles([...e.target.files]); e.target.value = ""; } });

  const header = h("header", { class: "kit-header" }, h("div", { class: "kit-header-inner" },
    h("span", { class: "kit-brand" }, brand), h("span", { class: "kit-title" }, "Reporte semanal"), h("span", { class: "kit-spacer" }),
    Button({ label: "Cambiar archivo", small: true, kind: "kit-hide-mobile", onClick: ctx.onReset })));

  const top = h("div", { class: "rp-top" },
    h("h1", {}, report.week.label), report.week.partial ? h("span", { class: "rp-badge" }, `Semana incompleta (${report.week.daysWithData} de 7 días)`) : null, weekSelect,
    h("div", { class: "rp-actions" },
      Button({ label: "Agregar archivos", small: true, onClick: () => addInput.click() }),
      Button({ label: "Descargar Excel", small: true, onClick: ctx.onExcel }),
      Button({ label: "Imprimir / guardar PDF", small: true, kind: "primary", onClick: () => window.print() })));

  const notesBox = h("div", { class: "rp-notes" }, notes.map((n) => h("div", { class: `kit-banner ${n.kind}` }, h("span", {}, n.text), n.action ? Button({ label: n.action.label, small: true, onClick: n.action.run }) : null)));

  const k = report.kpis;
  const kpis = [kpiTile("Ventas", k.sales, money, "Semana anterior"), k.orders ? kpiTile("Pedidos", k.orders, coreFmt.int, "Semana anterior") : null,
    k.ticket ? kpiTile("Ticket promedio", k.ticket, money, "Semana anterior") : null, k.units ? kpiTile("Unidades", k.units, coreFmt.int, "Semana anterior") : null].filter(Boolean);

  const dailyHost = h("div", { class: "kit-chart" });
  const grid = h("div", { class: "kit-grid" }, ...kpis,
    Card({ title: "Ventas por día", sub: report.prevWeek.hasData ? "contra la semana anterior" : "", className: report.sections.branches ? "span-8" : "span-12", children: [dailyHost] }));

  if (report.sections.branches) { const b = barCard("Por sucursal", report.branches, "span-4"); grid.append(b.card); disposers.push(b.chart); }
  if (report.sections.products) grid.append(productsCard(report));
  if (report.sections.sellers) { const s = barCard("Por vendedor", report.sellers, report.sections.products ? "span-5" : "span-12"); grid.append(s.card); disposers.push(s.chart); }
  // widths: the grid supports 3/4/6/8/12 in the kit; 5 and 7 are report-local
  const foot = h("div", { class: "rp-foot" }, `${coreFmt.int(ctx.rowCount)} líneas leídas de ${ctx.fileNames.join(", ")}. Los archivos se procesan en tu navegador y no se suben a ningún servidor.`);

  root.append(header, h("main", { class: "kit-main" }, top, notesBox, grid, foot, addInput));
  disposers.push(dailyChart(dailyHost, report));
  window.addEventListener("beforeprint", enterPrintMode);
  window.addEventListener("afterprint", exitPrintMode);
  return { dispose() { window.removeEventListener("beforeprint", enterPrintMode); window.removeEventListener("afterprint", exitPrintMode); exitPrintMode(); disposers.forEach((d) => d.dispose && d.dispose()); } };
}

export function renderIntake(root, { brand, message, onFile, onSample }) {
  clear(root);
  root.append(
    h("header", { class: "kit-header" }, h("div", { class: "kit-header-inner" }, h("span", { class: "kit-brand" }, brand), h("span", { class: "kit-title" }, "Reporte semanal"))),
    h("main", { class: "kit-main rp-narrow" },
      h("div", { class: "rp-hero" }, h("h1", {}, "Tu reporte de la semana, sin armarlo a mano"), h("p", {}, "Suelta el archivo de ventas y obtén el resumen, la comparación con la semana anterior y los rankings en segundos.")),
      message ? Banner({ kind: message.kind, text: message.text }) : null,
      Dropzone({ title: "Arrastra tu archivo de ventas", hint: "Excel (.xlsx) o CSV, con una fila por venta", onFile, onSample })));
}

export function renderMapping(root, { brand, headers, mapping, fields, previewRows, onConfirm, onCancel, message }) {
  clear(root);
  const selects = new Map();
  const confirm = Button({ label: "Continuar", kind: "primary", onClick: () => onConfirm(Object.fromEntries([...selects].map(([k, el]) => [k, el.value || null]).filter(([, v]) => v))) });
  const validate = () => {
    const used = [...selects.values()].map((el) => el.value).filter(Boolean);
    const okRequired = fields.filter((f) => f.required).every((f) => selects.get(f.key).value);
    const unique = new Set(used).size === used.length;
    confirm.disabled = !(okRequired && unique);
    hint.textContent = !okRequired ? "Elige al menos la columna de fecha y la de total." : !unique ? "Cada columna solo puede usarse una vez." : "";
  };
  const hint = h("p", { class: "kit-hint", role: "status" });
  const rows = fields.map((f) => {
    const select = h("select", { class: "rp-select", id: `map-${f.key}`, onchange: validate },
      h("option", { value: "" }, f.required ? "— elige una columna —" : "— no tengo esta columna —"),
      headers.map((hd) => h("option", { value: hd, selected: mapping[f.key] === hd }, hd)));
    selects.set(f.key, select);
    return h("div", { class: "rp-map-row" }, h("label", { for: `map-${f.key}` }, f.label, f.required ? h("span", { class: "req" }, "*") : null), select);
  });
  const preview = h("div", { class: "rp-preview kit-card" }, h("div", { class: "kit-card-title", style: "margin-bottom:8px" }, "Así se ve tu archivo"),
    h("div", { class: "rp-scroll" }, h("table", { class: "rp-table" }, h("thead", {}, h("tr", {}, headers.map((x) => h("th", {}, x)))), h("tbody", {}, previewRows.map((r) => h("tr", {}, r.map((v) => h("td", {}, v === null || v === undefined ? "" : String(v)))))))));
  root.append(
    h("header", { class: "kit-header" }, h("div", { class: "kit-header-inner" }, h("span", { class: "kit-brand" }, brand), h("span", { class: "kit-title" }, "Reporte semanal"))),
    h("main", { class: "kit-main rp-narrow" },
      h("div", { class: "rp-hero" }, h("h1", {}, "Revisemos tus columnas"), h("p", {}, "No reconocimos todas las columnas por su nombre. Dinos cuál es cuál; solo la fecha y el total son indispensables.")),
      message ? Banner({ kind: message.kind, text: message.text }) : null,
      h("div", { class: "rp-map" }, rows), hint,
      h("div", { style: "display:flex;gap:10px;flex-wrap:wrap" }, confirm, Button({ label: "Elegir otro archivo", onClick: onCancel })), preview));
  validate();
}
