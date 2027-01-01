// Prueba lo de peluquería: barberos, servicios típicos, clientes fieles, turnos que se repiten, lista de espera y avisos por WhatsApp.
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

// 1. Ajustes: barberos, servicios y clientes fieles
const page = await nueva();
await page.addInitScript(mock);
await page.addInitScript(() => { window.__RUBRO_PRUEBA__ = "comercio" }); // negocio de comercio de antes
await page.goto(base + "app/");
await page.click("#tabSignup");
await page.fill("#aemail", "fede@barberia.com"); await page.fill("#apass", "clave1234"); await page.click("#authBtn");
await page.waitForSelector("#screen-setup:not([hidden])");
await page.fill("#sname", "Barbería Sur"); await page.fill("#sshops input", "Centro"); await page.click("#screate");
await page.waitForSelector("#screen-app:not([hidden])");
await page.click("#cfg");
check(await page.isHidden("#pelWrap"), "en un comercio no aparecen los barberos");
await page.selectOption("#crubro", "peluqueria");
await page.waitForSelector("#pelWrap:not([hidden])");
check((await page.getAttribute("#pn", "placeholder")) === "Ej: Cera para peinar" && (await page.getAttribute("#nNueva", "placeholder")) === "Ej: pedir shampoo", "en peluquería, los ejemplos son de peluquería");
await page.click("#bAdd");
check((await page.textContent("#bMsg")).includes("nombre"), "sin nombre no agrega barbero");
await page.fill("#bNom", "Juan"); await page.fill("#bTel", "3329 111111"); await page.click("#bAdd");
await page.waitForFunction(() => document.getElementById("bLista").textContent.includes("Juan"));
await page.fill("#bNom", "Pedro"); await page.click("#bAdd");
await page.waitForFunction(() => document.getElementById("bLista").textContent.includes("Pedro"));
await page.fill("#bNom", "juan"); await page.click("#bAdd");
check((await page.textContent("#bMsg")).includes("Ya hay alguien"), "no repite un barbero");
check((await page.textContent("#bLista")).includes("WhatsApp 3329 111111") && (await page.textContent("#bLista")).includes("Sin WhatsApp"), "la lista muestra a cada barbero con su WhatsApp");
const tip = await page.$$eval("#sTip .s-row span", l => l.map(x => x.textContent));
check(["Corte de pelo", "Barba", "Tintura", "Cejas", "Platinado"].every(n => tip.includes(n)), "ofrece los servicios típicos de barbería");
await page.click("#sTipAdd");
check((await page.textContent("#sTipMsg")).includes("precio"), "sin precio no carga servicios");
await page.fill('#sTip input[data-nombre="Corte de pelo"]', "8000"); await page.fill('#sTip input[data-nombre="Barba"]', "5000");
await page.click("#sTipAdd");
await page.waitForFunction(() => !document.querySelector('#sTip input[data-nombre="Barba"]'));
const prods = await page.evaluate(() => window.__SB__.__db.products.map(p => p.name + ":" + p.price + ":" + p.unit + ":" + p.stock));
check(prods.includes("Corte de pelo:8000:u:null") && prods.includes("Barba:5000:u:null") && prods.length === 2, "carga solo los que tienen precio, como servicios sin stock");
await page.fill("#sOtroNom", "Diseño de barba"); await page.click("#sTipAdd");
check((await page.textContent("#sTipMsg")).includes("precio de Diseño de barba"), "un servicio propio pide su precio");
await page.fill("#sOtroNom", "barba"); await page.fill("#sOtroPre", "4000"); await page.click("#sTipAdd");
check((await page.textContent("#sTipMsg")).includes("Ya tenés"), "no repite uno que ya está");
await page.fill("#sOtroNom", "Diseño de barba"); await page.fill("#sOtroPre", "6500"); await page.click("#sTipAdd");
await page.waitForFunction(() => window.__SB__.__db.products.some(p => p.name === "Diseño de barba"));
check(await page.evaluate(() => window.__SB__.__db.products.some(p => p.name === "Diseño de barba" && p.price === 6500 && p.unit === "u" && p.stock === null)) && await page.inputValue("#sOtroNom") === "", "carga el servicio propio con su precio");
await page.check("#fOn"); await page.fill("#fVis", "3"); await page.fill("#fPremio", "Corte gratis"); await page.click("#fGuardar");
await page.waitForFunction(() => document.getElementById("fMsg").textContent.includes("Guardado"));
check(JSON.stringify(await page.evaluate(() => window.__SB__.__db.businesses[0].fidelidad)) === JSON.stringify({ visitas: 3, premio: "Corte gratis" }), "guarda cada cuántas visitas y el regalo");
check(await page.isHidden("#rLug") && await page.isVisible("#rLugNota"), "con barberos, 'Turnos a la vez' lo deciden los barberos");
if (shots) await (await page.$("#turnosCfg")).screenshot({ path: `${shots}/pelu-ajustes.png` });
await page.click("#cfgBack");

