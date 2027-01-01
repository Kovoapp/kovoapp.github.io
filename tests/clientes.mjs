// Prueba suscripciones de clientes, sorteos y la tienda online de la peluquería.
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
// Captura lo que abre window.open (WhatsApp) en vez de abrir otra pestaña.

// 1. Ajustes: un plan y la tienda
const page = await nueva();
await page.addInitScript(mock);
await page.addInitScript(() => { window.__RUBRO_PRUEBA__ = "comercio" }); // negocio de comercio de antes
await page.goto(base + "app/");
await page.click("#tabSignup");
await page.fill("#aemail", "fede@club.com"); await page.fill("#apass", "clave1234"); await page.click("#authBtn");
await page.waitForSelector("#screen-setup:not([hidden])");
await page.fill("#sname", "Club Barber"); await page.fill("#sshops input", "Centro"); await page.click("#screate");
await page.waitForSelector("#screen-app:not([hidden])");
await page.click("#cfg");
await page.fill("#pn", "Remera negra"); await page.fill("#pp", "15000"); await page.fill("#ps", "3"); await page.click("#padd");
await page.waitForFunction(() => document.getElementById("pm2").textContent.includes("agregado"));
await page.fill("#pn", "Perfume"); await page.fill("#pp", "40000"); await page.fill("#ps", "0"); await page.click("#padd");
await page.waitForFunction(() => window.__SB__.__db.products.length === 2);
await page.selectOption("#crubro", "peluqueria");
await page.waitForSelector("#plWrap:not([hidden])");
await page.click("#plAdd");
check((await page.textContent("#plMsg")).includes("nombre"), "un plan necesita nombre");
await page.fill("#plNom", "Mensual 2 cortes"); await page.fill("#plPrecio", "20000"); await page.fill("#plDias", "30"); await page.fill("#plCortes", "2"); await page.click("#plAdd");
await page.waitForFunction(() => document.getElementById("plLista").textContent.includes("Mensual 2 cortes"));
check((await page.textContent("#plLista")).includes("$20.000 · 30 días · 2 cortes"), "el plan muestra precio, días y cortes");
await page.check("#tiOn"); await page.click("#tiGuardar");
check((await page.textContent("#tiMsg")).includes("WhatsApp"), "la tienda pide el WhatsApp de los pedidos");
await page.fill("#tiWa", "3329 999999"); await page.click("#tiGuardar");
check((await page.textContent("#tiMsg")).includes("al menos un producto"), "y al menos un producto");
await page.check('#tiProds input >> nth=0'); await page.check('#tiProds input >> nth=1'); await page.click("#tiGuardar");
await page.waitForSelector("#tiLink:not([hidden])");
const b = await page.evaluate(() => window.__SB__.__db.businesses[0]);
check(b.tienda && b.tienda_whatsapp === "3329 999999" && b.reservas_slug === "club-barber", "guarda la tienda y arma el link con el nombre del negocio");
check((await page.textContent("#tiUrl")).endsWith("/tienda/?n=club-barber"), "muestra el link de la tienda");
await page.click("#cfgBack");

// 2. Vender una suscripción y cobrarla
await page.click("#tabTurnos");
await page.click('#tVista .chip:text-is("Suscripciones")');
await page.waitForSelector("#vSusc:not([hidden])");
check((await page.textContent("#sLista")).includes("Todavía no hay"), "arranca sin suscripciones");
await page.click("#sNueva");
await page.fill("#scli", "Ana"); await page.fill("#stel", "3329 222222");
check((await page.textContent("#sResumen")).includes("Mensual 2 cortes: $20.000") && (await page.textContent("#sResumen")).includes("2 cortes"), "resume el plan elegido");
await page.click("#sGuardar");
await page.waitForSelector("#venta:not([hidden])");
check((await page.textContent("#tCobroTxt")).includes("Cobrando la suscripción de Ana") && await page.inputValue("#monto") === "20000", "lleva el precio de la suscripción a la caja");
await page.click("#enviar");
await page.waitForFunction(() => document.getElementById("msg").textContent.includes("Venta anotada"));
const s = await page.evaluate(() => window.__SB__.__db.suscripciones[0]);
check(s && s.sale_id && s.cortes === 2 && s.precio === 20000 && s.cliente === "Ana", "la suscripción queda cobrada");

