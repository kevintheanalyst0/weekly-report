// Prints the report page to PDF with the browser (same path as "Imprimir / guardar PDF") to check the print layout.
import { spawn } from "node:child_process";
import { startServer } from "../kit/tools/serve.mjs";
import { browserPath, freshProfile, toWin } from "../kit/tools/browse.mjs";

const out = new URL("../demo/screenshots/reporte-impreso.pdf", import.meta.url).pathname;
const server = await startServer(4182);
await new Promise((resolve) => {
  const child = spawn(browserPath(), ["--headless=new", "--disable-gpu", "--no-first-run", `--user-data-dir=${freshProfile()}`, "--virtual-time-budget=9000", "--no-pdf-header-footer", `--print-to-pdf=${toWin(out)}`, "http://127.0.0.1:4182/index.html?sample&printmode"], { stdio: "ignore" });
  child.on("close", resolve);
});
server.close();
console.log("pdf:", out);
