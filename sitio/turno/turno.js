// Página pública de turnos online: el cliente elige uno o varios servicios, día y hora libre, y deja su nombre y WhatsApp.
// No tiene cuenta: todo pasa por las funciones de supabase/reservas.sql, que revisan cada pedido.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../app/js/config.js";
import { aplicarMarca } from "../app/js/marca.js";

const $ = id => document.getElementById(id);
// En España, euros; en Argentina y Uruguay, pesos con "$".
const fmt = n => { const t = Math.round(Number(n) || 0).toLocaleString("es-AR"); return info && info.pais === "ES" ? t + " €" : "$" + t };
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const fecha = s => new Date(s + "T12:00:00");
const aMin = h => { const [a, b] = h.split(":").map(Number); return a * 60 + b };
const aHora = m => String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
const largo = s => fecha(s).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
const ERR = {
  reserva_ocupado: "Ese horario se acaba de ocupar. Elegí otro.",
  reserva_horario: "Ese horario ya no está disponible. Elegí otro.",
  reserva_sin_nombre: "Escribí tu nombre.",
  reserva_sin_telefono: "Escribí tu WhatsApp, por ejemplo 3329 412345.",
  reserva_muchos: "Ya tenés dos turnos pedidos con este WhatsApp. Si necesitás otro, consultá con el negocio.",
  reserva_servicio: "Ese servicio ya no está disponible. Elegí otro.",
  reserva_local: "Elegí a qué local vas.",
  reserva_barbero: "Esa persona ya no da turnos por acá. Elegí otra.",
  espera_ya: "Ya estás anotado en la lista de espera de ese día.",
  espera_llena: "La lista de espera de ese día está llena. Probá con otro día.",
  reserva_cerrada: "El negocio pausó los turnos online. Consultá directamente con el negocio."
};
const errTxt = e => { const m = String((e && e.message) || e || ""); const k = Object.keys(ERR).find(k => m.includes(k)); return k ? ERR[k] : /fetch|network|load failed/i.test(m) ? "Sin conexión. Revisá internet y probá de nuevo." : "Algo salió mal. Probá de nuevo en un momento." };

const slug = new URLSearchParams(location.search).get("n") || (window.__DEMO__ ? "demo" : "");
let sb, info, servs = [], barbero = "", dia = null, hora = null, pide = 0, ocup = [];
// Con la base actualizada (peluqueria.sql) llegan los barberos y se puede dejar un comentario o anotarse en espera.
const servicio = () => servs.join(" + ");
// Cuánto dura lo elegido: la suma de los servicios (uno sin duración cargada dura un turno del horario).
const dura = () => servs.reduce((a, n) => a + (Number((info.servicios.find(s => s.nombre === n) || {}).minutos) || info.horario.minutos), 0) || info.horario.minutos;
const durTxt = m => m < 60 ? m + " min" : Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) : "");
const total = () => servs.reduce((a, n) => a + Number((info.servicios.find(s => s.nombre === n) || {}).precio || 0), 0);
const nuevo = () => !!info && Array.isArray(info.barberos);
// Con más de un local, el cliente elige uno y solo ve los barberos de ese local.
const locales = () => (info && info.locales) || [];
let localSel = null;
const barbs = () => ((info && info.barberos) || []).filter(n => !localSel || !info.barb_local || !info.barb_local[n] || info.barb_local[n] === localSel);