// 3. En la agenda, Ana usa su plan
await page.click("#tabTurnos"); await page.click('#tVista .chip:text-is("Agenda")');
await page.click("#tNuevo"); await page.fill("#thora", "10:00"); await page.fill("#tcli", "Ana"); await page.fill("#ttel", "3329 222222"); await page.click("#tGuardar");
await page.waitForSelector('#tLista .turno .chip:text-is("Usar plan")');
check((await page.textContent("#tLista .turno")).includes("Plan: quedan 2 cortes"), "el turno de Ana muestra cuánto le queda del plan");
await page.click('#tLista .turno .chip:text-is("Usar plan")');
await page.waitForFunction(() => document.getElementById("tLista").textContent.includes("Con su plan"));
check(await page.evaluate(() => window.__SB__.__db.turnos[0].estado === "atendido" && !!window.__SB__.__db.turnos[0].suscripcion_id), "usar el plan deja el turno atendido y cuenta un corte");
await page.click('#tVista .chip:text-is("Suscripciones")');
check((await page.textContent("#sLista")).includes("Le queda 1 corte"), "la lista dice cuánto le queda a cada cliente");
await page.click('#tVista .chip:text-is("Agenda")');
await page.click("#tNuevo"); await page.fill("#thora", "11:00"); await page.fill("#tcli", "Ana"); await page.fill("#ttel", "3329 222222"); await page.click("#tGuardar");
await page.waitForSelector('#tLista .turno:has-text("11:00") .chip:text-is("Usar plan")');
await page.click('#tLista .turno:has-text("11:00") .chip:text-is("Usar plan")');
await page.waitForFunction(() => document.querySelectorAll("#tLista .turno .t-a").length === 0);
await page.click("#tNuevo"); await page.fill("#thora", "12:00"); await page.fill("#tcli", "Ana"); await page.fill("#ttel", "3329 222222"); await page.click("#tGuardar");
await page.waitForSelector('#tLista .turno:has-text("12:00") .chip:text-is("Cobrar")');
check(!(await page.textContent('#tLista .turno:has-text("12:00")')).includes("Usar plan"), "sin cortes, ya no ofrece usar el plan");
await page.click('#tVista .chip:text-is("Suscripciones")');
await page.waitForFunction(() => document.getElementById("sLista").textContent.includes("Vencida"));
await abre(page);
check(await page.isHidden('#sLista .chip:text-is("WhatsApp")'), "la lista es compacta: los botones se ven al tocar al cliente");
await page.click('#sLista .s-fila:has-text("Ana")');
await page.click('#sLista .chip:text-is("WhatsApp")');
let wa = await abierto(page);
check(wa[0] && wa[0].startsWith("https://wa.me/5493329222222") && wa[0].includes("¿Lo renovamos?"), "con el plan terminado, el WhatsApp le ofrece renovar");
await page.click('#sLista .chip:text-is("Renovar")');
check(await page.inputValue("#scli") === "Ana" && await page.isVisible("#sForm"), "Renovar arma la suscripción nueva con sus datos");
await page.click("#sCancelar");

// Con cientos de suscriptos: filtros, buscador y de a 30
await page.evaluate(() => { const db = window.__SB__.__db, b = db.businesses[0].id, p = db.planes[0], h = new Date(), iso = d => d.toISOString().slice(0, 10);
  const hasta = new Date(h); hasta.setDate(h.getDate() + 20); const pronto = new Date(h); pronto.setDate(h.getDate() + 2);
  for (let i = 1; i <= 250; i++) db.suscripciones.push({ id: crypto.randomUUID(), business_id: b, plan_id: p.id, plan_nombre: p.nombre, cliente: "Cliente " + i, telefono: "3329 5" + String(i).padStart(5, "0"), desde: iso(h), hasta: iso(i % 10 ? hasta : pronto), cortes: null, precio: 20000, sale_id: crypto.randomUUID(), created_at: h.toISOString() });
});
await page.click('#tVista .chip:text-is("Agenda")'); await page.click('#tVista .chip:text-is("Suscripciones")');
await page.waitForFunction(() => document.querySelectorAll("#sLista .susc").length > 0 && document.getElementById("sFiltros").textContent.includes("Por vencer (25)"));
check(await page.$$eval("#sLista .susc", l => l.length) === 25, "arranca mostrando solo las que están por vencer");
check((await page.textContent("#sFiltros")).includes("Activas (250)") && (await page.textContent("#sFiltros")).includes("Vencidas (1)"), "los filtros dicen cuántas hay de cada una");
await page.click('#sFiltros .chip:has-text("Activas")');
check(await page.$$eval("#sLista .susc", l => l.length) === 30 && (await page.textContent("#sMas")).includes("quedan 220"), "de a 30, con Ver más");
await page.click("#sMas");
check(await page.$$eval("#sLista .susc", l => l.length) === 60, "Ver más muestra 30 más");
await page.fill("#sBusca", "cliente 137");
check(await page.$$eval("#sLista .susc", l => l.length) === 1 && (await page.textContent("#sLista")).includes("Cliente 137"), "el buscador encuentra al suscripto por nombre");
await page.fill("#sBusca", "500042");
check((await page.textContent("#sLista")).includes("Cliente 42"), "y por teléfono");
await page.fill("#sBusca", "");

