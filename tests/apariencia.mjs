// Prueba la apariencia propia: color, fondo y logo del negocio, en la caja y en la página de turnos.
// Uso: node tests/apariencia.mjs [carpeta-de-capturas]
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
// Igual que en GitHub Pages: la caja en /app/ y el sitio (con /turno/) en la raíz.
const server = createServer(async (req, res) => {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html");
  const p = u.startsWith("/app/") ? join(root, u.slice(5)) : u.startsWith("/icons/") ? join(root, u) : join(root, "sitio", u);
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
const snap = async (p, n) => { if (shots) await p.screenshot({ path: join(shots, n + ".png") }) };
const ac = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ac").trim());

await page.goto(base + "app/?registro=peluqueria");
await page.fill("#aemail", "sol@marca.com"); await page.fill("#apass", "clave1234"); await page.click("#authBtn");
await page.waitForSelector("#screen-setup:not([hidden])");
await page.fill("#sname", "Barbería Sol"); await page.fill("#sshops input", "Centro"); await page.click("#screate");
await page.waitForSelector("#screen-app:not([hidden])");
const ac0 = await ac();
await page.click("#cfg");
await page.waitForSelector("#marcaCard:not([hidden])");
check(await page.$$eval("#mColores .marca-c", l => l.length) >= 8, "ofrece colores para elegir");
await page.click('#mColores .marca-c[aria-label="Color #db2777"]');
check(await ac() !== ac0, "al tocar un color, la app cambia al toque");
await page.setInputFiles("#mLogo", join(root, "tests/logo-prueba.png"));
await page.waitForSelector("#mLogoPrev.con-logo img");
check(await page.isVisible("#mLogoQuitar"), "muestra el logo subido y deja quitarlo");
// Sin guardar, al salir vuelve la de antes
await page.click("#cfgBack");
check(await ac() === ac0 && await page.isHidden("#screen-app .top .logo.con-logo"), "si no guarda, al salir vuelve la apariencia de antes");
await page.click("#cfg");
await page.click('#mColores .marca-c[aria-label="Color #db2777"]');
await page.setInputFiles("#mLogo", join(root, "tests/logo-prueba.png"));
await page.waitForSelector("#mLogoPrev.con-logo img");
await page.selectOption("#mFondo", "claro");
await page.click("#mGuardar");
await page.waitForFunction(() => document.getElementById("mMsg").textContent.includes("guardada"));
const b = await page.evaluate(() => window.__SB__.__db.businesses[0]);
check(b.color === "#db2777" && b.fondo === "claro" && /^data:image\/(webp|png);base64,/.test(b.logo) && b.logo.length < 150000, "guarda color, fondo y el logo achicado");
await snap(page, "ajustes");
await page.click("#cfgBack");
check(await page.isVisible("#screen-app .top .logo.con-logo img"), "el logo aparece arriba en la caja");
check(await page.evaluate(() => document.documentElement.dataset.theme) === "light", "el fondo queda siempre claro");
await snap(page, "caja");
// Página de turnos online con la marca del negocio
// La función de la base (reservas_marca) se prueba en supabase/tests/apariencia_test.sql; acá, que la página la use.
const logo = b.logo;
const cli = await browser.newPage({ viewport: { width: 390, height: 844 } });
cli.on("pageerror", e => errors.push(e.message));
await cli.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
await cli.addInitScript(logo => {
  Object.defineProperty(window, "__SB__", { configurable: true, get() { return undefined }, set(v) {
    const rpc = v.rpc.bind(v);
    v.rpc = (n, a) => n === "reservas_marca" ? Promise.resolve({ data: { color: "#db2777", fondo: "auto", logo }, error: null }) : rpc(n, a);
    Object.defineProperty(window, "__SB__", { value: v, writable: true, configurable: true });
  } });
}, logo);
await cli.goto(base + "turno/?demo=peluqueria");
await cli.waitForSelector(".r-logo");
check(await cli.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--ac").trim()) !== ac0, "la página de turnos usa el color del negocio");
await snap(cli, "turnos");

check(errors.length === 0, "sin errores en la página" + (errors.length ? ": " + errors.join(" | ") : ""));
await browser.close(); server.close();
if (fails.length) { console.log(`\n${fails.length} fallaron`); process.exit(1) }
console.log("\nTodo bien");