function chip(txt, on, fn, sub) {
  const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (on ? " on" : ""); b.textContent = txt;
  if (sub) { const s = document.createElement("small"); s.textContent = sub; b.appendChild(s) }
  b.setAttribute("aria-pressed", String(!!on)); b.onclick = fn; return b;
}
function pintaServicios() {
  const box = $("rServ"); box.innerHTML = "";
  // Con la base actualizada se pueden sumar varios (corte + barba); si no, uno solo.
  info.servicios.forEach(s => box.appendChild(chip(s.nombre, servs.includes(s.nombre), () => {
    servs = servs.includes(s.nombre) ? servs.filter(x => x !== s.nombre) : info.varios ? [...servs, s.nombre].slice(-6) : [s.nombre];
    pintaServicios(); if (dia && ocup) pintaHoras(); else resumen();
  }, fmt(s.precio) + (s.minutos ? " · " + durTxt(s.minutos) : ""))));
  const t = $("rServTot"); t.hidden = !(info.varios && servs.length);
  t.textContent = (servs.length > 1 ? servs.length + " servicios · total " + fmt(total()) : "Total " + fmt(total())) + (servs.some(n => (info.servicios.find(s => s.nombre === n) || {}).minutos) ? " · dura " + durTxt(dura()) : "");
}
function pintaLocales() {
  const box = $("rLoc"); box.innerHTML = "";
  locales().forEach(l => box.appendChild(chip(l.nombre, localSel === l.id, () => {
    localSel = l.id; if (barbero && !barbs().includes(barbero)) barbero = ""; hora = null;
    pintaLocales(); pintaBarberos(); $("rBarbCard").hidden = !barbs().length; pintaHoras();
  })));
}
function pintaBarberos() {
  const box = $("rBarb"); box.innerHTML = "";
  ["", ...barbs()].forEach(n => box.appendChild(chip(n || "Cualquiera", barbero === n, () => { barbero = n; hora = null; pintaBarberos(); pintaHoras() }, n ? "" : "el primero libre")));
}
// Los próximos días que el negocio atiende (hasta dos meses, como mucho 21 días).
function dias() {
  const l = [], d = fecha(info.hoy);
  for (let i = 0; i <= 60 && l.length < 21; i++, d.setDate(d.getDate() + 1)) if (info.horario.dias.includes(d.getDay() || 7)) l.push(iso(d));
  return l;
}
function pintaDias() {
  const box = $("rDias"); box.innerHTML = "";
  dias().forEach(s => {
    const d = fecha(s), cab = s === info.hoy ? "Hoy" : d.toLocaleDateString("es-AR", { weekday: "short" }).replace(".", "");
    box.appendChild(chip(cab.charAt(0).toUpperCase() + cab.slice(1), dia === s, () => { dia = s; hora = null; pintaDias(); esperaDeNuevo(); cargarHoras() }, d.getDate() + "/" + (d.getMonth() + 1)));
  });
}
async function cargarHoras() {
  const box = $("rHoras"), n = ++pide; box.innerHTML = '<div class="mu">Buscando horarios...</div>';
  const { data, error } = await sb.rpc("reservas_ocupado", { p_slug: slug, p_day: dia });
  if (n !== pide) return;
  box.innerHTML = "";
  if (error) { box.innerHTML = '<div class="mu"></div>'; box.firstChild.textContent = errTxt(error); $("rEspera").hidden = true; return }
  ocup = data || []; pintaHoras();
}
// Un horario está libre si entra uno más y, con barberos, si el elegido (o alguno) no tiene otro turno a esa hora.
function pintaHoras() {
  const box = $("rHoras"); box.innerHTML = "";
  const h = info.horario, ahora = new Date(), min = ahora.getHours() * 60 + ahora.getMinutes(), bs = barbs();
  const libres = [];
  const d = dura();
  for (let m = aMin(h.desde); m + d <= aMin(h.hasta); m += h.minutos) {
    if (dia === iso(ahora) && m <= min) continue;
    const pisa = ocup.filter(o => (!localSel || !o.shop_id || o.shop_id === localSel) && aMin(o.hora) < m + d && m < aMin(o.hora) + o.minutos);
    if (pisa.length >= (bs.length || h.lugares || 1)) continue;
    if (bs.length && !bs.some(b => (!barbero || b === barbero) && !pisa.some(o => o.atiende === b))) continue;
    libres.push(aHora(m));
  }
  if (hora && !libres.includes(hora)) hora = null; // con otro servicio, ese horario ya no entra
  // La lista de espera siempre está a mano: si el día está lleno o si ningún horario le sirve.
  $("rEspera").hidden = !nuevo();
  if ($("rEsperaBtn").hidden === false) $("rEsperaTxt").textContent = libres.length ? ESPERA_LIBRE : ESPERA_TXT;
  if (!libres.length) { box.innerHTML = '<div class="mu"></div>'; box.firstChild.textContent = barbero ? barbero + " no tiene horarios libres este día. Probá con otro día o con otra persona." : "No quedan horarios libres este día. Probá con otro."; resumen(); return }
  libres.forEach(x => box.appendChild(chip(x, hora === x, () => { hora = x; cargarHorasPinta(); resumen() })));
  resumen();
}
function cargarHorasPinta() { [...$("rHoras").children].forEach(b => { const on = b.textContent === hora; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)) }) }
function resumen() {
  $("rResumen").textContent = dia && hora ? largo(dia).replace(/^./, c => c.toUpperCase()) + " a las " + hora + (servs.length ? " · " + servicio() + " · " + fmt(total()) : "") + (barbero ? " · con " + barbero : "") + (localSel ? " · " + (locales().find(l => l.id === localSel) || {}).nombre : "") : "Elegí día y horario";
}
async function confirmar() {
  const cliente = $("rCli").value.trim(), tel = $("rTel").value.trim(), msg = $("rMsg");
  const di = t => { msg.classList.add("err"); msg.textContent = t };
  if (locales().length && !localSel) return di("Elegí a qué local vas.");
  if (info.servicios.length && !servs.length) return di("Elegí qué te querés hacer.");
  if (!dia || !hora) return di("Elegí el día y el horario.");
  if (!cliente) { $("rCli").focus(); return di(ERR.reserva_sin_nombre) }
  if (tel.replace(/\D/g, "").length < 8) { $("rTel").focus(); return di(ERR.reserva_sin_telefono) }
  $("rOk").disabled = true; msg.textContent = "";
  const args = { p_slug: slug, p_day: dia, p_hora: hora, p_servicio: servicio(), p_cliente: cliente, p_telefono: tel };
  if (nuevo()) Object.assign(args, { p_barbero: barbero, p_comentario: $("rCom").value.trim() });
  if (info && Array.isArray(info.locales)) args.p_local = localSel;
  const { error } = await sb.rpc("reservar_turno", args);
  $("rOk").disabled = false;
  if (error) { di(errTxt(error)); if (/ocupado|horario/.test(error.message || "")) { hora = null; cargarHoras() } return }
  $("rForm").hidden = true; $("rListo").hidden = false;
  $("rListoTit").textContent = "¡Listo, " + cliente.split(" ")[0] + "!";
  $("rListoTxt").textContent = "Tu turno en " + info.nombre + " es el " + largo(dia) + " a las " + hora + (servs.length ? ", para " + servicio() + " (" + fmt(total()) + ")" : "") + (barbero ? ", con " + barbero : "") + ".";
  $("rCom").value = "";
  window.scrollTo({ top: 0 });
}

