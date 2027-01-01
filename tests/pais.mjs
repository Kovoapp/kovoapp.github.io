// Prueba el país del negocio: se elige en Ajustes y cambia el código de WhatsApp y la moneda.
// Uso: node tests/pais.mjs [carpeta-de-capturas]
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
await page.addInitScript(() => { window.__RUBRO_PRUEBA__ = "comercio" }); // negocio de comercio de antes
const waDe = (tel) => page.evaluate(tel => {
  // Usa el mismo botón de la agenda: crea el link para un turno con ese teléfono.
  let u = null; const o = window.open; window.open = x => { u = x };
  const b = [...document.querySelectorAll("#tLista .turno")].find(t => t.textContent.includes(tel.nombre)).querySelector(".t-a .chip:nth-child(2)");
  b.click(); window.open = o; return u;
}, tel);
const nuevoTurno = async (hora, cli, tel) => {
  await page.click("#tNuevo"); await page.fill("#thora", hora); await page.fill("#tcli", cli); await page.fill("#ttel", tel); await page.click("#tGuardar");
  await page.waitForFunction(c => document.getElementById("tLista").textContent.includes(c), cli);
};
const guardarPais = async p => {
  await page.click("#cfg"); await page.selectOption("#cpais", p); await page.click("#cbizSave");
  await page.waitForFunction(p => window.__SB__ && document.getElementById("cpais").value === p, p);
  await page.waitForTimeout(300); await page.click("#cfgBack");
};

await page.goto(base);
await page.click("#tabSignup");
await page.fill("#aemail", "flor@montevideo.com"); await page.fill("#apass", "clave1234"); await page.click("#authBtn");
await page.waitForSelector("#screen-setup:not([hidden])");
await page.fill("#sname", "Pelu Flor"); await page.fill("#sshops input", "Pocitos"); await page.click("#screate");
await page.waitForSelector("#screen-app:not([hidden])");
await page.click("#cfg");
check(await page.inputValue("#cpais") === "AR", "un negocio nuevo (celular con hora de Argentina) queda en Argentina");
await page.selectOption("#crubro", "peluqueria");
await page.fill("#pn", "Corte"); await page.fill("#pp", "600"); await page.click("#padd");
await page.waitForFunction(() => document.getElementById("pm2").textContent.includes("agregado"));
await page.click("#cfgBack");

await guardarPais("UY");
await page.click("#cfg");
check(await page.inputValue("#cpais") === "UY", "se guarda Uruguay y queda elegido en Ajustes");
await page.waitForFunction(() => document.getElementById("planDetalle").textContent.includes("$U"));
check((await page.textContent("#planDetalle")).includes("$U 3.000 el primer mes y después $U 4.000") && (await page.textContent("#planBtn")) === "Suscribirme con Mercado Pago", "una peluquería en Uruguay paga $U 3.000 el primer mes y después $U 4.000, con Mercado Pago");
check((await page.textContent("#planOferta")).replace(/\s+/g, " ").trim() === "$U 4.000 $U 3.000 25% menos el primer mes" && await page.isVisible("#planOferta s"), "muestra el precio normal tachado, el del primer mes y el 25%");
await page.click("#cfgBack");
await page.fill("#busq", "Corte"); await page.click("#res .chip");
check((await page.textContent("#cart")).includes("$600"), "en Uruguay los precios siguen con $");
await page.click("#tabTurnos");
await page.click("#tNuevo");
check((await page.getAttribute("#ttel", "placeholder")) === "Ej: 099 123 456", "en Uruguay el ejemplo de teléfono es uruguayo");
await page.click("#tCancelar");
await nuevoTurno("10:00", "Ana", "099 123 456");
let wa = await waDe({ nombre: "Ana" });
check(wa && wa.startsWith("https://wa.me/59899123456?"), "en Uruguay, un celular 099 123 456 va a WhatsApp como +598 99 123 456");
await nuevoTurno("11:00", "Lu", "+54 9 3329 412345");
wa = await waDe({ nombre: "Lu" });
check(wa && wa.startsWith("https://wa.me/5493329412345?"), "un número escrito con + y su código se respeta");

await guardarPais("ES");
await page.click("#tabTurnos");
await nuevoTurno("12:00", "Marta", "612 345 678");
wa = await waDe({ nombre: "Marta" });
check(wa && wa.startsWith("https://wa.me/34612345678?"), "en España, un móvil 612 345 678 va como +34");
await page.click('.tab[data-t="venta"]');
await page.fill("#busq", "Corte"); await page.click("#res .chip");
await page.waitForFunction(() => document.getElementById("cart").textContent.includes("€"));
check((await page.textContent("#cart")).includes("600 €"), "en España los precios salen en euros");

// En España, "Mi plan" muestra el precio en euros y se paga con Paddle
await page.click("#cfg");
await page.waitForFunction(() => document.getElementById("planDetalle").textContent.includes("€"));
check((await page.textContent("#planDetalle")).includes("100 € el primer mes y después 125 €") && (await page.textContent("#planBtn")) === "Suscribirme con Paddle", "una peluquería en España paga 100 € el primer mes y después 125 €, con Paddle");
check((await page.textContent("#planOferta")).includes("20% menos"), "en España el descuento es del 20%");
await page.click("#cfgBack");
await guardarPais("AR");
await page.click("#tabTurnos");
wa = await waDe({ nombre: "Ana" });
check(wa && wa.startsWith("https://wa.me/54999123456?"), "de vuelta en Argentina, usa 549 como siempre");

// Alguien que se registra con el celular en hora de Montevideo arranca en Uruguay
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Montevideo" });
const p2 = await ctx.newPage(); p2.on("pageerror", e => errors.push(e.message));
await p2.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
await p2.addInitScript(mock);
await p2.addInitScript(() => { window.__RUBRO_PRUEBA__ = "comercio" }); // negocio de comercio de antes
await p2.goto(base); await p2.click("#tabSignup");
await p2.fill("#aemail", "kiosco@mvd.com"); await p2.fill("#apass", "clave1234"); await p2.click("#authBtn");
await p2.waitForSelector("#screen-setup:not([hidden])");
await p2.fill("#sname", "Kiosco Mvd"); await p2.fill("#sshops input", "Centro"); await p2.click("#screate");
await p2.waitForSelector("#screen-app:not([hidden])");
await p2.click("#cfg");
check(await p2.inputValue("#cpais") === "UY", "con el celular en hora de Uruguay, el negocio nuevo queda en Uruguay");
check(errors.length === 0, "sin errores en la página" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close(); server.close();
if (fails.length) { console.log(`\n${fails.length} fallaron`); process.exit(1) }
console.log("\nTodo bien");
