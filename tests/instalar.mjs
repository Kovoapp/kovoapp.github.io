// Prueba el botón "Instalar Kovo": instala con un toque donde el navegador lo permite y muestra los pasos en iPhone.
// Uso: node tests/instalar.mjs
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

// 1. Sin aviso del navegador (y sin ser Apple), no se ofrece
await page.goto(base);
check(await page.isHidden("#screen-auth [data-instalar]"), "si el navegador no deja instalar, no muestra el botón");
// El navegador avisa que se puede instalar
await page.evaluate(() => {
  const e = new Event("beforeinstallprompt"); window.__pidio = 0;
  e.prompt = () => { window.__pidio++ }; e.userChoice = Promise.resolve({ outcome: "accepted" });
  dispatchEvent(e);
});
check(await page.isVisible("#screen-auth [data-instalar]"), "cuando el navegador deja, aparece \"Instalar Kovo\" al entrar");
await page.click("#tabSignup");
await page.fill("#aemail", "inst@kovo.com"); await page.fill("#apass", "clave1234"); await page.click("#authBtn");
await page.waitForSelector("#screen-setup:not([hidden])");
await page.fill("#sname", "Kiosco Inst"); await page.fill("#sshops input", "Centro"); await page.click("#screate");
await page.waitForSelector("#screen-app:not([hidden])");
check(await page.isVisible(".inst-aviso"), "en la caja aparece el aviso para instalar");
await page.click(".inst-aviso .inst-si");
await page.waitForFunction(() => window.__pidio === 1);
check(true, "al tocar Instalar, el navegador abre su ventana de instalación");
await page.waitForSelector(".inst-aviso", { state: "hidden" });
check(true, "después de instalar, el aviso desaparece");

// 2. iPhone: muestra los pasos
const ip = await browser.newPage({ viewport: { width: 390, height: 844 }, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1" });
ip.on("pageerror", e => errors.push(e.message));
await ip.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
await ip.addInitScript(mock);
await ip.goto(base);
check(await ip.isVisible("#screen-auth [data-instalar]"), "en iPhone también aparece el botón");
await ip.click("#screen-auth [data-instalar]");
await ip.waitForSelector("#instOv");
check((await ip.textContent("#instOv")).includes("Agregar a inicio"), "en iPhone explica Compartir → Agregar a inicio");
await ip.click("#instOv .btn");
check(await ip.isHidden("#instOv"), "se cierra con Entendido");
// Desde la página, con ?instalar, los pasos se abren solos
await ip.goto(base + "?instalar");
await ip.waitForSelector("#instOv");
check(true, "desde el link de la página (?instalar) se abren los pasos");
await ip.click("#instOv .btn");
// "Ahora no" oculta el aviso de la caja, pero no el de Ajustes
await ip.click("#tabSignup");
await ip.fill("#aemail", "ip@kovo.com"); await ip.fill("#apass", "clave1234"); await ip.click("#authBtn");
await ip.waitForSelector("#screen-setup:not([hidden])");
await ip.fill("#sname", "Pelu Ip"); await ip.fill("#sshops input", "Centro"); await ip.click("#screate");
await ip.waitForSelector("#screen-app:not([hidden])");
await ip.click(".inst-aviso .inst-no");
check(await ip.isHidden(".inst-aviso"), "\"Ahora no\" saca el aviso de la caja");
await ip.click("#cfg");
check(await ip.isVisible("#cfgbox [data-instalar]"), "en Ajustes sigue estando Instalar Kovo");

check(errors.length === 0, "sin errores en la página" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close(); server.close();
if (fails.length) { console.log(`\n${fails.length} fallaron`); process.exit(1) }
console.log("\nTodo bien");
