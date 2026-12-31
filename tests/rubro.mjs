// Prueba el rubro del negocio: Comercio o Peluquería, elegido al registrarse y en Ajustes.
// Uso: node tests/rubro.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const shots = process.argv[2];
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json" };
const server = createServer(async (req, res) => {
  const p = join(root, decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  try { res.writeHead(200, { "content-type": types[extname(p)] || "application/octet-stream" }); res.end(await readFile(p)) }
  catch { res.writeHead(404); res.end() }
}).listen(0);
const base = `http://localhost:${server.address().port}/`;
const mock = (await readFile(join(root, "js/memoria.js"), "utf8")) + "\nwindow.__SB__ = crearMemoria();";

const fails = [];
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) fails.push(msg) };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = []; page.on("pageerror", e => errors.push(e.message));
await page.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());

await page.addInitScript(mock);

// 1. Llega desde la página de peluquerías: el alta ya viene en Peluquería
await page.goto(base + "?registro=peluqueria");
await page.fill("#aemail", "sofi@pelu.com"); await page.fill("#apass", "clave1234"); await page.click("#authBtn");
await page.waitForSelector("#screen-setup:not([hidden])");
check(await page.getAttribute('#srubro [data-r="peluqueria"]', "aria-checked") === "true", "desde la página de peluquerías, el alta viene en Peluquería");
check(await page.isHidden("#swholeRow"), "la peluquería no ve lo de vender por mayor");
await page.fill("#sname", "Peluquería Sofi"); await page.fill("#sshops input", "Centro"); await page.click("#screate");
await page.waitForSelector("#screen-app:not([hidden])");
await page.waitForSelector("#turnos:not([hidden])");
const tabs = () => page.$$eval("#tabs .tab:not([hidden])", l => l.map(t => t.textContent.trim()));
const t1 = await tabs();
check(t1[0] === "Turnos" && t1[1] === "Cobrar", "la peluquería arranca en Turnos, y Vender se llama Cobrar: " + t1.join(","));
await page.click("#cfg");
check(await page.inputValue("#crubro") === "peluqueria" && await page.isVisible("#turnosCfg") && await page.isHidden("#fiadoCfg"), "en Ajustes ve Turnos y no ve Fiado");
await page.waitForFunction(() => document.getElementById("planDetalle").textContent.includes("$"));
check((await page.textContent("#planDetalle")).includes("$60.000 el primer mes y después $80.000"), "la peluquería ve su precio: $60.000 el primer mes y después $80.000");

// 2. La pasa a Comercio
await page.selectOption("#crubro", "comercio");
await page.waitForSelector("#turnosCfg", { state: "hidden" });
check(await page.isVisible("#fiadoCfg"), "como comercio ve Fiado y no Turnos");
await page.click("#cfgBack");
const t2 = await tabs();
check(t2[0] === "Vender" && !t2.includes("Turnos"), "como comercio no tiene la pestaña Turnos: " + t2.join(","));

// 3. Un comercio nuevo, desde la página principal
const p2 = await browser.newPage({ viewport: { width: 390, height: 844 } });
p2.on("pageerror", e => errors.push(e.message));
await p2.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
await p2.addInitScript(mock);
await p2.addInitScript(() => localStorage.clear());
await p2.goto(base + "?registro");
await p2.fill("#aemail", "kiosco@x.com"); await p2.fill("#apass", "clave1234"); await p2.click("#authBtn");
await p2.waitForSelector("#screen-setup:not([hidden])");
check(await p2.getAttribute('#srubro [data-r="comercio"]', "aria-checked") === "true" && await p2.isVisible("#swholeRow"), "desde la página principal, el alta viene en Comercio");
await p2.fill("#sname", "Kiosco Sol"); await p2.fill("#sshops input", "Centro"); await p2.click("#screate");
await p2.waitForSelector("#venta:not([hidden])");
check(await p2.isHidden("#tabTurnos"), "el comercio no ve la pestaña Turnos");
await p2.click("#cfg");
await p2.waitForFunction(() => document.getElementById("planDetalle").textContent.includes("$"));
check(!(await p2.textContent("#planDetalle")).includes("80.000"), "el comercio sigue con su precio");

check(errors.length === 0, "sin errores en la página" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close(); server.close();
if (fails.length) { console.log(`\n${fails.length} fallaron`); process.exit(1) }
console.log("\nTodo bien");
