// Which columns the report understands, and how to recognize them in a client's export.
import { matchColumns } from "../kit/src/core/index.js";

export const FIELDS = [
  { key: "date", label: "Fecha", required: true, aliases: ["fecha de venta", "fecha factura", "fecha de factura", "dia", "date", "fecha documento", "fecha emision"] },
  { key: "total", label: "Total", required: true, aliases: ["importe", "importe total", "venta", "ventas", "monto", "total venta", "total de venta", "subtotal con iva", "amount", "importe neto"] },
  { key: "order", label: "Pedido", aliases: ["folio", "ticket", "orden", "no pedido", "numero de pedido", "factura", "documento", "order", "order id", "order_id", "nota"] },
  { key: "branch", label: "Sucursal", aliases: ["tienda", "sede", "plaza", "almacen", "branch", "branch_name", "punto de venta"] },
  { key: "seller", label: "Vendedor", aliases: ["agente", "ejecutivo", "asesor", "salesperson", "salesperson_name", "vendedora", "responsable"] },
  { key: "product", label: "Producto", aliases: ["articulo", "descripcion", "item", "concepto", "product", "product_name", "nombre del producto"] },
  { key: "category", label: "Categoría", aliases: ["categoria", "linea", "familia", "departamento", "category", "grupo"] },
  { key: "quantity", label: "Cantidad", aliases: ["unidades", "piezas", "qty", "quantity", "cant"] },
];

/** Match headers to fields. Returns {mapping: {key: header}, missingRequired: [labels], missingOptional: [labels]}. */
export function autoMap(headers) {
  const { mapping } = matchColumns(headers, FIELDS);
  const missing = (required) => FIELDS.filter((f) => !!f.required === required && !mapping[f.key]).map((f) => f.label);
  return { mapping, missingRequired: missing(true), missingOptional: missing(false) };
}

/** True when the mapping has every required field and no header is used twice. */
export function mappingIsValid(mapping) {
  const used = Object.values(mapping).filter(Boolean);
  return FIELDS.filter((f) => f.required).every((f) => mapping[f.key]) && new Set(used).size === used.length;
}
