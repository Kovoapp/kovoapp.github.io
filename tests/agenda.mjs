// Prueba la agenda por profesional: columnas, semana, bloqueos, horario de cada uno, duración de los servicios y cobro rápido.
// Uso: node tests/demo.mjs [carpeta-de-capturas]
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
  let body; try { body = await readFile(p) } catch { res.writeHead(404); return res.end() }
  res.writeHead(200, { "content-type": types[extname(p)] || "application/octet-stream" }); res.end(body);
}).listen(0);
const base = `http://localhost:${server.address().port}/`;

const fails = [];
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) fails.push(msg) };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await ctx.newPage();
const errors = []; page.on("pageerror", e => errors.push(e.message));
await page.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
const snap = async n => { if (shots) await page.screenshot({ path: `${shots}/${n}.png` }) };

await page.goto(base + "app/?demo=peluqueria");
await page.waitForSelector("#screen-app:not([hidden])");
await page.waitForSelector("#tLista .turno");

// 1. Por profesional: una columna para Caro y otra para Nico
await page.click('#tModo .chip:text-is("Por profesional")');
await page.waitForSelector("#tGrid:not([hidden]) .g-t");
check(JSON.stringify(await page.$$eval("#tGrid .g-tit", l => l.map(e => e.textContent))) === '["Caro","Nico"]', "la agenda del día tiene una columna por profesional");
const enCol = async (i, txt) => page.$eval(`#tGrid .g-body .g-col:nth-of-type(${i + 2})`, (c, t) => c.textContent.includes(t), txt);
check(await enCol(0, "Sofía Pérez") && await enCol(1, "Juan Torres") && !(await enCol(0, "Juan Torres")), "cada turno está en la columna de quien lo atiende");
const alto = await page.$eval('#tGrid .g-t:has-text("Valentina López")', e => e.getBoundingClientRect().height);
const bajo = await page.$eval('#tGrid .g-t:has-text("Juan Torres")', e => e.getBoundingClientRect().height);
check(alto > bajo * 4, "el bloque de cada turno es tan alto como lo que dura");
await snap("agenda-columnas");
await page.click('#tGrid .g-t:has-text("Juan Torres")');
check(await page.isVisible("#tForm") && await page.inputValue("#tcli") === "Juan Torres", "tocar un turno lo abre para editarlo");
await page.click("#tCancelar");

// 2. Bloquear el horario del almuerzo de hoy, para todos
await page.click("#tBloq");
await page.click('#kMotivos .chip:text-is("Almuerzo")');
await page.fill("#kHora", "13:00"); await page.selectOption("#kDur", "60");
await page.click("#kOk");
await page.waitForFunction(() => document.querySelectorAll("#tGrid .g-t.bloq").length >= 2);
check(await page.$$eval("#tGrid .g-t.bloq", l => l.filter(e => e.textContent.includes("Almuerzo")).length) >= 2, "un bloqueo de todos aparece en la columna de cada profesional");
await page.click('#tModo .chip:text-is("Lista")');
check((await page.textContent("#tLista")).includes("🚫 Almuerzo"), "y en la lista, a su hora");
// Un turno nuevo a las 13:30 avisa que está bloqueado
await page.click("#tNuevo"); await page.fill("#thora", "13:30"); await page.fill("#tcli", "Colado");
await page.click('#tatChips .chip:text-is("Nico")');
await page.click("#tGuardar");
await page.waitForSelector(".ov");
check((await page.textContent(".ov")).includes("está bloqueado"), "anotar un turno en un horario bloqueado pide confirmación");
await page.click('.ov .chip:text-is("Cancelar")');
await page.click("#tCancelar");

// 3. La semana de un profesional
await page.click('#tBarb .chip:has-text("Nico")');
await page.click('#tModo .chip:text-is("Semana")');
await page.waitForSelector("#tGrid .g-tit");
const dias = await page.$$eval("#tGrid .g-tit", l => l.map(e => e.textContent));
check(dias.length >= 6 && dias.some(d => d.startsWith("Hoy")), "la semana muestra los días que se atiende, con hoy marcado");
check((await page.textContent("#tRes")).includes("Semana del") && (await page.textContent("#tRes")).includes("Nico"), "y dice de quién es la semana");
check(await page.$$eval("#tGrid .g-t:not(.bloq)", l => l.every(e => !e.textContent.includes("Sofía Pérez"))), "solo con los turnos de Nico");
await snap("agenda-semana");
await page.click('#tBarb .chip:has-text("Todos")');
await page.click('#tModo .chip:text-is("Lista")');

