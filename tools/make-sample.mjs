// Builds data/ventas-ejemplo.csv: the fictional business' sales as a realistic Spanish export (one row per line),
// derived from the single source of sample data in ../common. Re-run only if that sample changes.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseBuffer, toRecords, toCsv, dayToISO, isoToDay } from "../kit/src/core/index.js";

const SRC = fileURLToPath(new URL("../../common/data/sample/", import.meta.url));
const OUT = fileURLToPath(new URL("../data/", import.meta.url));
const load = (f) => toRecords(parseBuffer(readFileSync(SRC + f), f).tables[0]);
const products = new Map(load("products.csv").map((p) => [p.product_id, p]));
const branches = new Map(load("branches.csv").map((b) => [b.branch_id, b]));
const people = new Map(load("salespeople.csv").map((s) => [s.salesperson_id, s]));

const ddmmyyyy = (iso) => { const d = dayToISO(isoToDay(iso)); return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`; };
const rows = load("sales.csv").map((s) => ({
  Fecha: ddmmyyyy(s.date), Pedido: s.order_id, Sucursal: branches.get(s.branch_id).branch_name,
  Vendedor: people.get(s.salesperson_id).salesperson_name, Producto: products.get(s.product_id).product_name,
  Categoría: products.get(s.product_id).category, Cantidad: Number(s.quantity), "Precio unitario": Number(s.unit_price),
  Descuento: Number(s.discount), Total: Number(s.total),
}));
const columns = Object.keys(rows[0]).map((k) => ({ key: k, label: k }));
mkdirSync(OUT, { recursive: true });
writeFileSync(OUT + "ventas-ejemplo.csv", toCsv(columns, rows));
console.log(`ventas-ejemplo.csv: ${rows.length} lines`);
