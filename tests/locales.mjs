// Prueba peluquerías con más de un local, la lista de espera desde el link y los cortes rescatados.
// Uso: node tests/reservas.mjs [carpeta-de-capturas]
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
const errors = [];
const nueva = async () => { const p = await browser.newPage({ viewport: { width: 390, height: 844 } }); p.on("pageerror", e => errors.push(e.message)); await p.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort()); return p };
// Captura lo que abre window.open (WhatsApp) en vez de abrir otra pestaña.
const abre = p => p.evaluate(() => { window.__abierto = []; window.open = u => { window.__abierto.push(u) } });
const abierto = p => p.evaluate(() => (window.__abierto || []).map(decodeURIComponent));

const page = await nueva();
await page.addInitScript(mock);
await page.addInitScript(() => { window.__RUBRO_PRUEBA__ = "comercio" }); // negocio de comercio de antes
await page.goto(base + "app/");
await page.click("#tabSignup");
await page.fill("#aemail", "fede@dos.com"); await page.fill("#apass", "clave1234"); await page.click("#authBtn");
await page.waitForSelector("#screen-setup:not([hidden])");
await page.fill("#sname", "Barbería Dos"); await page.fill("#sshops input >> nth=0", "Centro");
await page.click("#saddShop"); await page.fill("#sshops input >> nth=1", "Norte");
await page.click("#screate");
await page.waitForSelector("#screen-app:not([hidden])");
await page.click("#cfg");
await page.selectOption("#crubro", "peluqueria");
await page.waitForSelector("#pelWrap:not([hidden])");
check(await page.isVisible("#bLocal"), "con dos locales, al cargar un barbero se elige el local");
const ids = await page.evaluate(() => Object.fromEntries(window.__SB__.__db.shops.map(s => [s.name, s.id])));
await page.fill("#bNom", "Juan"); await page.selectOption("#bLocal", ids.Centro); await page.click("#bAdd");
await page.waitForFunction(() => document.getElementById("bLista").textContent.includes("Juan"));
await page.fill("#bNom", "Pedro"); await page.selectOption("#bLocal", ids.Norte); await page.click("#bAdd");
await page.waitForFunction(() => document.getElementById("bLista").textContent.includes("Pedro"));
check((await page.textContent("#bLista")).includes("Centro") && (await page.textContent("#bLista")).includes("Norte"), "cada barbero muestra su local");
await page.check("#rOn"); await page.click("#rGuardar");
await page.waitForSelector("#rLink:not([hidden])");
await page.click("#cfgBack");

// Turno en Norte: solo ofrece a Pedro
await page.click("#tabTurnos");
check(await page.isVisible("#tLoc") && (await page.$$eval("#tLoc .chip", l => l.map(b => b.textContent))).join(",") === "Todos los locales,Centro,Norte", "la agenda filtra por local");
await page.click("#tNuevo");
check(await page.isVisible("#tLocWrap"), "el turno pide el local");
await page.click('#tLocChips .chip:text-is("Norte")');
check((await page.$$eval("#tatChips .chip", l => l.map(b => b.textContent))).join(",") === "Sin asignar,Pedro", "en Norte solo aparece Pedro");
await page.fill("#thora", "10:00"); await page.fill("#tcli", "Ana"); await page.fill("#tprecio", "8000"); await page.click('#tatChips .chip:text-is("Pedro")'); await page.click("#tGuardar");
await page.waitForFunction(() => document.querySelectorAll("#tLista .turno").length === 1);
check(await page.evaluate(id => window.__SB__.__db.turnos[0].shop_id === id, ids.Norte), "el turno queda en Norte");
await page.click('#tLoc .chip:has-text("Centro")');
check((await page.textContent("#tLista")).includes("no tiene turnos") || (await page.textContent("#tLista")).includes("No hay turnos"), "en Centro no aparece");
await page.click('#tLoc .chip:has-text("Norte")');
await page.click('#tLista .turno .chip:text-is("Cobrar")');
await page.waitForSelector("#venta:not([hidden])");
check((await page.textContent("#locales .chip.on")) === "Norte", "al cobrarlo, la caja pasa al local del turno");
await page.click("#tCobroNo");

