// Optional Excel download of the report (one sheet per section). `XLSX` is the vendored SheetJS object.
import { dayToISO } from "../kit/src/core/index.js";
import { describeChange } from "./report.js";

const pct = (c) => (c && c.pct !== null ? Math.round(c.pct * 10000) / 10000 : null);

export function workbookBytes({ XLSX, report, notes = [], title = "Reporte semanal" }) {
  const wb = XLSX.utils.book_new();
  const add = (name, aoa, widths) => {
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = widths.map((w) => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, name.slice(0, 31));
  };

  const k = report.kpis;
  const kpiRows = [["Indicador", "Esta semana", "Semana anterior", "Cambio", "Cambio %"]];
  const addK = (label, v) => { if (v) kpiRows.push([label, v.cur, v.prev, v.change.abs, pct(v.change)]); };
  addK("Ventas", k.sales); addK("Pedidos", k.orders); addK("Ticket promedio", k.ticket); addK("Unidades", k.units);
  add("Resumen", [[title], [`Semana: ${report.week.label}${report.week.partial ? " (semana incompleta)" : ""}`], [], ...kpiRows], [22, 16, 18, 14, 12]);

  add("Por día", [["Día", "Fecha", "Esta semana", "Semana anterior"], ...report.daily.map((d) => [d.label, dayToISO(d.day), d.cur, d.prev])], [10, 12, 16, 18]);
  if (report.sections.products) add("Productos", [["Producto", "Ventas", "Semana anterior", "Cambio %", "Unidades"], ...report.products.map((p) => [p.name, p.sales, p.prev, pct(p.change), p.units])], [34, 14, 18, 12, 12]);
  if (report.sections.branches) add("Sucursales", [["Sucursal", "Ventas", "Semana anterior", "Cambio %", "Participación"], ...report.branches.map((b) => [b.name, b.sales, b.prev, pct(b.change), b.share === null ? null : Math.round(b.share * 10000) / 10000])], [24, 14, 18, 12, 14]);
  if (report.sections.sellers) add("Vendedores", [["Vendedor", "Ventas", "Semana anterior", "Cambio %", "Participación"], ...report.sellers.map((s) => [s.name, s.sales, s.prev, pct(s.change), s.share === null ? null : Math.round(s.share * 10000) / 10000])], [30, 14, 18, 12, 14]);
  if (notes.length) add("Avisos", [["Avisos sobre los datos"], ...notes.map((n) => [n])], [100]);
  return new Uint8Array(XLSX.write(wb, { type: "array", bookType: "xlsx" }));
}

export { describeChange };