// Dos visitas viejas de Caro (para la fidelización, más abajo)
await page.evaluate(() => { const db = window.__SB__.__db; const b = db.businesses[0].id; ["2026-01-05", "2026-02-02"].forEach(d => db.turnos.push({ id: crypto.randomUUID(), business_id: b, day: d.replace("2026", "2020"), hora: "10:00", minutos: 30, cliente: "Caro", telefono: "3329 444444", servicio: "", precio: null, atiende: "", nota: "", estado: "atendido", sale_id: crypto.randomUUID(), origen: "local" })); db.turnos.push({ id: crypto.randomUUID(), business_id: b, day: "2020-03-02", hora: "10:00", minutos: 30, cliente: "Caro", telefono: "3329 444444", servicio: "", precio: null, atiende: "", nota: "", estado: "atendido", sale_id: null, origen: "local" }) });
// 2. Agenda: elegir barbero, comentario, repetir y avisarle al barbero
await page.click("#tabTurnos");
await page.click("#tNuevo");
check(await page.isVisible("#tatChips") && await page.isHidden("#tatiende"), "con barberos, se elige con botones");
check((await page.$$eval("#tatChips .chip", l => l.map(b => b.textContent))).join(",") === "Sin asignar,Juan,Pedro", "Sin asignar, Juan y Pedro");
await abre(page);
await page.fill("#thora", "10:00"); await page.fill("#tcli", "Ana"); await page.fill("#ttel", "3329 222222");
check((await page.$$eval("#tservChips .chip", l => l.map(b => b.textContent))).join(",") === "Barba,Corte de pelo,Diseño de barba", "los servicios aparecen como botones");
await page.click('#tservChips .chip:text-is("Corte de pelo")'); await page.click('#tservChips .chip:text-is("Barba")');
check(await page.inputValue("#tserv") === "Corte de pelo + Barba" && await page.inputValue("#tprecio") === "13000" && (await page.textContent("#tservTot")).includes("2 servicios · total $13.000"), "se eligen varios servicios y suma el total");
await page.click('#tatChips .chip:text-is("Juan")');
await page.fill("#tnota", "Platinado");
await page.selectOption("#trep", "3");
check(await page.isVisible("#tveces"), "al repetir, pregunta cuántas veces");
await page.selectOption("#tveces", "4");
await page.click("#tGuardar");
await page.waitForSelector(".ov");
check((await page.textContent(".ov")).includes("avisás a Juan"), "ofrece avisarle a Juan por WhatsApp");
await page.click('.ov .chip:text-is("Aceptar")');
let wa = await abierto(page);
check(wa[0] && wa[0].startsWith("https://wa.me/5493329111111?text=") && wa[0].includes("Ana") && wa[0].includes("10:00") && wa[0].includes("Platinado"), "el aviso a Juan lleva cliente, hora y comentario");
const serie = await page.evaluate(() => window.__SB__.__db.turnos.filter(t => t.cliente === "Ana").map(t => t.day + "|" + t.serie + "|" + t.atiende));
const dias = serie.map(x => x.split("|")[0]).sort();
const dif = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);
check(serie.length === 4 && new Set(serie.map(x => x.split("|")[1])).size === 1 && serie[0].split("|")[1] !== "null" && dif(dias[0], dias[1]) === 21 && dif(dias[0], dias[3]) === 63, "anota 4 turnos cada 3 semanas, de la misma serie");
await page.waitForFunction(() => document.querySelectorAll("#tLista .turno").length === 1);
let t = await page.textContent("#tLista .turno");
check(t.includes("Se repite") && t.includes("con Juan") && t.includes("Platinado") && t.includes("Corte de pelo + Barba") && t.includes("$13.000"), "en la agenda dice que se repite, con quién, los servicios y el comentario");