const ESPERA_LIBRE = "¿Ninguno de estos horarios te sirve? Anotate en la lista de espera: si se libera otro, el negocio te avisa por WhatsApp.";
const ESPERA_TXT = "¿No hay lugar? Anotate en la lista de espera: si alguien cancela, el negocio te avisa por WhatsApp.";
function esperaDeNuevo() { $("rEsperaTxt").textContent = ESPERA_TXT; $("rEsperaBtn").hidden = false }
// Lista de espera: con el día lleno, deja nombre y WhatsApp para que el negocio le avise si se libera un lugar.
async function anotarEspera() {
  const cliente = $("rCli").value.trim(), tel = $("rTel").value.trim(), msg = $("rMsg");
  const di = t => { msg.classList.add("err"); msg.textContent = t };
  if (!cliente || tel.replace(/\D/g, "").length < 8) {
    $("rEsperaTxt").textContent = "Completá abajo tu nombre y tu WhatsApp, y tocá de nuevo para anotarte.";
    $(!cliente ? "rCli" : "rTel").focus(); return di(!cliente ? ERR.reserva_sin_nombre : ERR.reserva_sin_telefono);
  }
  $("rEsperaBtn").disabled = true; msg.textContent = "";
  const nota = [localSel && (locales().find(l => l.id === localSel) || {}).nombre, barbero && "Con " + barbero, servicio(), $("rCom").value.trim()].filter(Boolean).join(" · ");
  const { error } = await sb.rpc("anotar_espera", { p_slug: slug, p_day: dia, p_cliente: cliente, p_telefono: tel, p_nota: nota });
  $("rEsperaBtn").disabled = false;
  if (error) return di(errTxt(error));
  $("rEsperaTxt").textContent = "✓ Listo, " + cliente.split(" ")[0] + ": quedaste en la lista de espera del " + largo(dia) + ". Si se libera un lugar, " + info.nombre + " te avisa por WhatsApp.";
  $("rEsperaBtn").hidden = true;
}

