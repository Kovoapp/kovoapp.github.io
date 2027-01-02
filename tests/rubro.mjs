// Prueba que Kovo es solo para barberías y peluquerías: todo negocio nuevo es peluquería; un comercio de antes sigue andando.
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

// 1. Un negocio nuevo, venga de donde venga, es peluquería
await page.goto(base + "?registro");
await page.fill("#aemail", "sofi@pelu.com"); await page.fill("#apass", "clave1234"); await page.click("#authBtn");
await page.waitForSelector("#screen-setup:not([hidden])");
check(await page.isHidden("#srubro") && await page.isHidden("#swholeRow"), "el alta ya no pregunta el tipo de negocio ni la venta por mayor");
await page.fill("#sname", "Peluquería Sofi"); await page.fill("#sshops input", "Centro"); await page.click("#screate");
await page.waitForSelector("#screen-app:not([hidden])");
await page.waitForSelector("#turnos:not([hidden])");
const tabs = p => p.$$eval("#tabs .tab:not([hidden])", l => l.map(t => t.textContent.trim()));
const t1 = await tabs(page);
check(t1[0] === "Turnos" && t1[1] === "Cobrar", "arranca en Turnos, y Vender se llama Cobrar: " + t1.join(","));
await page.click("#cfg");
check(await page.isHidden("#crubro") && await page.isVisible("#turnosCfg") && await page.isHidden("#fiadoCfg"), "en Ajustes ve Turnos, no ve Fiado ni la opción de pasarse a comercio");
await page.waitForFunction(() => document.getElementById("planDetalle").textContent.includes("$"));
check((await page.textContent("#planDetalle")).includes("$33.700 el primer mes y después $44.900"), "paga el precio de peluquería: $33.700 el primer mes y después $44.900");
// Los tres planes: arranca en Profesional y puede cambiar.
await page.waitForSelector("#planNiveles:not([hidden]) .nivel");
const nv = await page.$$eval("#planNiveles .nivel", l => l.map(x => x.textContent));
check(nv.length === 3 && nv[0].includes("Esencial") && nv[0].includes("$24.900 por mes") && nv[1].includes("Tu plan") && nv[2].includes("$79.900"), "muestra los tres planes con su precio, y Profesional marcado: " + nv.join(" | "));
await page.click('#planNiveles [data-nivel="esencial"]');
await page.waitForFunction(() => document.getElementById("planDetalle").textContent.includes("$24.900"));
check((await page.textContent("#planDetalle")).includes("$18.700 el primer mes y después $24.900") && (await page.textContent('#planNiveles .nivel.on')).includes("Esencial"), "al elegir Esencial, paga $18.700 el primer mes y después $24.900");

// 2. Un comercio que ya existía sigue igual, y puede pasarse a peluquería
const p2 = await browser.newPage({ viewport: { width: 390, height: 844 } });
p2.on("pageerror", e => errors.push(e.message));
await p2.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
await p2.addInitScript(mock);
await p2.addInitScript(() => { window.__RUBRO_PRUEBA__ = "comercio" });
await p2.goto(base + "?registro");
await p2.fill("#aemail", "kiosco@x.com"); await p2.fill("#apass", "clave1234"); await p2.click("#authBtn");
await p2.waitForSelector("#screen-setup:not([hidden])");
await p2.fill("#sname", "Kiosco Sol"); await p2.fill("#sshops input", "Centro"); await p2.click("#screate");
await p2.waitForSelector("#venta:not([hidden])");
check(await p2.isHidden("#tabTurnos") && (await tabs(p2))[0] === "Vender", "un comercio de antes sigue con Vender y sin Turnos");
await p2.click("#cfg");
check(await p2.isVisible("#crubro") && await p2.isVisible("#fiadoCfg"), "y en Ajustes puede pasarse a peluquería");
await p2.selectOption("#crubro", "peluqueria");
await p2.waitForSelector("#turnosCfg:not([hidden])");
check(await p2.isHidden("#crubro"), "una vez peluquería, ya no vuelve a comercio");

check(errors.length === 0, "sin errores en la página" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close(); server.close();
if (fails.length) { console.log(`\n${fails.length} fallaron`); process.exit(1) }
console.log("\nTodo bien");