// 4. Horario de cada profesional y duración de cada servicio, en Ajustes
await page.click("#cfg");
await page.waitForSelector("#pelWrap:not([hidden])");
await page.click('#bLista .item:has-text("Nico") .chip:text-is("Horario")');
await page.waitForSelector("#bHorWrap:not([hidden])");
for (const d of ["Lun", "Mar", "Mié"]) await page.click(`#bHorDias .chip:text-is("${d}")`);
await page.fill("#bHorDesde", "12:00"); await page.fill("#bHorHasta", "20:00");
await page.click("#bHorOk");
await page.waitForFunction(() => document.getElementById("bLista").textContent.includes("12:00–20:00"));
const hn = await page.evaluate(() => window.__SB__.__db.barberos.find(b => b.nombre === "Nico").horario);
check(hn && JSON.stringify(hn.dias) === "[4,5,6]" && hn.desde === "12:00" && hn.hasta === "20:00", "se guarda el horario de Nico: jueves a sábado de 12 a 20");
check((await page.textContent("#bLista")).includes("Jue a Sáb 12:00–20:00"), "y se ve al lado de su nombre");
check(await page.isVisible("#sDurWrap"), "cada servicio tiene su duración");
await page.selectOption('#sDur select[aria-label="Duración de Barba"]', "20");
await page.waitForFunction(() => window.__SB__.__db.products.find(p => p.name === "Barba").minutos === 20);
check(true, "se guarda la duración de un servicio");
await page.click("#cfgBack");

// 5. Elegir servicios en un turno pone la duración sola
await page.click("#tabTurnos");
await page.click("#tNuevo");
await page.click('#tservChips .chip:text-is("Color")'); await page.click('#tservChips .chip:text-is("Barba")');
check(await page.inputValue("#tdur") === "140", "la duración del turno es la suma de los servicios (2 h + 20 min)");
await page.click("#tCancelar");

// 6. Cobro rápido para alguien que vino sin turno
await page.click("#tRapido");
check((await page.textContent("#tFormTit")).includes("Cobro rápido") && (await page.textContent("#tGuardar")) === "Cobrar", "el cobro rápido usa el mismo formulario, con Cobrar");
await page.click('#tservChips .chip:text-is("Corte de caballero")'); await page.click('#tatChips .chip:text-is("Nico")');
await page.click("#tGuardar");
await page.waitForSelector("#venta:not([hidden])");
check((await page.textContent("#tCobroTxt")).includes("Sin turno") && (await page.textContent("#cart")).includes("Corte de caballero"), "va a la caja con el servicio");
const r = await page.evaluate(() => window.__SB__.__db.turnos.find(t => t.cliente === "Sin turno"));
check(r && r.atiende === "Nico" && r.day === new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10), "queda anotado como turno de hoy de Nico, para sus estadísticas");
check((await page.textContent("#tPropTxt")) === "Propina para Nico", "al cobrar un turno se puede anotar la propina del profesional");
await page.fill("#tPropina", "2000");
await page.click("#enviar");
await page.waitForFunction(() => window.__SB__.__db.turnos.find(t => t.cliente === "Sin turno").estado === "atendido");
check(await page.evaluate(() => window.__SB__.__db.turnos.find(t => t.cliente === "Sin turno").propina === 2000), "al cobrar queda atendido, con su propina");