// Recordatorio: pide confirmar, queda marcado y se anota que confirmó
await abre(page);
await page.click('#tLista .turno .chip:text-is("Recordar")');
wa = await abierto(page);
check(wa[0] && wa[0].startsWith("https://wa.me/5493329222222") && wa[0].includes("confirmás"), "el recordatorio pide que confirme");
await page.waitForSelector('#tLista .turno .chip:text-is("Confirmó")');
check((await page.textContent("#tLista .turno")).includes("Recordado"), "queda marcado como recordado");
await page.click('#tLista .turno .chip:text-is("Confirmó")');
await page.waitForFunction(() => document.getElementById("tLista").textContent.includes("✓ Confirmó"));
check(await page.evaluate(() => window.__SB__.__db.turnos.filter(t => t.avisado && t.confirmado).length === 1), "se guarda que confirmó");

// Otro turno con Pedro y el filtro por barbero
await page.click("#tNuevo");
await page.fill("#thora", "11:00"); await page.fill("#tcli", "Beto"); await page.click('#tatChips .chip:text-is("Pedro")'); await page.click("#tGuardar");
await page.waitForFunction(() => document.querySelectorAll("#tLista .turno").length === 2);
check(await page.isHidden(".ov"), "a Pedro (sin WhatsApp) no ofrece avisarle");
await page.click('#tBarb .chip:has-text("Pedro")');
check((await page.$$eval("#tLista .turno", l => l.length)) === 1 && (await page.textContent("#tLista")).includes("Beto"), "el filtro muestra la agenda de cada barbero");
await page.click('#tBarb .chip:has-text("Todos")');

// Lista de espera: anotar, se libera un lugar, avisar y darle el turno
check(await page.isVisible("#eCard"), "abajo está la lista de espera");
await page.fill("#eCli", "Dani"); await page.fill("#eTel", "3329 333333"); await page.click("#eAdd");
await page.waitForFunction(() => document.getElementById("eLista").textContent.includes("Dani"));
await page.click('#tLista .turno:has-text("Beto") .chip:text-is("No vino")');
await page.waitForSelector("#eLibre:not([hidden])");
check((await page.textContent("#eLibre")).includes("11:00") && (await page.textContent("#eLibre")).includes("Pedro"), "cuando alguien no viene, avisa que se liberó el lugar");
await abre(page);
await page.click('#eLista .chip:text-is("Avisar por WhatsApp")');
wa = await abierto(page);
check(wa[0] && wa[0].startsWith("https://wa.me/5493329333333") && wa[0].includes("a las 11:00"), "el aviso a la lista de espera dice el horario libre");
await page.click('#eLista .chip:text-is("Darle el turno")');
check(await page.inputValue("#tcli") === "Dani" && await page.inputValue("#thora") === "11:00", "Darle el turno arma el turno con sus datos y el horario libre");
await page.click("#tGuardar");
await page.waitForFunction(() => document.querySelectorAll("#tLista .turno").length === 3);
check(await page.evaluate(() => window.__SB__.__db.espera.length === 0), "y lo saca de la lista de espera");