// 4. Sorteo
await page.click('#tVista .chip:text-is("Sorteos")');
await page.fill("#soTit", "Sorteo de verano"); await page.fill("#soPremio", "Un perfume"); await page.click("#soAdd");
await page.waitForSelector('#soLista .chip:text-is("Sumar clientes del mes")');
await page.click('#soLista .chip:text-is("Sumar clientes del mes")');
await page.waitForFunction(() => document.getElementById("soLista").textContent.includes("1 participante"));
check((await page.textContent("#soLista")).includes("Ana"), "suma a los clientes que vinieron en el mes, sin repetir");
await page.fill('#soLista input[aria-label="Nombre del participante"]', "Beto"); await page.fill('#soLista input[aria-label="WhatsApp del participante"]', "3329 333333");
await page.click('#soLista .chip:text-is("+ Anotar")');
await page.waitForSelector('#soLista .chip:text-is("Sortear")');
await page.click('#soLista .chip:text-is("Sortear")'); await page.click('.ov .chip:text-is("Aceptar")');
await page.waitForFunction(() => document.getElementById("soLista").textContent.includes("🏆 Ganó"));
const g = await page.evaluate(() => window.__SB__.__db.sorteos[0].ganador);
check(["Ana", "Beto"].includes(g), "sortea un ganador entre los participantes");
await page.click('.ov .chip:text-is("Aceptar")');

// 5. La tienda online
const demo = await nueva();
await demo.goto(base + "tienda/?demo=peluqueria");
await demo.waitForSelector("#tProds .ti-item");
const nombres = await demo.$$eval("#tProds .ti-item b", l => l.map(x => x.textContent));
check(nombres.includes("Remera negra con logo") && !nombres.includes("Corte de dama"), "la tienda muestra solo los productos elegidos");
check(await demo.isDisabled("#tPedir"), "sin productos no se puede pedir");
for (let i = 0; i < 3; i++) await demo.click('.ti-item:has-text("Perfume") .chip.on');
check((await demo.textContent('.ti-item:has-text("Perfume") .ti-q span')) === "3" && await demo.isDisabled('.ti-item:has-text("Perfume") .chip.on'), "no deja pedir más de lo que hay en stock");
await demo.click('.ti-item:has-text("Remera") .chip.on');
check((await demo.textContent("#tTot")).includes("$213.000"), "suma el total");
await demo.click("#tPedir");
check((await demo.textContent("#tMsg")).includes("nombre"), "pide el nombre");
await demo.fill("#tCli", "Lean"); await demo.fill("#tNota", "Talle L"); await demo.click("#tPedir");
const pedido = decodeURIComponent(await demo.evaluate(() => window.__pedido));
check(pedido.startsWith("https://wa.me/5493329400000?text=") && pedido.includes("3 × Perfume importado 100 ml") && pedido.includes("Total: $213.000") && pedido.includes("Lean") && pedido.includes("Talle L"), "arma el pedido por WhatsApp para el negocio");
if (shots) await demo.screenshot({ path: `${shots}/tienda.png`, fullPage: true });

check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "sin scroll horizontal en la app");
check(!(await demo.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "ni en la tienda");
check(!errors.length, "sin errores en la consola " + errors.join(" | "));
await browser.close(); server.close();
if (fails.length) { console.error(fails.length + " prueba(s) fallaron"); process.exit(1) }
console.log("\nTodo bien");