async function boot() {
  if (window.__SB__) sb = window.__SB__;
  else { const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/+esm"); sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } }) }
  $("rDemo").hidden = !window.__DEMO__;
  const { data, error } = slug ? await sb.rpc("reservas_info", { p_slug: slug }) : { data: null };
  $("rCarga").hidden = true;
  if (error && !data) { $("rCerrado").hidden = false; $("rCerrado").querySelector("p").textContent = errTxt(error); return }
  if (!data) { $("rCerrado").hidden = false; return }
  info = data;
  // El ejemplo de teléfono según el país del negocio.
  const ej = { AR: "3329 412345", UY: "099 123 456", ES: "612 345 678" }[info.pais] || "3329 412345";
  $("rTel").placeholder = "Ej: " + ej; ERR.reserva_sin_telefono = "Escribí tu WhatsApp, por ejemplo " + ej + ".";  document.title = "Sacá tu turno en " + info.nombre;
  $("rNom").textContent = info.nombre; $("rSub").textContent = "Elegí el día y la hora, y listo.";
  // Color y logo del negocio. Si la base todavía no tiene la apariencia, queda la de Kovo.
  sb.rpc("reservas_marca", { p_slug: slug }).then(({ data: m }) => {
    if (!m) return;
    aplicarMarca(m.color, m.fondo);
    if (m.logo && /^data:image\//.test(m.logo)) { const i = new Image(); i.src = m.logo; i.alt = "Logo de " + info.nombre; i.className = "r-logo"; $("rNom").before(i) }
  });
  const hayServ = info.servicios.length > 0, hayBarb = barbs().length > 0;
  let paso = 0;
  $("rServCard").hidden = !hayServ; if (hayServ) paso++;
  const hayLoc = locales().length > 1;
  $("rLocCard").hidden = !hayLoc; if (hayLoc) $("rLocTit").textContent = ++paso + ". ¿A qué local vas?";
  $("rBarbCard").hidden = !hayBarb; if (hayBarb) $("rBarbTit").textContent = ++paso + ". ¿Con quién?";
  $("rDiaTit").textContent = ++paso + ". Elegí el día y la hora";
  $("rDatTit").textContent = ++paso + ". Tus datos";
  document.querySelector("label[for=rCom]").hidden = $("rCom").hidden = !nuevo();
  $("rServAyuda").hidden = !info.varios;
  pintaLocales(); pintaBarberos();
  $("rHoraTit").textContent = "Horarios libres";
  pintaServicios();
  dia = dias()[0] || null; pintaDias(); if (dia) cargarHoras();
  $("rForm").hidden = false;
  $("rOk").onclick = confirmar;
  $("rEsperaBtn").onclick = anotarEspera;
  ["rCli", "rTel"].forEach(id => $(id).addEventListener("input", () => { $("rMsg").textContent = "" }));
  $("rOtro").onclick = () => { hora = null; $("rListo").hidden = true; $("rForm").hidden = false; cargarHoras() };
}
boot();