// Borrar un turno que se repite: ofrece borrar los que siguen
await page.click('#tLista .turno:has-text("Ana") .t-x .x >> nth=1');
await page.click('.ov .chip:text-is("Aceptar")');
await page.waitForFunction(() => document.querySelector(".ov") && document.querySelector(".ov").textContent.includes("se repite"));
await page.click('.ov .chip:text-is("Aceptar")');
await page.waitForFunction(() => !document.getElementById("tLista").textContent.includes("Ana"));
check(await page.evaluate(() => !window.__SB__.__db.turnos.some(t => t.cliente === "Ana")), "borra también los próximos de la serie");

// 3. Clientes fieles: la tercera visita trae el regalo
await page.click("#tNuevo"); await page.fill("#thora", "15:00"); await page.fill("#tcli", "Carolina"); await page.fill("#ttel", "+54 9 3329 444444"); await page.click("#tGuardar");
await page.waitForFunction(() => document.getElementById("tLista").textContent.includes("Carolina"));
await page.waitForFunction(() => document.getElementById("tLista").textContent.includes("🎁"));
check((await page.textContent('#tLista .turno:has-text("Carolina")')).includes("🎁 Al cobrar, visita 3: Corte gratis"), "reconoce al cliente por su WhatsApp, cuenta solo los turnos cobrados y avisa que le toca el regalo");
check((await page.textContent("#tRegalo")).includes("Hoy le toca corte gratis a Carolina (15:00)"), "arriba de la agenda recuerda a quién le toca el corte gratis hoy");
await abre(page);
await page.click('#tLista .turno:has-text("Carolina") .chip:text-is("Recordar")');
check((await abierto(page))[0].includes("te toca corte gratis"), "el recordatorio por WhatsApp le avisa que le toca el corte gratis");
await page.click('#tLista .turno:has-text("Carolina") .chip:text-is("Cobrar")');
check((await page.textContent("#tCobroTxt")).includes("Le toca: Corte gratis"), "al cobrar, recuerda el regalo");
await page.click("#tCobroNo");
// Antes del regalo, muestra visitas cobradas y reservas
await page.click("#tabTurnos"); await page.click("#tNuevo"); await page.fill("#thora", "16:00"); await page.fill("#tcli", "Mati"); await page.fill("#ttel", "3329 777777"); await page.click("#tGuardar");
await page.waitForFunction(() => document.getElementById("tLista").textContent.includes("Mati"));
await page.click("#tNuevo"); await page.fill("#thora", "17:00"); await page.fill("#tcli", "Mati"); await page.fill("#ttel", "3329 777777"); await page.click("#tGuardar");
await page.waitForFunction(() => document.getElementById("tLista").textContent.includes("0 visitas · 2 reservas"));
check(true, "cada turno reservado se cuenta como reserva, y no como visita hasta cobrarlo");
await page.click('#tLista .turno:has-text("16:00") .chip:text-is("Cobrar")');
await page.waitForSelector("#venta:not([hidden])"); await page.fill("#monto", "8000"); await page.click("#enviar");
await page.waitForFunction(() => document.getElementById("msg").textContent.includes("Venta anotada"));
await page.click("#tabTurnos");
await page.waitForFunction(() => document.getElementById("tLista").textContent.includes("1 visita · 2 reservas"));
check((await page.textContent('#tLista .turno:has-text("16:00")')).includes("Visita 1"), "al cobrarlo, cuenta como visita");
if (shots) { await page.click("#tabTurnos"); await page.screenshot({ path: `${shots}/pelu-agenda.png`, fullPage: true }) }

