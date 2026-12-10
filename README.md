# weekly-report

A **sample** of what can be built for a business that assembles its weekly report by hand, shown with invented data. The user drops the sales export (Excel or CSV) and the
weekly management report appears: totals, change versus the previous week, daily shape, top products, branch
comparison and seller ranking. Everything runs in the browser; files are never uploaded.

Brand shown in the header: **Cuadra** (one constant in `app/main.js`).

## Run it

```bash
npm test                # 15 logic tests (Node's built-in runner)
npm run serve           # http://127.0.0.1:4180/index.html  (add ?sample to load the sample data)
npm run browser-test    # 10 real-browser checks (loads files, column matching, duplicates, Excel, privacy)
npm run shots           # screenshots into demo/screenshots/
node tools/print-pdf.mjs  # prints the report to PDF to check the print layout
```

The kit lives in `kit/` (a copy made by `node ../web-kit/tools/sync-kit.mjs .`; do not edit it here).
Browser tools launch the Windows Edge from WSL, see the [web-kit README](https://github.com/kevintheanalyst0/web-kit).

## How it works

| Piece | Where |
|---|---|
| Recognize the client's columns by name (Fecha, Total, Pedido, Sucursal, Vendedor, Producto, Categoría, Cantidad plus common aliases) | `src/columns.js` |
| Clean rows: parse Mexican dates and amounts, drop rows without date or total, find exact duplicate rows | `src/prepare.js` |
| The report: week selection (Monday to Sunday), KPIs with change, daily, products, branches, sellers | `src/report.js` |
| Excel download (one sheet per section) | `src/excel.js` |
| Screens: intake, column matching, report | `app/view.js`, `app/main.js` |
| Design system, file reading, charts | `kit/` (from [web-kit](https://github.com/kevintheanalyst0/web-kit)) |

Only `date` and `total` are required. Missing optional columns hide their sections instead of failing, and the app
says which columns it did not find. If the headers are not recognized, a column screen lets the user say which is
which. Several files can be added; a file with different columns is refused with a clear message. If the same file is
loaded twice, the app warns that totals would double and offers "Quitar repetidas".

Notes on behavior worth knowing:

- The default week is the most recent one with data. An incomplete latest week is labeled as such.
- A week with no previous week says "sin semana anterior" instead of inventing a comparison.
- Negative totals (returns) are included and flagged.
- Printing swaps charts for images right before the print dialog (`beforeprint`), because canvas charts printed blank
  otherwise. `?printmode` applies the same swap so `tools/print-pdf.mjs` can check the result.

## Sample data

`data/ventas-ejemplo.csv` (8,657 lines, one year of the fictional distributor) is generated from the single source
of sample data in [common](https://github.com/kevintheanalyst0/common) by `npm run make-sample`, as a realistic Spanish export with `dd/mm/yyyy` dates.

## Measured

- Report logic against an independent calculation straight from the CSV text: totals, orders, units, ticket, change.
- From file bytes to finished report with 8,657 lines: 131 to 187 ms (five runs, development machine).
- Browser checks run with a strict content security policy; deliberate attempts to send data to another site are
  blocked and the app makes no third-party requests.

## Scheduled delivery (designed, not built)

See `docs/LEVEL2.md`: the same weekly report delivered by email on a schedule.

## Limits

- Not tested on a real iPhone or with touch gestures.
- Up to roughly 300,000 lines in the browser; larger files are refused with a message.
- Compares calendar weeks (Monday to Sunday). Other period definitions (month to date, custom ranges) are not in v1.