// Lista de espera y corte rescatado
await page.click("#tabTurnos");
await page.fill("#eCli", "Dani"); await page.fill("#eTel", "3329 333333"); await page.click("#eAdd");
await page.waitForFunction(() => document.getElementById("eLista").textContent.includes("Dani"));
check(await page.isHidden("#eRescate"), "sin rescates, no muestra nada");
await page.click('#eLista .chip:text-is("Darle el turno")');
await page.fill("#thora", "11:00"); await page.fill("#tprecio", "9000"); await page.click("#tGuardar");
await page.waitForFunction(() => document.querySelectorAll("#tLista .turno").length === 2);
await page.waitForSelector("#eRescate:not([hidden])");
check((await page.textContent("#eRescate")).includes("Este mes rescataste 1 corte con la lista de espera ($9.000)"), "le muestra al dueño cuántos cortes rescató con la lista de espera");
check((await page.textContent('#tLista .turno:has-text("Dani")')).includes("Rescatado"), "y el turno dice Rescatado");

// El link: elegir local, barberos de ese local, y anotarse en espera aunque haya horarios
const cli = await nueva();
await cli.goto(base + "turno/?demo=peluqueria");
await cli.waitForSelector("#rHoras .chip, #rHoras .mu:not(:empty)");
await cli.click("#rDias .chip >> nth=1"); await cli.waitForSelector("#rHoras .chip");
check(await cli.isHidden("#rLocCard"), "con un solo local no pregunta el local");
check(await cli.isVisible("#rEspera") && (await cli.textContent("#rEsperaTxt")).includes("Ninguno de estos horarios"), "aunque haya horarios, el cliente se puede anotar en la lista de espera");
await cli.fill("#rCli", "Sofi"); await cli.fill("#rTel", "3329 666666"); await cli.click("#rEsperaBtn");
await cli.waitForFunction(() => document.getElementById("rEsperaTxt").textContent.includes("quedaste en la lista"));
check(true, "y queda anotado");
// Demo con dos locales: Caro atiende en Centro y Nico en Norte
const dos = await nueva();
await dos.addInitScript(() => {
  let sb; Object.defineProperty(window, "__SB__", { configurable: true, get: () => sb, set: v => {
    sb = v; const db = v.__db, b = db.businesses[0].id, centro = db.shops[0].id, norte = crypto.randomUUID();
    db.shops.push({ id: norte, business_id: b, name: "Norte", kind: "retail", position: 2, active: true });
    db.barberos.forEach(x => { x.shop_id = x.nombre === "Nico" ? norte : centro });
    window.__norte = norte;
  } });
});
await dos.goto(base + "turno/?demo=peluqueria");
await dos.waitForSelector("#rForm:not([hidden])");
check(await dos.isVisible("#rLocCard") && (await dos.$$eval("#rLoc .chip", l => l.map(b => b.textContent))).join(",") === "Local,Norte", "con dos locales, el cliente elige a qué local va");
check((await dos.textContent("#rLocTit")).startsWith("2."), "es el segundo paso, después del servicio");
await dos.click('#rLoc .chip:text-is("Norte")');
check((await dos.$$eval("#rBarb .chip", l => l.map(b => b.textContent))).join(",") === "Cualquierael primero libre,Nico", "en Norte solo ve a Nico");
await dos.click("#rDias .chip >> nth=1"); await dos.waitForSelector("#rHoras .chip");
await dos.click('#rServ .chip:has-text("Barba")'); await dos.click("#rHoras .chip >> nth=0");
await dos.fill("#rCli", "Leo"); await dos.fill("#rTel", "3329 777777"); await dos.click("#rOk");
await dos.waitForSelector("#rListo:not([hidden])");
const t = await dos.evaluate(() => window.__SB__.__db.turnos.find(x => x.cliente === "Leo"));
check(t && t.shop_id === await dos.evaluate(() => window.__norte) && t.atiende === "Nico", "el turno queda en Norte, con Nico");

check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "sin scroll horizontal");
check(!errors.length, "sin errores en la consola " + errors.join(" | "));
await browser.close(); server.close();
if (fails.length) { console.error(fails.length + " prueba(s) fallaron"); process.exit(1) }
console.log("\nTodo bien");