// 4. El cliente elige barbero, deja un comentario y, si el día está lleno, se anota en espera
const cli = await nueva();
await cli.goto(base + "turno/?demo=peluqueria");
await cli.waitForSelector("#rHoras .chip, #rHoras .mu");
check((await cli.$$eval("#rBarb .chip", l => l.map(b => b.textContent))).join(",") === "Cualquierael primero libre,Caro,Nico", "el link deja elegir barbero o cualquiera");
const dia = await cli.evaluate(() => { const db = window.__SB__.__db, b = db.businesses[0].id, d = new Date(); d.setDate(d.getDate() + 1); while (d.getDay() === 0) d.setDate(d.getDate() + 1); const s = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); db.turnos = db.turnos.filter(x => x.day !== s); db.turnos.push({ id: crypto.randomUUID(), business_id: b, day: s, hora: "10:00", minutos: 30, cliente: "Ocupa", atiende: "Caro", estado: "pendiente" }); return s });
await cli.click("#rDias .chip >> nth=1");
await cli.waitForFunction(() => document.querySelectorAll("#rDias .chip")[1].classList.contains("on") && document.querySelector("#rHoras .chip"));
check((await cli.$$eval("#rHoras .chip", l => l.map(b => b.textContent))).includes("10:00"), "con Cualquiera, a las 10 hay lugar (Nico está libre)");
await cli.click('#rBarb .chip:text-is("Caro")');
check(!(await cli.$$eval("#rHoras .chip", l => l.map(b => b.textContent))).includes("10:00"), "con Caro, las 10 no se ofrecen");
await cli.click('#rBarb .chip:text-is("Nico")');
check(await cli.isVisible("#rServAyuda"), "el link avisa que se puede elegir más de un servicio");
await cli.click('#rServ .chip:has-text("Corte de caballero")'); await cli.click('#rServ .chip:has-text("Barba")');
check((await cli.textContent("#rServTot")) === "2 servicios · total $13.000", "con dos servicios muestra el total"); await cli.click('#rHoras .chip:text-is("10:00")');
await cli.fill("#rCli", "Lean Paz"); await cli.fill("#rTel", "3329 555555"); await cli.fill("#rCom", "Quiero platinado");
check((await cli.textContent("#rResumen")).includes("con Nico"), "el resumen dice con quién");
if (shots) await cli.screenshot({ path: `${shots}/pelu-online.png`, fullPage: true });
await cli.click("#rOk");
await cli.waitForSelector("#rListo:not([hidden])");
check((await cli.textContent("#rListoTxt")).includes("con Nico"), "confirma el turno con el barbero");
const tl = await cli.evaluate(d => window.__SB__.__db.turnos.find(x => x.cliente === "Lean Paz" && x.day === d), dia);
check(tl && tl.atiende === "Nico" && tl.nota === "Quiero platinado" && tl.origen === "online" && tl.servicio === "Corte de caballero + Barba" && tl.precio === 13000, "el turno llega con el barbero, los servicios, el total y el comentario");
// Lleno: aparece la lista de espera
await cli.evaluate(d => { const db = window.__SB__.__db, b = db.businesses[0].id; for (let m = 9 * 60; m < 19 * 60; m += 30) ["Caro", "Nico"].forEach(a => db.turnos.push({ id: crypto.randomUUID(), business_id: b, day: d, hora: String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"), minutos: 30, cliente: "X", atiende: a, estado: "pendiente" })) }, dia);
await cli.click("#rOtro");
await cli.waitForSelector("#rEspera:not([hidden])");
check(true, "con el día lleno, ofrece la lista de espera");
await cli.fill("#rCli", ""); await cli.click("#rEsperaBtn");
check((await cli.textContent("#rMsg")).includes("nombre"), "para anotarse pide el nombre");
await cli.fill("#rCli", "Sofi"); await cli.fill("#rTel", "3329 666666"); await cli.click("#rEsperaBtn");
await cli.waitForFunction(() => document.getElementById("rEsperaTxt").textContent.includes("quedaste en la lista"));
const es = await cli.evaluate(d => window.__SB__.__db.espera.find(e => e.cliente === "Sofi" && e.day === d), dia);
check(es && es.origen === "online" && es.telefono === "3329 666666", "queda anotada en la lista de espera del negocio");
if (shots) await cli.screenshot({ path: `${shots}/pelu-espera.png`, fullPage: true });

check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "sin scroll horizontal en la agenda");
check(!(await cli.evaluate(() => document.documentElement.scrollWidth > innerWidth)), "ni en el link");
check(!errors.length, "sin errores en la consola " + errors.join(" | "));
await browser.close(); server.close();
if (fails.length) { console.error(fails.length + " prueba(s) fallaron"); process.exit(1) }
console.log("\nTodo bien");