// 6b. Equipo: cuánto factura cada uno, comisión, propinas, pagos y estadísticas
await page.click("#tabTurnos");
await page.click('#tVista .chip:text-is("Equipo")');
await page.waitForSelector("#eqLista .eq-fila");
const eq = await page.textContent("#eqLista");
check(eq.includes("Caro") && eq.includes("Nico") && eq.includes("Comisión 45%") && /servicios? realizados?/.test(eq), "el rendimiento muestra a cada profesional con lo que facturó, sus servicios y su comisión");
check(await page.isVisible("#eqTotal") && (await page.textContent("#eqTotal")).includes("Facturación del equipo"), "y la facturación del equipo");
check(await page.$$eval("#eqKpis .eq-kpi", l => l.length) === 6 && (await page.textContent("#eqKpis")).includes("Ocupación de la agenda") && (await page.textContent("#eqKpis")).includes("Clientes que vuelven"), "tiene las estadísticas del mes");
check(await page.$$eval("#eqHoras .eq-barra", l => l.length) > 0 && await page.$$eval("#eqServ .eq-top", l => l.length) > 0, "los horarios con más turnos y lo que más deja cada servicio");
await page.click('#eqLista .eq-fila:has-text("Nico") .chip:has-text("Comisión")');
await page.fill(".ov input", "50"); await page.click('.ov .chip:text-is("Aceptar")');
await page.waitForFunction(() => window.__SB__.__db.barberos.find(b => b.nombre === "Nico").comision === 50);
check((await page.textContent("#eqLista")).includes("Comisión 50%"), "se cambia la comisión de un profesional");
await page.click('#eqLista .eq-fila:has-text("Caro") .chip:text-is("Anotar pago")');
await page.waitForSelector("#eqPagoCard:not([hidden])");
const debe = Number(await page.inputValue("#eqMonto"));
check(debe > 0 && (await page.textContent("#eqPagoTxt")).includes("se le debe"), "anotar un pago propone lo que se le debe");
await page.click("#eqPagoOk");
await page.waitForFunction(() => window.__SB__.__db.pagos_equipo.some(p => p.atiende === "Caro"));
await page.waitForFunction(() => document.querySelector('#eqLista .eq-fila') && [...document.querySelectorAll('#eqLista .eq-fila')].find(e => e.textContent.includes("Caro")).textContent.includes("a pagar $0"));
check(true, "después del pago, a Caro no se le debe nada");
await page.click("#eqPrev");
await page.waitForFunction(() => document.getElementById("eqMes").textContent !== "");
check(!(await page.textContent("#eqMes")).startsWith(new Date().toLocaleDateString("es-AR", { month: "long" }).replace(/^./, c => c.toUpperCase())), "se puede ver el mes anterior");
await snap("equipo");
await page.click('#tVista .chip:text-is("Agenda")');

// 7. El link de turnos: usa la duración de los servicios, los bloqueos y el horario de cada uno
const cli = await ctx.newPage(); cli.on("pageerror", e => errors.push(e.message));
await cli.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, r => r.abort());
await cli.addInitScript(() => {
  let sb; Object.defineProperty(window, "__SB__", { configurable: true, get: () => sb, set: v => {
    sb = v; const db = v.__db, b = db.businesses[0].id;
    db.bloqueos.length = 0; db.turnos.length = 0;
    db.businesses[0].reservas_horario = { dias: [1, 2, 3, 4, 5, 6, 7], desde: "09:00", hasta: "19:00", minutos: 30, lugares: 2 };
    db.bloqueos.push({ id: crypto.randomUUID(), business_id: b, shop_id: null, atiende: "", day: null, dias: [1, 2, 3, 4, 5, 6, 7], hora: "13:00", minutos: 60, motivo: "Almuerzo" });
    db.barberos.find(x => x.nombre === "Nico").horario = { dias: [1, 2, 3, 4, 5, 6, 7], desde: "15:00", hasta: "19:00" };
  } });
});
await cli.goto(base + "turno/?demo=peluqueria");
await cli.waitForSelector("#rForm:not([hidden])");
await cli.click("#rDias .chip >> nth=1"); await cli.waitForSelector("#rHoras .chip");
let horas = await cli.$$eval("#rHoras .chip", l => l.map(e => e.textContent));
check(!horas.includes("13:00") && !horas.includes("13:30") && horas.includes("12:30") && horas.includes("14:00"), "no ofrece el horario del almuerzo");
await cli.click('#rServ .chip:has-text("Color")');
horas = await cli.$$eval("#rHoras .chip", l => l.map(e => e.textContent));
check(!horas.includes("12:00") && horas.includes("11:00") && !horas.includes("18:00") && horas.includes("17:00"), "con un color de 2 horas, solo ofrece horarios donde entra entero");
check((await cli.textContent("#rServTot")).includes("dura 2 h"), "y dice cuánto dura");
await cli.click('#rBarb .chip:has-text("Nico")');
horas = await cli.$$eval("#rHoras .chip", l => l.map(e => e.textContent));
check(horas[0] === "15:00", "Nico solo desde las 15, que es cuando entra");

check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "sin scroll horizontal");
check(!errors.length, "sin errores en la consola " + errors.join(" | "));
await browser.close(); server.close();
if (fails.length) { console.error(fails.length + " prueba(s) fallaron"); process.exit(1) }
console.log("\nTodo bien");
