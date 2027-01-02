import { SUPABASE_URL, SUPABASE_ANON_KEY, CONTACTO_WHATSAPP, CONTACTO_EMAIL } from "./config.js";
import { COLORES, aplicarMarca, colorValido, prepararLogo } from "./marca.js";
import { iniciarInstalar } from "./instalar.js";

// ---------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------
const $ = id => document.getElementById(id);
const $$ = sel => document.querySelectorAll(sel);
const TRASH = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>';
const CAL = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>';
// En España los precios van en euros; en Argentina y Uruguay, en pesos con "$".
let euros = false;
const fmt = n => { const t = Math.round(Number(n) || 0).toLocaleString("es-AR"); return euros ? t + " €" : "$" + t };
const fs = n => (n < 0 ? "-" : "") + fmt(Math.abs(n));
const num = v => Number(v) || 0;
const sum = arr => arr.reduce((a, x) => a + num(x.amount), 0);
const hoy = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") };
const toAR = i => /^\d{4}-\d{2}-\d{2}$/.test(i || "") ? i.slice(8) + "/" + i.slice(5, 7) + "/" + i.slice(0, 4) : "";
const hora = ts => new Date(ts).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : v } catch (e) { return d } },
  set(k, v) { try { localStorage.setItem(k, v) } catch (e) { } },
  del(k) { try { localStorage.removeItem(k) } catch (e) { } }
};

// Errores de conexión: no son de la base, es que no hay internet.
const sinRed = e => !navigator.onLine || /failed to fetch|networkerror|network request|load failed/i.test(String((e && (e.message || e)) || ""));
const plural = (n, s) => n + " " + s + (n === 1 ? "" : "s");

function errMsg(e) {
  const m = String((e && (e.message || e.error_description || e.code)) || e || "");
  if (/failed to fetch|network|load failed/i.test(m)) return "Sin conexión. Revisá internet y probá de nuevo.";
  if (/row-level security|permission|42501/i.test(m)) return "Tu usuario no tiene permiso para hacer esto. Pedíselo al dueño.";
  if (/invalid login credentials/i.test(m)) return "Email o contraseña incorrectos.";
  if (/already registered|already exists/i.test(m)) return "Ya hay una cuenta con ese email. Probá con Entrar.";
  if (/password should be at least|weak/i.test(m)) return "La contraseña tiene que tener al menos 8 caracteres.";
  if (/email not confirmed/i.test(m)) return "Confirmá tu email: te mandamos un link a tu casilla.";
  if (/email rate limit|over_email_send_rate_limit/i.test(m)) return "Se mandaron demasiados emails de confirmación en poco tiempo. Probá de nuevo en una hora.";
  if (/only request this after|over_request_rate_limit|too many requests|429/i.test(m)) return "Demasiados intentos seguidos. Esperá un minuto y probá de nuevo.";
  if (/error sending .*email|smtp/i.test(m)) return "No pudimos mandarte el email de confirmación. Escribinos y lo resolvemos.";
  if (/signups? not allowed|signup.*disabled/i.test(m)) return "Por ahora no se pueden crear cuentas nuevas. Escribinos.";
  if (/email address .* is invalid|email_address_invalid/i.test(m)) return "Ese email no es válido. Revisalo y probá de nuevo.";
  if (/invalid_signup_code/.test(m)) return "Ese código de alta no existe, ya se usó o venció. Si no tenés uno, dejalo vacío.";
  if (/already_owner/.test(m)) return "Tu cuenta ya tiene un negocio. Para crear otro, escribinos y te pasamos un código.";
  if (/fiado_sin_cliente/.test(m)) return "Para fiar, escribí el nombre del cliente.";
  if (/foreign key|23503/i.test(m)) return "No se puede quitar: tiene fiado anotado. Primero tiene que quedar en cero.";
  if (/color|fondo|logo/.test(m) && /column|schema cache|PGRST204|does not exist/i.test(m)) return "Falta actualizar la base de datos para cambiar la apariencia (supabase/apariencia.sql).";
  if (/logo_check/.test(m)) return "Ese logo no se pudo guardar. Probá con otra imagen PNG o JPG.";
  if (/notas/.test(m) && /column|schema cache|PGRST20[45]|does not exist|relation/i.test(m)) return "Falta actualizar la base de datos para usar el anotador (supabase/notas.sql).";
  if (/planes|suscrip|sorteo|tienda|en_tienda/.test(m) && /column|schema cache|PGRST20[45]|does not exist|relation/i.test(m)) return "Falta actualizar la base de datos para suscripciones, sorteos y tienda (supabase/clientes.sql).";
  if (/barberos|espera|fidelidad|serie|avisado|confirmado/.test(m) && /column|schema cache|PGRST20[45]|does not exist|relation/i.test(m)) return "Falta actualizar la base de datos para las funciones de peluquería (supabase/peluqueria.sql).";
  if (/turnos/.test(m) && /column|schema cache|PGRST20[45]|does not exist|relation/i.test(m)) return "Falta actualizar la base de datos para usar los turnos (supabase/turnos.sql).";
  if (/pais/.test(m) && /column|schema cache|PGRST204|does not exist/i.test(m)) return "Falta actualizar la base de datos para elegir el país (correr de nuevo supabase/reservas.sql).";
  if (/fiado/.test(m) && /column|schema cache|PGRST204|does not exist/i.test(m)) return "Falta actualizar la base de datos para usar el fiado (supabase/fiado.sql).";
  if (/invalid_invite/.test(m)) return "Ese código no existe, ya se usó o venció. Pedí uno nuevo.";
  if (/duplicate key|unique/i.test(m)) return "Ya existe uno con ese nombre o código.";
  // Lo que no reconocemos va con el detalle, para poder saber qué pasó.
  return "Algo salió mal. Probá de nuevo en un momento." + (m && m.length < 160 ? " (detalle: " + m + ")" : "");
}
function say(id, text, isErr) { const el = $(id); el.classList.toggle("err", !!isErr); el.textContent = text; if (!isErr && text) setTimeout(() => { if (el.textContent === text) el.textContent = "" }, 2500) }
function toast(text) { const t = document.createElement("div"); t.className = "toast"; t.textContent = text; document.body.appendChild(t); setTimeout(() => t.remove(), 2600) }

function ask(msg, input, def, solo) {
  return new Promise(res => {
    const ov = document.createElement("div"); ov.className = "ov";
    const box = document.createElement("div"); box.className = "card"; box.setAttribute("role", "dialog");
    const t = document.createElement("div"); t.textContent = msg; box.appendChild(t);
    let inp = null;
    if (input) { inp = document.createElement("input"); inp.type = input === "text" ? "text" : "number"; if (input !== "text") inp.inputMode = "decimal"; inp.value = def ?? ""; inp.style.marginTop = "12px"; box.appendChild(inp) }
    const row = document.createElement("div"); row.className = "row"; row.style.marginTop = "14px";
    const fin = v => { ov.remove(); res(v) };
    if (!solo) { const no = document.createElement("button"); no.type = "button"; no.className = "chip"; no.textContent = "Cancelar"; no.onclick = () => fin(input ? null : false); row.appendChild(no) }
    const ok = document.createElement("button"); ok.type = "button"; ok.className = "chip on"; ok.textContent = "Aceptar"; ok.onclick = () => fin(input ? inp.value : true); row.appendChild(ok);
    box.appendChild(row); ov.appendChild(box); document.body.appendChild(ov);
    if (inp) { inp.focus(); inp.onkeydown = e => { if (e.key === "Enter") ok.click() } } else ok.focus();
  });
}
const aviso = m => ask(m, false, null, true);

function chips(box, items, get, set, label = v => v) {
  box.innerHTML = "";
  items.forEach(v => {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (get() === v ? " on" : ""); b.textContent = label(v);
    b.onclick = () => { set(v); chips(box, items, get, set, label) }; box.appendChild(b)
  });
}
function delBtn(onclick, title = "Borrar") {
  const x = document.createElement("button"); x.type = "button"; x.className = "x"; x.innerHTML = TRASH; x.title = title; x.setAttribute("aria-label", title); x.onclick = onclick; return x;
}
function td(text, cls) { const c = document.createElement("td"); if (cls) c.className = cls; if (text !== undefined) c.textContent = text; return c }
function emptyRow(table, text) { table.innerHTML = ""; const tr = document.createElement("tr"); tr.appendChild(td(text, "mu")); table.appendChild(tr) }

// Fechas dd/mm/aaaa con selector y botón "Hoy"
function isoF(id) { const m = $(id).value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); if (!m) return ""; const d = new Date(+m[3], +m[2] - 1, +m[1]); return d.getFullYear() == +m[3] && d.getMonth() == +m[2] - 1 && d.getDate() == +m[1] ? m[3] + "-" + m[2] + "-" + m[1] : "" }
function setF(id, iso) { $(id).value = toAR(iso) }
function isoM(id) { const m = $(id).value.match(/^(\d{2})\/(\d{4})$/); return m && +m[1] >= 1 && +m[1] <= 12 ? m[2] + "-" + m[1] : "" }
function setM(id, iso) { $(id).value = iso.slice(5, 7) + "/" + iso.slice(0, 4) }
function dateField(id, kind, cb) {
  const el = $(id);
  if (kind === "date") {
    el.inputMode = "numeric"; el.placeholder = "dd/mm/aaaa"; el.maxLength = 10; setF(id, hoy());
    el.oninput = () => { const d = el.value.replace(/\D/g, "").slice(0, 8); let o = d.slice(0, 2); if (d.length > 2) o += "/" + d.slice(2, 4); if (d.length > 4) o += "/" + d.slice(4); el.value = o; if (isoF(id)) cb() };
    el.onblur = () => { if (!isoF(id)) { setF(id, hoy()); cb() } };
  } else {
    el.inputMode = "numeric"; el.placeholder = "mm/aaaa"; el.maxLength = 7; setM(id, hoy().slice(0, 7));
    el.oninput = () => { const d = el.value.replace(/\D/g, "").slice(0, 6); let o = d.slice(0, 2); if (d.length > 2) o += "/" + d.slice(2); el.value = o; if (isoM(id)) cb() };
    el.onblur = () => { if (!isoM(id)) { setM(id, hoy().slice(0, 7)); cb() } };
  }
  const wrap = document.createElement("div"); wrap.className = "row"; wrap.style.flexWrap = "nowrap";
  el.parentNode.insertBefore(wrap, el); wrap.appendChild(el); el.style.flex = "1 1 auto"; el.style.minWidth = "0";
  const box = document.createElement("div"); box.style.cssText = "position:relative;flex:0 0 auto;display:flex";
  const b = document.createElement("button"); b.type = "button"; b.className = "chip camb"; b.innerHTML = CAL; b.style.display = "grid"; b.style.placeItems = "center"; b.title = "Elegir fecha";
  const pk = document.createElement("input"); pk.type = kind; pk.setAttribute("aria-label", "Elegir fecha"); pk.tabIndex = -1;
  pk.style.cssText = "position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;padding:0;border:0;min-height:0";
  pk.onchange = () => { if (!pk.value) return; if (kind === "date") setF(id, pk.value); else setM(id, pk.value); cb() };
  box.append(b, pk); wrap.appendChild(box);
  if (kind === "date") { const h = document.createElement("button"); h.type = "button"; h.className = "chip camb"; h.textContent = "Hoy"; h.onclick = () => { setF(id, hoy()); cb() }; wrap.appendChild(h) }
}

function downloadCsv(name, rows) {
  const q = v => typeof v === "number" ? String(v) : '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
  const txt = "﻿" + rows.map(r => r.map(q).join(";")).join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/csv;charset=utf-8" })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 1000);
}

// ---------------------------------------------------------------
// Estado
// ---------------------------------------------------------------
let sb = null, user = null;
let biz = null, role = null, members = [];
let shops = [], pays = [], clientes = [], provs = [], catalog = [], costs = {}, fiados = [], notas = [], barberos = [], planes = [];
const isMgr = () => role === "owner" || role === "admin";
const activeShops = () => shops.filter(s => s.active);
const retailShops = () => activeShops().filter(s => s.kind === "retail");
const shopName = id => (shops.find(s => s.id === id) || {}).name || "Sin local";
const isWholesale = id => (shops.find(s => s.id === id) || {}).kind === "wholesale";
const payNames = wholesale => pays.filter(p => p.active && (!wholesale || p.wholesale)).map(p => p.name);
// Fiado es un medio de pago más cuando el negocio lo activa en Ajustes. En los resúmenes sale si hay ventas fiadas.
const pagosVenta = (wholesale, lista) => {
  const l = payNames(wholesale);
  if (!l.includes("Fiado") && ((biz && biz.fiado) || (lista || []).some(x => x.payment === "Fiado"))) l.push("Fiado");
  return l;
};

function show(screen) {
  ["auth", "setup", "app"].forEach(s => { $("screen-" + s).hidden = s !== screen });
}

// ---------------------------------------------------------------
// Ingreso
// ---------------------------------------------------------------
let signup = false;
function authMode(s) {
  signup = s; $("tabLogin").classList.toggle("on", !s); $("tabSignup").classList.toggle("on", s);
  $("authBtn").textContent = s ? "Crear cuenta" : "Entrar"; $("apass").autocomplete = s ? "new-password" : "current-password"; $("forgot").hidden = s; $("aLegal").hidden = !s; say("authMsg", "");
}
$("tabLogin").onclick = () => authMode(false);
$("tabSignup").onclick = () => authMode(true);
if (/[?&]registro\b/.test(location.search)) authMode(true);
$("authForm").onsubmit = async e => {
  e.preventDefault();
  const email = $("aemail").value.trim(), password = $("apass").value;
  if (!/^\S+@\S+\.\S+$/.test(email)) return say("authMsg", "Escribí un email válido.", true);
  if (password.length < 8) return say("authMsg", "La contraseña tiene que tener al menos 8 caracteres.", true);
  $("authBtn").disabled = true;
  try {
    const r = signup ? await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } })
      : await sb.auth.signInWithPassword({ email, password });
    if (r.error) throw r.error;
    if (signup && !r.data.session) say("authMsg", "Listo. Te mandamos un email para confirmar la cuenta; después volvé y tocá Entrar.");
  } catch (err) { say("authMsg", errMsg(err), true) }
  $("authBtn").disabled = false;
};
$("forgot").onclick = async () => {
  const email = $("aemail").value.trim();
  if (!/^\S+@\S+\.\S+$/.test(email)) return say("authMsg", "Escribí tu email arriba y volvé a tocar acá.", true);
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  say("authMsg", error ? errMsg(error) : "Te mandamos un email para elegir una contraseña nueva.", !!error);
};
$$("[data-logout]").forEach(b => b.onclick = async () => {
  const n = pendientes().length;
  if (n && !await ask("Hay " + plural(n, "venta") + " anotadas sin internet que todavía no se subieron. Si cerrás sesión se pierden. ¿Cerrar igual?")) return;
  await sb.auth.signOut(); ["biz", "cajaGuardada", "ventasPendientes", "ultimaVenta"].forEach(k => store.del(k)); location.reload();
});

// ---------------------------------------------------------------
// Alta del negocio
// ---------------------------------------------------------------
// Rubro: un negocio es "peluqueria" (con agenda de turnos) o "comercio". Se guarda en businesses.turnos.
const esPelu = () => !!(biz && biz.turnos);
// Kovo es solo para barberías y peluquerías: todo negocio nuevo se crea como peluquería.
// (Las pruebas automáticas de las funciones de comercio, que siguen andando para los que ya existían, piden uno con __RUBRO_PRUEBA__.)
let sRubro = window.__RUBRO_PRUEBA__ === "comercio" ? "comercio" : "peluqueria";
function pintaSRubro() {
  const p = sRubro === "peluqueria";
  $$("#srubro button").forEach(b => { const on = b.dataset.r === sRubro; b.classList.toggle("on", on); b.setAttribute("aria-checked", on) });
  $("srubroTxt").textContent = p ? "Peluquerías, barberías y estética: agenda de turnos, turnos online y la caja." : "Kiosco, almacén, dietética, verdulería, carnicería y otros negocios que venden productos.";
  $("sname").placeholder = p ? "Ej: Peluquería Sofi" : "Ej: Almacén La Esquina";
  $("swholeRow").hidden = p; if (p) $("swhole").checked = false;
}
$$("#srubro button").forEach(b => b.onclick = () => { sRubro = b.dataset.r; store.set("rubro", sRubro); pintaSRubro() });
pintaSRubro();
const DEFAULT_PAYS = ["Efectivo", "Transferencia", "QR", "Posnet", "Mercado Pago", "Cuenta DNI"];
let sPays = ["Efectivo", "Transferencia", "QR", "Posnet"], sPayAll = [...DEFAULT_PAYS];
function shopInput(v = "") {
  const r = document.createElement("div"); r.className = "row";
  const i = document.createElement("input"); i.placeholder = "Nombre del local"; i.value = v; i.autocomplete = "off";
  r.append(i, delBtn(() => { if ($("sshops").children.length > 1) r.remove() }, "Quitar local"));
  $("sshops").appendChild(r);
}
function renderSPays() {
  $("spays").innerHTML = "";
  sPayAll.forEach(p => {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (sPays.includes(p) ? " on" : ""); b.textContent = p; b.setAttribute("aria-pressed", sPays.includes(p));
    b.onclick = () => { sPays = sPays.includes(p) ? sPays.filter(x => x !== p) : [...sPays, p]; renderSPays() };
    $("spays").appendChild(b);
  });
}
$("saddShop").onclick = () => { shopInput(); $("sshops").lastChild.querySelector("input").focus() };
$("spayAdd").onclick = () => { const v = $("spayNew").value.trim(); if (!v) return; if (!sPayAll.includes(v)) sPayAll.push(v); if (!sPays.includes(v)) sPays.push(v); $("spayNew").value = ""; renderSPays() };
$("spayNew").onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); $("spayAdd").click() } };
// Links de contacto para consultas (se configuran en js/config.js)
const msgContacto = "Hola, tengo una consulta sobre Kovo.";
const urlContacto = CONTACTO_WHATSAPP ? "https://wa.me/" + CONTACTO_WHATSAPP.replace(/\D/g, "") + "?text=" + encodeURIComponent(msgContacto)
  : CONTACTO_EMAIL ? "mailto:" + CONTACTO_EMAIL + "?subject=" + encodeURIComponent("Código de alta") + "&body=" + encodeURIComponent(msgContacto) : "";
document.querySelectorAll("a.contacto").forEach(a => { if (urlContacto) a.href = urlContacto; else a.replaceWith(a.textContent) });
$("setNew").onclick = () => { $("setNew").classList.add("on"); $("setJoin").classList.remove("on"); $("newForm").hidden = false; $("joinForm").hidden = true };
$("setJoin").onclick = () => { $("setJoin").classList.add("on"); $("setNew").classList.remove("on"); $("newForm").hidden = true; $("joinForm").hidden = false };
$("newForm").onsubmit = async e => {
  e.preventDefault();
  const name = $("sname").value.trim(), owner = $("sowner").value.trim();
  const shopList = [...$("sshops").querySelectorAll("input")].map(i => i.value.trim()).filter(Boolean);
  const codigo = $("scodigo").value.trim();
  if (!name) return say("smsg", "Escribí el nombre del negocio.", true);
  if (!shopList.length) return say("smsg", "Agregá al menos un local.", true);
  if (!sPays.length) return say("smsg", "Elegí al menos un medio de pago.", true);
  $("screate").disabled = true;
  const ordered = sPayAll.filter(p => sPays.includes(p));
  const { data, error } = await sb.rpc("create_business", { p_name: name, p_owner_name: owner, p_shops: shopList, p_wholesale: $("swhole").checked, p_payments: ordered, p_code: codigo || null });
  $("screate").disabled = false;
  if (error) return say("smsg", errMsg(error), true);
  // El país sale de la hora del celular; se cambia después en Ajustes. Si la base es vieja, queda Argentina.
  const pais = paisDelCelu(), pelu = sRubro === "peluqueria";
  if (pais !== "AR" || pelu) {
    const r = await sb.from("businesses").update(pelu ? (pais !== "AR" ? { pais, turnos: true } : { turnos: true }) : { pais }).eq("id", data);
    if (r.error && pelu) await sb.from("businesses").update({ turnos: true }).eq("id", data);
  }
  store.set("biz", data); await enter();
};
$("joinForm").onsubmit = async e => {
  e.preventDefault();
  const code = $("jcode").value.trim(), name = $("jname").value.trim();
  if (!code) return say("jmsg", "Escribí el código que te pasaron.", true);
  $("jbtn").disabled = true;
  const { data, error } = await sb.rpc("join_business", { p_code: code, p_name: name });
  $("jbtn").disabled = false;
  if (error) return say("jmsg", errMsg(error), true);
  store.set("biz", data); await enter();
};

// ---------------------------------------------------------------
// Entrada a la app
// ---------------------------------------------------------------
async function enter() {
  const { data: mem, error } = await sb.from("members").select("business_id, role, display_name, user_id").eq("user_id", user.id);
  if (error && sinRed(error)) {
    const c = cajaGuardada();
    if (c) { role = realRole = c.role; show("app"); startApp(); return }
  }
  if (error) { aviso(errMsg(error)); return }
  if (!mem || !mem.length) {
    show("setup");
    if (!$("sshops").children.length) { shopInput(); renderSPays() }
    return;
  }
  const saved = store.get("biz", "");
  const m = mem.find(x => x.business_id === saved) || mem[0];
  store.set("biz", m.business_id);
  role = realRole = m.role;
  await loadRefs(m.business_id);
  show("app");
  startApp();
  // Volviendo de Mercado Pago: el aviso de pago puede tardar unos segundos en llegar.
  if (/suscripcion=ok/.test(location.search)) {
    history.replaceState(null, "", location.pathname);
    toast("¡Gracias! " + proveedor() + " está confirmando tu suscripción.");
    revisarPago(true);
  }
  // Volviendo de pagar un mes: el mes se suma cuando llega el aviso de Mercado Pago.
  const pago = /pago=(ok|pendiente)/.exec(location.search);
  if (pago) {
    history.replaceState(null, "", location.pathname);
    toast(pago[1] === "ok" ? "¡Gracias! En cuanto " + proveedor() + " confirme el pago se suma el mes." : "Cuando pagues, el mes se suma solo.");
    if (pago[1] === "ok") [5e3, 15e3, 40e3].forEach(t => setTimeout(reloadRefs, t));
  }
}

// ---------------------------------------------------------------
// Plan y suscripción (Mercado Pago)
// ---------------------------------------------------------------
const futuro = d => d && new Date(d) > Date.now();
const diasHasta = d => Math.ceil((new Date(d) - Date.now()) / 864e5);
// Igual que can_sell() en la base: prueba vigente, pago al día o acceso gratis.
const puedeVender = () => biz.plan === "free" || futuro(biz.trial_ends_at) || futuro(biz.paid_until);
const fechaCorta = d => new Date(d).toLocaleDateString("es-AR", { day: "numeric", month: "long" });
function pintaPlan() {
  const enPrueba = futuro(biz.trial_ends_at) && biz.mp_status !== "authorized" && biz.plan !== "free" && !futuro(biz.paid_until);
  const left = diasHasta(biz.trial_ends_at);
  $("trialBanner").hidden = !(role === "owner" && (enPrueba || !puedeVender()));
  $("trialBanner").textContent = enPrueba ? `Te quedan ${left} día${left === 1 ? "" : "s"} de prueba gratis. Para seguir después, suscribite o pagá un mes en Ajustes → Mi plan.`
    : "Tu plan está vencido: no se pueden anotar ventas. Suscribite o pagá un mes en Ajustes → Mi plan.";
  const ok = puedeVender();
  $("bloqueo").hidden = ok; $("enviar").disabled = !ok;
  if (!ok) $("bloqueo").textContent = role === "owner" ? "Tu plan está vencido. Para seguir anotando ventas, suscribite o pagá un mes en Ajustes → Mi plan."
    : "La caja de este negocio está pausada. Avisale al dueño que renueve la suscripción.";
}
async function renderPlan() {
  if (role !== "owner") return;
  const [{ data: precio }, { data: cfg }, rn] = await Promise.all([sb.rpc("subscription_price", { b: biz.id }), sb.from("platform_settings").select("regular_price").eq("id", 1).single(), sb.rpc("precio_normal", { b: biz.id })]);
  const pais = paisBiz(), prov = proveedor();
  // El precio en la moneda del país: pesos argentinos, pesos uruguayos o euros.
  const pesos = n => { const t = Number(n || 0).toLocaleString("es-AR"); return pais === "ES" ? t + " €" : pais === "UY" ? "$U " + t : "$" + t };
  // El precio de todos los meses. Si la base todavía no tiene precio_normal, como antes.
  const normal = rn && !rn.error && rn.data != null ? Number(rn.data) : pais === "AR" && cfg ? Number(cfg.regular_price) : Number(precio);
  // Primer mes más barato (lanzamiento en Argentina, o el descuento de peluquerías): después, el precio normal.
  const lanzamiento = pais !== "AR" && !esPelu() ? false : biz.mp_status === "authorized" ? biz.intro_price : Number(precio) < normal;
  $("planEmailTit").textContent = "Email de tu cuenta de " + prov;
  $("planBtn").textContent = "Suscribirme con " + prov;
  $("planMesTxt").textContent = pais === "ES" ? "¿Preferís no suscribirte? Pagá de a un mes con tarjeta. Cada mes lo pagás vos."
    : pais === "UY" ? "¿No tenés tarjeta de crédito? Pagá de a un mes con dinero en tu cuenta de Mercado Pago, débito o efectivo (Abitab, Redpagos). Cada mes lo pagás vos."
    : "¿No tenés tarjeta de crédito? Pagá de a un mes con dinero en tu cuenta de Mercado Pago, débito o efectivo (Rapipago, Pago Fácil). Cada mes lo pagás vos.";
  const $p = lanzamiento ? pesos(precio) + " el primer mes y después " + pesos(normal) : pesos(precio);
  // El descuento del primer mes, a la vista: el precio normal tachado, el del primer mes y el porcentaje.
  const of = $("planOferta"), pct = Math.round((1 - Number(precio) / normal) * 100);
  of.hidden = !(lanzamiento && biz.mp_status !== "authorized" && biz.plan !== "free" && pct > 0);
  if (!of.hidden) {
    of.innerHTML = '<s></s> <b></b> <span class="off"></span> <span class="mu">el primer mes</span>';
    of.children[0].textContent = pesos(normal); of.children[1].textContent = pesos(precio); of.children[2].textContent = pct + "% menos";
  }
  let estado, detalle, suscribir = true, cancelar = false;
  if (biz.plan === "free") { estado = "Acceso sin cargo"; detalle = "Tu negocio usa la caja sin pagar suscripción."; suscribir = false }
  else if (biz.mp_status === "authorized") {
    estado = "Suscripción activa"; suscribir = false; cancelar = true;
    detalle = (futuro(biz.trial_ends_at) ? "El primer cobro es el " + fechaCorta(biz.trial_ends_at) + ", cuando termina la prueba. " : "")
      + prov + " te cobra " + $p + " por mes de forma automática.";
  } else if (futuro(biz.paid_until) && !["cancelled", "paused"].includes(biz.mp_status)) {
    estado = "Mes pagado";
    detalle = "Podés usar la caja hasta el " + fechaCorta(biz.paid_until) + ". Para seguir después, pagá otro mes o suscribite (" + $p + " por mes).";
  } else if (biz.mp_status === "pending") {
    estado = "Esperando la confirmación de " + prov;
    detalle = "Si no terminaste el pago, podés volver a intentarlo.";
  } else if (futuro(biz.trial_ends_at)) {
    const left = diasHasta(biz.trial_ends_at);
    estado = `Prueba gratis: quedan ${left} día${left === 1 ? "" : "s"}`;
    detalle = `Después cuesta ${$p} por mes. Si te suscribís ahora, el primer cobro es cuando termina la prueba.`;
  } else if (futuro(biz.paid_until)) {
    estado = "Suscripción cancelada";
    detalle = "Podés seguir usando la caja hasta el " + fechaCorta(biz.paid_until) + ". Para seguir después, volvé a suscribirte (" + $p + " por mes).";
  } else {
    estado = "Plan vencido";
    detalle = `No se pueden anotar ventas. Suscribite por ${$p} por mes para seguir; tus datos están guardados.`;
  }
  $("planEstado").textContent = estado; $("planDetalle").textContent = detalle;
  $("planSuscribir").hidden = !suscribir; $("planCancel").hidden = !cancelar;
  if (!$("planEmail").value) $("planEmail").placeholder = user.email || "tu@email.com";
  revisarPago();
}
// Si el aviso de Mercado Pago no llegó, le preguntamos directamente cómo está la suscripción.
let revisado = null;
async function revisarPago(forzar) {
  // Pendiente, o activa pero con el mes pagado por vencer (por si no llegó el aviso del cobro mensual).
  const porVencer = biz.mp_status === "authorized" && !futuro(new Date(new Date(biz.paid_until || 0).getTime() - 2 * 864e5));
  const clave = biz.mp_preapproval_id + "|" + biz.mp_status + "|" + biz.paid_until;
  if (role !== "owner" || !biz.mp_preapproval_id || !(biz.mp_status === "pending" || porVencer) || (!forzar && revisado === clave)) return;
  revisado = clave;
  const { data, error } = await sb.functions.invoke("mp-suscribir", { body: { business_id: biz.id, action: "revisar" } });
  if (!error && data && data.status && (data.status !== biz.mp_status || porVencer)) reloadRefs();
}
// Con quién se paga la suscripción: Mercado Pago en Argentina y Uruguay, Paddle en España.
const proveedor = () => paisBiz() === "ES" ? "Paddle" : "Mercado Pago";
// Por qué no se pudo abrir el pago, en palabras del dueño.
async function errorCobro(error, data) {
  let m = (data && data.error) || ""; try { m = m || (await error.context.json()).error || "" } catch { }
  if (m === "falta_mp_uruguay" || m === "falta_paddle") return "Todavía no se puede pagar desde " + PAISES[paisBiz()] + ". Escribinos y lo resolvemos.";
  return "No se pudo conectar con " + proveedor() + ". Probá de nuevo en un momento.";
}
async function suscribir() {
  const email = $("planEmail").value.trim();
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return aviso("Revisá el email de " + proveedor() + ".");
  $("planBtn").disabled = true; $("planBtn").textContent = "Abriendo " + proveedor() + "...";
  const { data, error } = await sb.functions.invoke("mp-suscribir", { body: { business_id: biz.id, action: "suscribir", payer_email: email || undefined } });
  $("planBtn").disabled = false; $("planBtn").textContent = "Suscribirme con " + proveedor();
  if (error || !data || !data.init_point) return aviso(await errorCobro(error, data));
  location.href = data.init_point;
}
async function pagarMes() {
  const email = $("planEmail").value.trim();
  if (email && !/^\S+@\S+\.\S+$/.test(email)) return aviso("Revisá el email de " + proveedor() + ".");
  $("planMes").disabled = true; $("planMes").textContent = "Abriendo " + proveedor() + "...";
  const { data, error } = await sb.functions.invoke("mp-suscribir", { body: { business_id: biz.id, action: "pagar_mes", payer_email: email || undefined } });
  $("planMes").disabled = false; $("planMes").textContent = "Pagar un mes";
  if (error || !data || !data.init_point) return aviso(await errorCobro(error, data));
  location.href = data.init_point;
}
async function cancelarSuscripcion() {
  if (!await ask("¿Cancelar la suscripción? Podés seguir usando la caja hasta el fin del mes que ya pagaste.")) return;
  const { error } = await sb.functions.invoke("mp-suscribir", { body: { business_id: biz.id, action: "cancelar" } });
  if (error) {
    // El motivo que devolvió el servidor ayuda a saber qué pasó.
    let motivo = ""; try { motivo = (await error.context.json()).error || "" } catch {}
    return aviso("No se pudo cancelar. Probá de nuevo o cancelala desde tu cuenta de " + proveedor() + "." + (motivo ? ` (detalle: ${motivo})` : ""));
  }
  toast("Suscripción cancelada"); reloadRefs();
}

async function loadRefs(b) {
  const q = t => sb.from(t).select("*").eq("business_id", b);
  const [bz, sh, pm, cl, pv, pr, mb, pc, adm, fd, nt, bb, pl] = await Promise.all([
    sb.from("businesses").select("*").eq("id", b).single(),
    q("shops").order("position"), q("payment_methods").order("position"),
    q("clients").order("name"), isMgr() ? q("providers").order("name") : Promise.resolve({ data: [] }),
    q("products").order("name"), q("members").order("created_at"),
    isMgr() ? q("product_costs") : Promise.resolve({ data: [] }),
    sb.rpc("is_platform_admin"),
    q("fiados").order("created_at", { ascending: false }),
    q("notas").order("created_at"),
    q("barberos").order("position"),
    q("planes").order("created_at")
  ]);
  if (bz.error && sinRed(bz.error) && cajaGuardada(b)) return;
  esAdminApp = !!(adm && adm.data); $("adm").hidden = !esAdminApp;
  biz = bz.data; euros = !!biz && biz.pais === "ES"; shops = sh.data || []; pays = pm.data || []; clientes = cl.data || []; provs = pv.data || []; catalog = pr.data || []; members = mb.data || [];
  fiados = (fd && !fd.error && fd.data) || [];
  notas = (nt && !nt.error && nt.data) || [];
  barberos = (bb && !bb.error && bb.data) || [];
  planes = (pl && !pl.error && pl.data) || [];
  costs = {}; (pc.data || []).forEach(c => costs[c.product_id] = num(c.cost));
  if (biz) guardarCaja();
}
// Lo último que se cargó queda en el celular, para poder abrir la caja y vender sin internet.
function guardarCaja() { store.set("cajaGuardada", JSON.stringify({ uid: user.id, role: realRole, biz, shops, pays, clientes, provs, catalog, members, costs, fiados, notas, barberos, planes })) }
function cajaGuardada(b) {
  let c = null; try { c = JSON.parse(store.get("cajaGuardada", "null")) } catch (e) { }
  if (!c || c.uid !== user.id || !c.biz || (b && c.biz.id !== b)) return null;
  ({ biz, shops, pays, clientes, provs, catalog, members, costs } = c); fiados = c.fiados || []; notas = c.notas || []; barberos = c.barberos || []; planes = c.planes || [];
  return c;
}

// Ventas anotadas sin internet: quedan en el celular y se suben solas cuando vuelve la conexión.
const pendientes = () => { try { return JSON.parse(store.get("ventasPendientes", "[]")) } catch (e) { return [] } };
const guardarPend = l => { l.length ? store.set("ventasPendientes", JSON.stringify(l)) : store.del("ventasPendientes"); pintaRed() };
let subiendo = false, avisoSubida = false;
async function subirPendientes() {
  if (subiendo || !navigator.onLine || !pendientes().length) return pintaRed();
  subiendo = true; pintaRed();
  let subidas = 0, error = null;
  for (const row of pendientes()) {
    const r = await sb.from("sales").insert(row);
    // Si ya se había subido (se cortó justo después), la base la rechaza por repetida: está bien.
    if (r.error && !/23505|duplicate key/i.test((r.error.code || "") + " " + r.error.message)) { error = r.error; break }
    guardarPend(pendientes().filter(x => x.id !== row.id)); subidas++;
  }
  subiendo = false; pintaRed();
  if (subidas) { toast("Listo: se " + (subidas === 1 ? "subió 1 venta anotada" : "subieron " + subidas + " ventas anotadas") + " sin internet"); if (isMgr()) refresh(); if (biz && biz.fiado) cargarFiado() }
  if (error && !sinRed(error) && !avisoSubida) {
    avisoSubida = true;
    aviso("Hay " + plural(pendientes().length, "venta") + " anotadas sin internet que no se pudieron subir. " + errMsg(error) + " Quedan guardadas en este celular.");
  }
}
function pintaRed() {
  const el = $("redAviso"), n = pendientes().length, v = plural(n, "venta");
  el.hidden = navigator.onLine && !n;
  el.classList.toggle("off", !navigator.onLine);
  el.textContent = !navigator.onLine ? "Sin internet. Podés seguir vendiendo: las ventas se guardan en este celular y se suben solas cuando vuelva la conexión." + (n ? " Sin subir: " + v + "." : "")
    : subiendo ? "Subiendo " + v + " anotadas sin internet..." : v + " anotadas sin internet todavía sin subir. Se reintenta sola.";
}

let started = false;
// Ajustes → Apariencia. Se ve el cambio al toque y se guarda con el botón.
let mColor = null, mLogo = null;
function pintaMarcaCfg() {
  $("mColores").innerHTML = "";
  COLORES.forEach(c => {
    const b = document.createElement("button"); b.type = "button"; b.className = "marca-c"; b.style.background = c; b.setAttribute("aria-label", "Color " + c);
    b.setAttribute("aria-pressed", String((mColor || COLORES[0]) === c));
    b.onclick = () => { mColor = c; $("mColor").value = c; pintaMarcaCfg(); pintaMarca(mColor, $("mFondo").value, mLogo) };
    $("mColores").appendChild(b);
  });
  $("mColor").value = mColor || COLORES[0];
  const p = $("mLogoPrev"); p.classList.toggle("con-logo", !!mLogo);
  p.innerHTML = mLogo ? "" : LOGO_KOVO; if (mLogo) { const i = new Image(); i.src = mLogo; i.alt = ""; p.appendChild(i) }
  $("mLogoQuitar").hidden = !mLogo;
}
function wireMarca() {
  $("mColor").oninput = () => { mColor = $("mColor").value; pintaMarcaCfg(); pintaMarca(mColor, $("mFondo").value, mLogo) };
  $("mFondo").onchange = () => pintaMarca(mColor, $("mFondo").value, mLogo);
  $("mLogo").onchange = async () => {
    const f = $("mLogo").files[0]; $("mLogo").value = "";
    if (!f) return;
    try { mLogo = await prepararLogo(f); say("mMsg", "") }
    catch (e) { return say("mMsg", e.message === "logo_grande" ? "Esa imagen es muy pesada aun achicada. Probá con una más simple." : "Elegí una imagen PNG, JPG o WEBP.", true) }
    pintaMarcaCfg(); pintaMarca(mColor, $("mFondo").value, mLogo);
  };
  $("mLogoQuitar").onclick = () => { mLogo = null; pintaMarcaCfg(); pintaMarca(mColor, $("mFondo").value, mLogo) };
  $("mKovo").onclick = () => { mColor = null; $("mFondo").value = "auto"; pintaMarcaCfg(); pintaMarca(null, "auto", mLogo) };
  $("mGuardar").onclick = async () => {
    const cambio = { color: mColor, fondo: $("mFondo").value, logo: mLogo };
    $("mGuardar").disabled = true;
    const { error } = await sb.from("businesses").update(cambio).eq("id", biz.id);
    $("mGuardar").disabled = false;
    if (error) { pintaMarca(biz.color, biz.fondo, biz.logo); return say("mMsg", errMsg(error), true) }
    Object.assign(biz, cambio); say("mMsg", "Listo, quedó guardada para todo tu equipo."); toast("Apariencia guardada");
  };
}
// La marca del negocio: color, fondo y logo en el encabezado.
const LOGO_KOVO = document.querySelector("#screen-app .top .logo").innerHTML;
function pintaMarca(color, fondo, logo) {
  aplicarMarca(color, fondo);
  const el = document.querySelector("#screen-app .top .logo");
  el.classList.toggle("con-logo", !!logo);
  if (logo) { el.innerHTML = ""; const i = new Image(); i.src = logo; i.alt = ""; el.appendChild(i) } else el.innerHTML = LOGO_KOVO;
}
function startApp() {
  $("bizName").textContent = biz.name;
  pintaMarca(biz.color, biz.fondo, biz.logo);
  document.title = biz.name + " · Caja";
  const t = new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  $("hoyTxt").textContent = t.charAt(0).toUpperCase() + t.slice(1);
  const me = members.find(m => m.user_id === user.id);
  $("whoami").textContent = (me && me.display_name ? me.display_name + " · " : "") + user.email + " · " + ({ owner: "Dueño", admin: "Administrador", cashier: "Cajero" })[role];
  $$(".mgr").forEach(e => e.hidden = !isMgr());
  // Los cajeros solo ven pestañas si el negocio usa turnos (Vender y Turnos).
  $("tabTurnos").hidden = !biz.turnos;
  $("tabs").hidden = !isMgr() && !biz.turnos;
  pintaRubro();
  if (tab === "turnos" && !biz.turnos) goTab("venta");
  else if (!started && biz.turnos && !window.__DEMO_TAB__) goTab("turnos");
  else if (tab === "turnos") abrirVistaT();
  $$(".owner-only").forEach(e => e.hidden = role !== "owner");
  pintaPlan(); pintaVista(); cargarAlertas(); subirPendientes();
  if (!activeShops().find(s => s.id === local)) local = (activeShops()[0] || {}).id;
  renderLocales(); renderPagos(); renderCart(); renderClientes(); renderCatalog(); renderSettings(); pintaUndo(); pintaFiado(); pintaNotas();
  if (!started) { started = true; wireOnce(); if (window.__DEMO_TAB__ && biz.turnos) goTab(window.__DEMO_TAB__) }
}

// ---------------------------------------------------------------
// Vender
// ---------------------------------------------------------------
let local = null, pago = null, cart = [], mcli = null, last = null;
let ultima = null; try { ultima = JSON.parse(store.get("ultimaVenta", "null")) } catch (e) { }

function renderLocales() {
  chips($("locales"), activeShops().map(s => s.id), () => local, v => { local = v; onLocal() }, shopName);
  onLocal(true);
}
function onLocal(quiet) {
  const may = isWholesale(local);
  $("prodwrap").hidden = may;
  if (may && cart.length && !quiet) { cart = []; renderCart(); sync() }
  renderPagos();
}
function renderPagos() {
  const vis = pagosVenta(isWholesale(local));
  if (!vis.includes(pago)) pago = vis[0];
  chips($("pagos"), vis, () => pago, v => { pago = v; calc(); pintaCli() }); calc(); pintaCli();
}
// El cliente se pide en el local mayorista y cuando se fía.
function pintaCli() {
  const fiar = pago === "Fiado";
  $("cliwrap").hidden = !(isWholesale(local) || fiar);
  $("cbus").placeholder = fiar ? "¿A quién le fiás?" : "Buscar o elegir cliente...";
  $("mnuevo").parentElement.hidden = fiar && !isWholesale(local); // para fiar alcanza con escribir el nombre
  const n = $("cbus").value.trim(), d = fiar && n ? saldos()[n] || 0 : 0;
  $("cdeuda").hidden = !(d > 0);
  if (d > 0) $("cdeuda").innerHTML = "Ya debe <b>" + fmt(d) + "</b>";
}
function calc() {
  const m = parseFloat($("monto").value) || 0, p = parseFloat($("paga").value) || 0;
  $("totv").textContent = fmt(m);
  $("cambio").hidden = !/efectivo/i.test(pago || "");
  const d = p - m, box = $("vv").parentElement, falta = p > 0 && d < 0;
  box.classList.toggle("falta", falta);
  $("vl").textContent = falta ? "Falta" : "Vuelto";
  $("vv").textContent = p > 0 ? fmt(Math.abs(d)) : "$0";
}
const lineTotal = l => l.unit === "kg" ? l.price * l.qty / 1000 : l.price * l.qty;
function sync() { $("monto").value = cart.length ? Math.round(cart.reduce((a, l) => a + lineTotal(l), 0) * 100) / 100 : ""; calc() }
// Stock: vacío (null) = no se controla. Se guarda en unidades o en kilos.
const hayStock = p => p && p.stock !== null && p.stock !== undefined;
const fmtStock = p => { const n = Math.round(num(p.stock) * 1000) / 1000; return n.toLocaleString("es-AR") + (p.unit === "kg" ? " kg" : " u") };
function addProd(p) {
  cart.push({ id: p.id, name: p.name, price: num(p.price), unit: p.unit, qty: p.unit === "kg" ? 250 : 1 }); $("busq").value = ""; renderResults(); renderCart(); sync();
  if (hayStock(p) && num(p.stock) <= 0) toast("Ojo: " + p.name + " figura sin stock");
}
// Descuenta (o devuelve) en la lista local lo mismo que descuenta la base al anotar o borrar una venta.
function moverStock(items, sgn) {
  (items || []).forEach(i => { const p = catalog.find(x => x.id === i.id); if (hayStock(p)) p.stock = num(p.stock) + sgn * (p.unit === "kg" ? i.qty / 1000 : i.qty) });
  renderCatalog(); calcAlertas();
}
function renderResults() {
  const q = $("busq").value.trim().toLowerCase(), box = $("res"); box.innerHTML = "";
  if (!q) return;
  const m = catalog.filter(p => p.name.toLowerCase().includes(q) || (p.code && p.code.includes(q))).slice(0, 8);
  if (!m.length) { box.innerHTML = '<div class="mu" style="margin-top:6px">Sin resultados</div>'; return }
  m.forEach(p => { const b = document.createElement("button"); b.type = "button"; b.className = "chip pick"; b.textContent = p.name + " · " + fmt(p.price) + (p.unit === "kg" ? " /kg" : "") + (hayStock(p) ? (num(p.stock) > 0 ? " · quedan " + fmtStock(p) : " · sin stock") : ""); if (hayStock(p) && num(p.stock) <= 0) b.classList.add("sin-stock"); b.onclick = () => addProd(p); box.appendChild(b) });
}
function enterBusq() {
  const v = $("busq").value.trim(); if (!v) return;
  const p = catalog.find(x => x.code && x.code === v); if (p) return addProd(p);
  const m = catalog.filter(x => x.name.toLowerCase().includes(v.toLowerCase()));
  if (m.length === 1) addProd(m[0]);
  else if (/^\d{6,}$/.test(v)) codigoNuevo(v);
}
function renderCart() {
  const box = $("cart"); box.innerHTML = "";
  cart.forEach((l, i) => {
    const d = document.createElement("div"); d.className = "cl";
    const n = document.createElement("span"); n.className = "cn"; n.textContent = l.name;
    const st = document.createElement("span"); st.className = "cs"; st.textContent = fmt(lineTotal(l));
    const q = document.createElement("input"); q.type = "number"; q.inputMode = "decimal"; q.value = l.qty; q.className = "cq"; q.setAttribute("aria-label", "Cantidad de " + l.name);
    q.addEventListener("wheel", () => q.blur());
    q.oninput = () => { l.qty = parseFloat(q.value) || 0; st.textContent = fmt(lineTotal(l)); sync() };
    const u = document.createElement("span"); u.className = "mu"; u.textContent = l.unit === "kg" ? "g" : "u";
    d.append(n, q, u, st, delBtn(() => { cart.splice(i, 1); renderCart(); sync() }, "Quitar"));
    box.appendChild(d);
  });
}
function chkFecha() { const d = isoF("vfecha"); $("vfnote").textContent = d && d !== hoy() ? "Ojo: esta venta se anota con fecha " + toAR(d) + ", no hoy." : "" }

async function anotarVenta() {
  const monto = parseFloat($("monto").value);
  if (!(monto > 0)) return say("msg", "Escribí el total a cobrar.", true);
  if (!local) return say("msg", "Elegí un local.", true);
  if (!puedeVender()) return say("msg", $("bloqueo").textContent, true);
  const pagaV = parseFloat($("paga").value) || 0, efectivo = /efectivo/i.test(pago);
  if (efectivo && pagaV > 0 && pagaV < monto) {
    const t = "El cliente paga " + fmt(pagaV) + " y el total es " + fmt(monto) + ": faltan " + fmt(monto - pagaV) + ". La venta no se anotó.";
    say("msg", t, true); aviso(t); return;
  }
  const may = isWholesale(local);
  if (may && !mcli) return say("msg", "Elegí un cliente de la lista.", true);
  const fiar = pago === "Fiado", aQuien = $("cbus").value.trim();
  if (fiar && !aQuien) { say("msg", "Escribí a quién le fiás.", true); $("cbus").focus(); return }
  $("enviar").disabled = true; $("imp").hidden = true;
  const row = { id: crypto.randomUUID(), business_id: biz.id, shop_id: local, day: isoF("vfecha") || hoy(), client_name: may ? mcli : fiar ? aQuien : "", payment: pago, amount: monto, paid_with: efectivo ? pagaV : 0, items: cart.map(l => ({ id: l.id, name: l.name, qty: l.qty, unit: l.unit, price: l.price })) };
  let { data, error } = navigator.onLine ? await sb.from("sales").insert(row).select().single() : { error: "sin internet" };
  // Sin internet la venta queda en el celular con su hora, y se sube después.
  const enCelu = !!error && sinRed(error);
  if (enCelu) { data = { ...row, created_at: new Date().toISOString() }; guardarPend([...pendientes(), data]); error = null }
  $("enviar").disabled = false;
  if (error) return say("msg", errMsg(error), true);
  say("msg", enCelu ? "✓ Venta guardada en el celular" : fiar ? "✓ Fiado anotado a " + aQuien : "✓ Venta anotada"); moverStock(data.items, -1);
  if (fiar) enCelu ? pintaFiado() : cargarFiado();
  last = data; $("imp").hidden = false;
  const turno = turnoCobro ? await turnoCobrado(turnoCobro, enCelu ? null : data.id) : null;
  const susc = suscCobro ? await suscCobrada(suscCobro, enCelu ? null : data.id) : null;
  ultima = { id: data.id, amount: monto, shop: shopName(local), payment: pago, at: Date.now(), items: data.items, turno, susc }; store.set("ultimaVenta", JSON.stringify(ultima)); pintaUndo();
  mcli = null; $("cbus").value = ""; $("cres").hidden = true; $("mdel").hidden = true; pintaCli();
  cart = []; renderCart(); $("monto").value = ""; $("paga").value = ""; calc();
}
function pintaUndo() {
  const b = $("undo");
  const fresh = ultima && (isMgr() || Date.now() - ultima.at < 15 * 60e3);
  if (!fresh) { b.hidden = true; return }
  b.hidden = false; b.textContent = "Eliminar la última venta (" + fmt(ultima.amount) + " · " + ultima.shop + ")";
}
async function deshacer() {
  if (!ultima) return;
  if (!await ask("¿Eliminar la última venta: " + fmt(ultima.amount) + " en " + ultima.shop + " (" + ultima.payment + ")?")) return;
  if (pendientes().some(x => x.id === ultima.id)) {
    guardarPend(pendientes().filter(x => x.id !== ultima.id)); say("msg", "Venta eliminada"); moverStock(ultima.items, 1); pintaFiado(); turnoSinCobrar(ultima.turno); suscSinCobrar(ultima.susc);
    ultima = null; last = null; store.del("ultimaVenta"); pintaUndo(); $("imp").hidden = true; return;
  }
  const { error, count } = await sb.from("sales").delete({ count: "exact" }).eq("id", ultima.id);
  if (error) return aviso(errMsg(error));
  if (count === 0) aviso("No se pudo eliminar: ya pasaron más de 15 minutos. Pedile al dueño que la borre desde Resumen.");
  else { say("msg", "Venta eliminada"); moverStock(ultima.items, 1); if (ultima.payment === "Fiado") cargarFiado(); turnoSinCobrar(ultima.turno); suscSinCobrar(ultima.susc) }
  ultima = null; last = null; store.del("ultimaVenta"); pintaUndo(); $("imp").hidden = true;
}

// Clientes mayoristas
function syncCli() { const v = $("cbus").value.trim(); mcli = clientes.some(c => c.name === v) ? v : null; $("mdel").hidden = !(mcli && isMgr()); if (biz) pintaCli() }
function listaBox(box, list, query, onPick) {
  box.innerHTML = "";
  const m = list.filter(c => c.name.toLowerCase().includes(query));
  if (!m.length) { box.innerHTML = '<div class="mu" style="padding:10px">Sin resultados</div>'; box.hidden = false; return }
  m.forEach(c => { const b = document.createElement("button"); b.type = "button"; b.textContent = c.name; b.onclick = () => onPick(c); box.appendChild(b) });
  box.hidden = false;
}
function listaClis(all) { listaBox($("cres"), clientes, all ? "" : $("cbus").value.trim().toLowerCase(), c => { $("cbus").value = c.name; $("cres").hidden = true; syncCli() }) }
function renderClientes() { syncCli(); if (!$("cres").hidden) listaClis(false) }

// ---------------------------------------------------------------
// Anotador: cosas para no olvidarse, al lado de la caja
// ---------------------------------------------------------------
async function cargarNotas() {
  const { data, error } = await sb.from("notas").select("*").eq("business_id", biz.id).order("created_at");
  if (error) return;
  notas = data || []; guardarCaja(); pintaNotas();
}
function pintaNotas() {
  $("notasCard").hidden = !(biz && biz.notas);
  if ($("notasCard").hidden) return;
  const box = $("nLista"); box.innerHTML = "";
  const orden = [...notas.filter(n => !n.hecha), ...notas.filter(n => n.hecha)];
  if (!orden.length) box.innerHTML = '<div class="mu">No hay nada anotado.</div>';
  orden.forEach(n => {
    const r = document.createElement("label"); r.className = "n-item" + (n.hecha ? " hecha" : "");
    const c = document.createElement("input"); c.type = "checkbox"; c.checked = n.hecha; c.setAttribute("aria-label", "Hecho: " + n.texto);
    c.onchange = async () => {
      n.hecha = c.checked; pintaNotas();
      const { error } = await sb.from("notas").update({ hecha: n.hecha }).eq("id", n.id);
      if (error) { n.hecha = !n.hecha; pintaNotas(); return say("nMsg", errMsg(error), true) }
      guardarCaja();
    };
    const t = document.createElement("span"); t.textContent = n.texto;
    r.append(c, t, delBtn(async e => {
      e.preventDefault();
      const { error } = await sb.from("notas").delete().eq("id", n.id);
      if (error) return say("nMsg", errMsg(error), true);
      notas = notas.filter(x => x.id !== n.id); guardarCaja(); pintaNotas();
    }, "Borrar"));
    box.appendChild(r);
  });
  $("nLimpiar").hidden = !notas.some(n => n.hecha);
}
async function anotarNota() {
  const texto = $("nNueva").value.trim(); if (!texto) return $("nNueva").focus();
  $("nAdd").disabled = true;
  const { data, error } = await sb.from("notas").insert({ business_id: biz.id, texto }).select().single();
  $("nAdd").disabled = false;
  if (error) return say("nMsg", errMsg(error), true);
  notas.push(data); $("nNueva").value = ""; guardarCaja(); pintaNotas(); $("nNueva").focus();
}
function wireNotas() {
  $("nAdd").onclick = anotarNota;
  $("nNueva").onkeydown = e => { if (e.key === "Enter") anotarNota() };
  $("nLimpiar").onclick = async () => {
    const ids = notas.filter(n => n.hecha).map(n => n.id);
    if (!await ask("¿Borrar " + plural(ids.length, "cosa") + " hecha" + (ids.length === 1 ? "" : "s") + "?")) return;
    for (const id of ids) { const { error } = await sb.from("notas").delete().eq("id", id); if (error) { say("nMsg", errMsg(error), true); break } }
    cargarNotas();
  };
  // Lo que anota otro celular aparece al volver a la app.
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && biz && biz.notas && navigator.onLine) cargarNotas() });
}

// ---------------------------------------------------------------
// Turnos: la agenda del día (peluquerías, barberías, estética...)
// ---------------------------------------------------------------
let turnos = [], tEdit = null, tEstado = "pendiente", turnoCobro = null, tPide = 0, tTimer = null, conocidos = null;
// Peluquería: lista de espera del día, el último lugar que se liberó, visitas de cada cliente y el filtro por barbero.
let espera = [], libre = null, visitas = null, tDesdeEspera = null, tFiltro = store.get("tFiltro", "");
// Horarios bloqueados (almuerzo, descanso...), cómo se ve la agenda y el cobro rápido de alguien que vino sin turno.
let bloqueos = [], tModo = store.get("tModo", "lista"), semana = null, tRapidoOn = false;
const isoDow = d => { const x = new Date(d + "T12:00:00").getDay(); return x === 0 ? 7 : x };
const bloqueosDe = day => bloqueos.filter(k => k.day === day || (!k.day && (k.dias || []).includes(isoDow(day)))).sort((a, b) => a.hora.localeCompare(b.hora));
const finDe = (hora, m) => { const f = aMin(hora) + num(m); return String(Math.floor(f / 60) % 24).padStart(2, "0") + ":" + String(f % 60).padStart(2, "0") };
const horarioBiz = () => Object.assign({ dias: [1, 2, 3, 4, 5, 6], desde: "09:00", hasta: "19:00", minutos: 30 }, biz.reservas_horario || {});
const ESTADOS = { pendiente: "Pendiente", atendido: "Atendido", no_vino: "No vino" };
const aMin = h => { const [a, b] = String(h).split(":").map(Number); return a * 60 + b };
const finTurno = t => { const f = aMin(t.hora) + num(t.minutos); return String(Math.floor(f / 60) % 24).padStart(2, "0") + ":" + String(f % 60).padStart(2, "0") };
const diaLargo = iso => { const t = new Date(iso + "T12:00:00").toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" }); return t.charAt(0).toUpperCase() + t.slice(1) };
function sumarDia(iso, n) { const d = new Date(iso + "T12:00:00"); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") }
const diaTurnos = () => isoF("tfecha") || hoy();
const cuandoTxt = day => day === hoy() ? "hoy" : day === sumarDia(hoy(), 1) ? "mañana" : "el " + diaLargo(day).toLowerCase();
const barbActivos = (loc) => barberos.filter(b => b.activo !== false && (!loc || !b.shop_id || b.shop_id === loc));
// Negocios con más de un local: cada turno y cada barbero es de un local (sin local = de todos).
const multiLocal = () => retailShops().length > 1;
let tLocFiltro = store.get("tLocFiltro", ""), tLoc = null;
const enLocal = (t, loc) => !loc || !t.shop_id || t.shop_id === loc;
const barbDe = nombre => nombre && barberos.find(b => b.nombre === nombre);
// Fidelización: el mismo cliente por su WhatsApp (los últimos 8 números) o, si no tiene, por el nombre.
const fide = () => (biz && biz.fidelidad && num(biz.fidelidad.visitas) >= 2) ? biz.fidelidad : null;
const claveCli = t => { const d = String(t.telefono || "").replace(/\D/g, ""); return d.length >= 8 ? "t" + d.slice(-8) : "n" + String(t.cliente || "").trim().toLowerCase() };

async function cargarTurnos() {
  const dia = diaTurnos(), n = ++tPide;
  const [r, e, k] = await Promise.all([
    sb.from("turnos").select("*").eq("business_id", biz.id).eq("day", dia).order("hora"),
    sb.from("espera").select("*").eq("business_id", biz.id).eq("day", dia).order("created_at"),
    sb.from("bloqueos").select("*").eq("business_id", biz.id),
    fide() && !visitas ? cargarVisitas() : null,
    planes.length ? leerSusc() : null,
    rescates ? null : cargarRescates()
  ]);
  if (n !== tPide) return; // mientras tanto se pidió otro día
  espera = (e && !e.error && e.data) || [];
  bloqueos = (k && !k.error && k.data) || [];
  if (libre && libre.day !== dia) libre = null;
  if (r.error) { turnos = []; pintaTurnos(sinRed(r.error) ? "Sin internet: la agenda se ve cuando vuelva la conexión." : errMsg(r.error)); return }
  turnos = r.data || []; pintaTurnos(); pintaEspera();
}
// Cada turno que saca un cliente es una reserva; recién cuando se cobra (tiene venta) cuenta como visita.
// Con eso se sabe cuándo le toca el regalo.
let reservas = {};
async function cargarVisitas() {
  const { data, error } = await sb.from("turnos").select("*").eq("business_id", biz.id).limit(20000);
  if (error) return;
  const m = {}, r = {};
  (data || []).sort((a, b) => (a.day + a.hora).localeCompare(b.day + b.hora)).forEach(t => {
    const k = claveCli(t); r[k] = (r[k] || 0) + 1;
    if (t.estado === "atendido" && (t.sale_id || t.suscripcion_id)) (m[k] = m[k] || []).push(t.id);
  });
  visitas = m; reservas = r;
}
const pagado = t => t.estado === "atendido" && !!(t.sale_id || t.suscripcion_id);
// Qué número de visita es este turno: si ya se cobró, su lugar en la lista; si no, la que sería al cobrarlo.
function numVisita(t) {
  if (!visitas) return 0;
  const l = visitas[claveCli(t)] || [], i = l.indexOf(t.id);
  return i >= 0 ? i + 1 : pagado(t) ? l.length : l.length + 1;
}
const pagas = t => visitas ? (visitas[claveCli(t)] || []).length : 0;
const tocaPremio = t => { const f = fide(); if (!f || t.estado === "no_vino" || (t.estado === "atendido" && !t.sale_id && !t.suscripcion_id)) return false; const v = numVisita(t); return v > 0 && v % num(f.visitas) === 0 };
// Cuando otro celular cambia la agenda.
function pedirTurnos() { clearTimeout(tTimer); visitas = null; tTimer = setTimeout(cargarTurnos, 300) }

function pill(txt, cls) { const p = document.createElement("span"); p.className = "pill" + (cls ? " " + cls : ""); p.textContent = txt; return p }
function pintaFiltro() {
  const lb = $("tLoc"), ls = retailShops();
  if (tLocFiltro && !ls.some(x => x.id === tLocFiltro)) tLocFiltro = "";
  lb.hidden = !multiLocal(); lb.innerHTML = "";
  if (multiLocal()) ["", ...ls.map(x => x.id)].forEach(v => {
    const n = turnos.filter(t => t.estado !== "no_vino" && enLocal(t, v)).length;
    const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (tLocFiltro === v ? " on" : ""); b.textContent = (v ? shopName(v) : "Todos los locales") + (n ? " · " + n : "");
    b.setAttribute("aria-pressed", String(tLocFiltro === v));
    b.onclick = () => { tLocFiltro = v; store.set("tLocFiltro", v); tFiltro = ""; pintaTurnos() }; lb.appendChild(b);
  });
  const box = $("tBarb"), l = barbActivos(multiLocal() ? tLocFiltro : "");
  box.hidden = l.length < 2; box.innerHTML = "";
  if (tFiltro && !l.some(b => b.nombre === tFiltro)) tFiltro = "";
  if (box.hidden) return;
  ["", ...l.map(b => b.nombre)].forEach(v => {
    const n = turnos.filter(t => t.estado !== "no_vino" && enLocal(t, multiLocal() ? tLocFiltro : "") && (!v || t.atiende === v)).length;
    const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (tFiltro === v ? " on" : ""); b.textContent = (v || "Todos") + (n ? " · " + n : "");
    b.setAttribute("aria-pressed", String(tFiltro === v));
    b.onclick = () => { tFiltro = v; store.set("tFiltro", v); pintaTurnos() }; box.appendChild(b);
  });
}
function pintaTurnos(err) {
  const box = $("tLista"), dia = diaTurnos(); box.innerHTML = "";
  pintaFiltro();
  const lista = turnos.filter(t => (!tFiltro || t.atiende === tFiltro) && enLocal(t, multiLocal() ? tLocFiltro : ""));
  const vivos = lista.filter(t => t.estado !== "no_vino"), at = lista.filter(t => t.estado === "atendido");
  const prev = vivos.reduce((a, t) => a + num(t.precio), 0);
  $("tRes").textContent = err || diaLargo(dia) + (dia === hoy() ? " (hoy)" : "") + (multiLocal() && tLocFiltro ? " · " + shopName(tLocFiltro) : "") + (tFiltro ? " · " + tFiltro : "") + (lista.length ? " · " + plural(vivos.length, "turno") + (at.length ? " · " + at.length + (at.length === 1 ? " atendido" : " atendidos") : "") + (prev ? " · previsto " + fmt(prev) : "") : "");
  $("tRes").classList.toggle("err", !!err);
  // El día del corte gratis, arriba de la agenda: a quién le toca el regalo.
  const regalos = fide() && visitas ? lista.filter(t => t.estado === "pendiente" && tocaPremio(t)) : [];
  $("tRegalo").hidden = !regalos.length;
  if (regalos.length) $("tRegalo").textContent = "🎁 " + (dia === hoy() ? "Hoy" : "Este día") + " le toca " + (fide().premio || "el regalo").replace(/^./, c => c.toLowerCase()) + " a " + regalos.map(t => t.cliente + " (" + t.hora + ")").join(", ") + ". No te olvides al cobrar.";
  pintaModo();
  const loc = multiLocal() ? tLocFiltro : "";
  const bl = bloqueosDe(dia).filter(k => (!tFiltro || !k.atiende || k.atiende === tFiltro) && enLocal(k, loc));
  $("tLista").hidden = tModo !== "lista"; $("tGrid").hidden = tModo === "lista";
  if (tModo === "prof") { pintaGrid(lista, bl); return }
  if (tModo === "semana") { pintaSemana(); return }
  if (!lista.length && !bl.length && !err) { box.innerHTML = '<div class="mu"></div>'; box.firstChild.textContent = tFiltro ? tFiltro + " no tiene turnos este día." : "No hay turnos para este día."; return }
  const f = fide(), items = [];
  bl.forEach(k => {
    const d = document.createElement("div"); d.className = "turno bloq";
    const h = document.createElement("div"); h.className = "t-h"; h.textContent = k.hora;
    const sm = document.createElement("small"); sm.textContent = "a " + finDe(k.hora, k.minutos); h.appendChild(sm);
    const info = document.createElement("div"); info.className = "t-i";
    const c = document.createElement("div"); c.className = "t-c"; c.textContent = "🚫 " + (k.motivo || "Bloqueado") + " ";
    c.appendChild(pill(k.atiende || "Todos", "off")); if (!k.day) { c.appendChild(document.createTextNode(" ")); c.appendChild(pill("Todas las semanas", "off")) }
    info.appendChild(c);
    const x = document.createElement("div"); x.className = "t-x"; x.appendChild(delBtn(() => borrarBloqueo(k), "Desbloquear"));
    d.append(h, info, x); items.push([k.hora, d]);
  });
  lista.forEach(t => {
    const d = document.createElement("div"); d.className = "turno " + t.estado;
    const h = document.createElement("div"); h.className = "t-h"; h.textContent = t.hora;
    const sm = document.createElement("small"); sm.textContent = "a " + finTurno(t); h.appendChild(sm);
    const info = document.createElement("div"); info.className = "t-i";
    const c = document.createElement("div"); c.className = "t-c"; c.textContent = t.cliente + " ";
    const pills = [];
    if (t.origen === "online") pills.push(pill("Online", "online"));
    if (t.serie) pills.push(pill("↻ Se repite", "serie"));
    if (t.de_espera) pills.push(pill("Rescatado", "gift"));
    if (t.estado !== "pendiente") pills.push(pill(t.estado === "atendido" ? "Atendido" : "No vino", t.estado === "no_vino" ? "no" : ""));
    else if (t.confirmado) pills.push(pill("✓ Confirmó", "ok"));
    else if (t.avisado) pills.push(pill("Recordado", "off"));
    const sus = t.estado === "pendiente" && suscDe(t);
    if (sus) pills.push(pill("Plan: " + queda(sus, estadoSusc(sus, t.day)), "ok"));
    else if (t.suscripcion_id) pills.push(pill("Con su plan", "ok"));
    if (f && visitas) {
      const k = claveCli(t), res = reservas[k] || 0;
      if (tocaPremio(t)) pills.push(pill("🎁 " + (pagado(t) ? "Visita " : "Al cobrar, visita ") + numVisita(t) + ": " + (f.premio || "regalo"), "gift"));
      else if (pagado(t)) pills.push(pill("Visita " + numVisita(t), "off"));
      else if (res > 1) pills.push(pill(plural(pagas(t), "visita") + " · " + plural(res, "reserva"), "off"));
    }
    pills.forEach(p => { c.appendChild(p); c.appendChild(document.createTextNode(" ")) });
    info.appendChild(c);
    const det = [multiLocal() && !tLocFiltro && t.shop_id && shops.some(x => x.id === t.shop_id) && shopName(t.shop_id), t.servicio, t.atiende && "con " + t.atiende, t.precio !== null && t.precio !== undefined && fmt(t.precio)].filter(Boolean).join(" · ");
    if (det) { const e = document.createElement("div"); e.className = "t-d"; e.textContent = det; info.appendChild(e) }
    if (t.nota) { const e = document.createElement("div"); e.className = "t-d"; e.textContent = "💬 " + t.nota; info.appendChild(e) }
    // Un turno online le cae al barbero sin que nadie le avise: un toque y le llega por WhatsApp.
    const wb = t.estado === "pendiente" && t.origen === "online" && waBarbero(t);
    if (wb) { const a = document.createElement("a"); a.className = "linkbtn t-avisar"; a.href = wb; a.target = "_blank"; a.rel = "noopener"; a.textContent = "Avisarle a " + t.atiende + " por WhatsApp"; info.appendChild(a) }
    const x = document.createElement("div"); x.className = "t-x";
    const ed = document.createElement("button"); ed.type = "button"; ed.className = "x"; ed.textContent = "✎"; ed.title = "Editar turno"; ed.setAttribute("aria-label", "Editar turno de " + t.cliente); ed.onclick = () => abrirTurno(t);
    x.append(ed, delBtn(() => borrarTurno(t), "Borrar turno"));
    d.append(h, info, x);
    if (t.estado === "pendiente") {
      const ac = document.createElement("div"); ac.className = "t-a";
      const btn = (txt, fn, on) => { const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (on ? " on" : " camb"); b.textContent = txt; b.onclick = fn; ac.appendChild(b) };
      if (sus) btn("Usar plan", () => usarPlan(t, sus), true);
      btn("Cobrar", () => cobrarTurno(t), !sus);
      const wa = waTurno(t); if (wa) btn("Recordar", () => { window.open(wa, "_blank", "noopener"); if (!t.avisado) marcarTurno(t, { avisado: true }) });
      if (t.avisado && !t.confirmado) btn("Confirmó", () => marcarTurno(t, { confirmado: true }));
      btn("No vino", () => estadoTurno(t, "no_vino"));
      d.appendChild(ac);
    }
    items.push([t.hora, d]);
  });
  items.sort((a, b) => a[0].localeCompare(b[0])).forEach(([, d]) => box.appendChild(d));
}
// Cómo se ve la agenda: la lista, una columna por profesional, o la semana de uno.
function pintaModo() {
  const box = $("tModo"), hay = barbActivos().length > 0; box.innerHTML = "";
  const modos = [["lista", "Lista"], ["prof", hay ? "Por profesional" : "Por hora"], ["semana", "Semana"]];
  if (!modos.some(([k]) => k === tModo)) tModo = "lista";
  modos.forEach(([k, txt]) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (tModo === k ? " on" : ""); b.textContent = txt; b.setAttribute("aria-pressed", String(tModo === k));
    b.onclick = () => { tModo = k; store.set("tModo", k); semana = null; pintaTurnos() }; box.appendChild(b);
  });
}
const G_COL = ["c1", "c2", "c3", "c4", "c5", "c6"];
const PXM = 1.5; // píxeles por minuto
// El rango de horas a mostrar: el horario del negocio, estirado si hay algo antes o después.
function rangoGrid(cosas) {
  const h = horarioBiz(); let ini = aMin(h.desde), fin = aMin(h.hasta);
  cosas.forEach(x => { ini = Math.min(ini, aMin(x.hora)); fin = Math.max(fin, aMin(x.hora) + num(x.minutos)) });
  return [Math.floor(ini / 60) * 60, Math.min(1440, Math.ceil(fin / 60) * 60)];
}
// Arma la grilla: columnas con su título, las horas a la izquierda, y en cada columna sus bloques.
function grilla(titulos, ini, fin, onHead) {
  const g = $("tGrid"); g.innerHTML = ""; g.style.setProperty("--cols", titulos.length);
  const head = document.createElement("div"); head.className = "g-head"; head.appendChild(document.createElement("span"));
  titulos.forEach((t, i) => { const e = document.createElement(onHead ? "button" : "span"); e.className = "g-tit"; e.textContent = t; if (onHead) { e.type = "button"; e.onclick = () => onHead(i) } head.appendChild(e) });
  const body = document.createElement("div"); body.className = "g-body"; body.style.height = (fin - ini) * PXM + "px";
  const horas = document.createElement("div"); horas.className = "g-horas";
  for (let m = ini; m < fin; m += 60) { const e = document.createElement("span"); e.style.top = (m - ini) * PXM + "px"; e.textContent = String(m / 60).padStart(2, "0") + ":00"; horas.appendChild(e) }
  body.appendChild(horas);
  const cols = titulos.map(() => { const c = document.createElement("div"); c.className = "g-col"; c.style.backgroundSize = "100% " + 60 * PXM + "px"; body.appendChild(c); return c });
  g.append(head, body); return cols;
}
function bloqueGrid(col, ini, hora, minutos, cls, txt, sub, onclick) {
  const e = document.createElement(onclick ? "button" : "div"); e.className = "g-t " + cls;
  e.style.top = (aMin(hora) - ini) * PXM + "px"; e.style.height = Math.max(num(minutos) * PXM - 2, 20) + "px";
  const b = document.createElement("b"); b.textContent = txt; e.appendChild(b);
  if (sub) { const s = document.createElement("small"); s.textContent = sub; e.appendChild(s) }
  if (onclick) { e.type = "button"; e.onclick = ev => { ev.stopPropagation(); onclick() } }
  col.appendChild(e); return e;
}
// Las horas en que un profesional no trabaja, sombreadas.
function sombraHorario(col, ini, fin, b, day) {
  const h = b && b.horario; if (!h) return;
  const s = (a, z) => { if (z <= a) return; const e = document.createElement("div"); e.className = "g-off"; e.style.top = (a - ini) * PXM + "px"; e.style.height = (z - a) * PXM + "px"; col.appendChild(e) };
  if (!(h.dias || []).includes(isoDow(day))) return s(ini, fin);
  s(ini, Math.min(fin, aMin(h.desde))); s(Math.max(ini, aMin(h.hasta)), fin);
}
// Tocar un lugar vacío de la grilla abre un turno nuevo a esa hora (y con ese profesional).
function clickVacio(col, ini, fn) {
  col.onclick = ev => { const r = col.getBoundingClientRect(), m = ini + Math.floor((ev.clientY - r.top) / PXM / 15) * 15; fn(String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0")) };
}
function textoTurno(t) { return [t.servicio, t.hora + "–" + finTurno(t)].filter(Boolean).join(" · ") }
function pintaGrid(lista, bl) {
  const dia = diaTurnos(), loc = multiLocal() ? tLocFiltro : "", bs = barbActivos(loc);
  let cols = tFiltro ? [tFiltro] : bs.map(b => b.nombre);
  if (!tFiltro && (!cols.length || lista.some(t => !cols.includes(t.atiende)))) cols.push("");
  const [ini, fin] = rangoGrid([...lista, ...bl]);
  const els = grilla(cols.map(c => c || (bs.length ? "Sin asignar" : "Turnos")), ini, fin);
  cols.forEach((c, i) => {
    const b = barbDe(c); sombraHorario(els[i], ini, fin, b, dia);
    clickVacio(els[i], ini, hora => { abrirTurno(null); $("thora").value = hora; if (c) { tAt = c; pintaAtiende() } });
    bl.filter(k => !k.atiende || k.atiende === c).forEach(k => bloqueGrid(els[i], ini, k.hora, k.minutos, "bloq", "🚫 " + (k.motivo || "Bloqueado"), k.hora + "–" + finDe(k.hora, k.minutos)));
    lista.filter(t => (cols.includes(t.atiende) ? t.atiende : "") === c).forEach(t =>
      bloqueGrid(els[i], ini, t.hora, t.minutos, G_COL[Math.max(0, bs.findIndex(x => x.nombre === c)) % G_COL.length] + " " + t.estado, t.cliente, textoTurno(t), () => abrirTurno(t)));
  });
}
// La semana de un profesional (o de todos, si no hay profesionales): de lunes a domingo.
async function pintaSemana() {
  const dia = diaTurnos(), lun = sumarDia(dia, 1 - isoDow(dia)), dias = [0, 1, 2, 3, 4, 5, 6].map(i => sumarDia(lun, i));
  const bs = barbActivos(multiLocal() ? tLocFiltro : ""), quien = tFiltro || (bs[0] || {}).nombre || "";
  const g = $("tGrid");
  if (!semana || semana.lun !== lun) {
    g.innerHTML = '<div class="mu">Cargando la semana…</div>';
    const { data, error } = await sb.from("turnos").select("*").eq("business_id", biz.id).gte("day", lun).lte("day", dias[6]);
    if (error) { g.innerHTML = '<div class="mu"></div>'; g.firstChild.textContent = sinRed(error) ? "Sin internet: la semana se ve cuando vuelva la conexión." : errMsg(error); return }
    semana = { lun, turnos: data || [] };
    if (tModo !== "semana") return;
  }
  const h = horarioBiz(), ver = dias.filter(d => (h.dias || []).includes(isoDow(d)) || semana.turnos.some(t => t.day === d));
  const de = d => semana.turnos.filter(t => t.day === d && t.estado !== "no_vino" && (!quien || t.atiende === quien) && enLocal(t, multiLocal() ? tLocFiltro : ""));
  const bl = d => bloqueosDe(d).filter(k => !k.atiende || !quien || k.atiende === quien);
  const [ini, fin] = rangoGrid(ver.flatMap(d => [...de(d), ...bl(d)]));
  const tit = ver.map(d => { const t = new Date(d + "T12:00:00").toLocaleDateString("es-AR", { weekday: "short", day: "numeric" }); return (d === hoy() ? "Hoy " : "") + t.replace(".", "") });
  const els = grilla(tit, ini, fin, i => { setF("tfecha", ver[i]); tModo = "prof"; store.set("tModo", "prof"); cargarTurnos() });
  $("tRes").textContent = "Semana del " + toAR(lun).slice(0, 5) + " al " + toAR(dias[6]).slice(0, 5) + (quien ? " · " + quien : "") + " · " + plural(ver.reduce((a, d) => a + de(d).length, 0), "turno");
  ver.forEach((d, i) => {
    sombraHorario(els[i], ini, fin, barbDe(quien), d);
    clickVacio(els[i], ini, hora => { abrirTurno(null); setF("tdia", d); $("thora").value = hora; if (quien) { tAt = quien; pintaAtiende() } });
    bl(d).forEach(k => bloqueGrid(els[i], ini, k.hora, k.minutos, "bloq", "🚫 " + (k.motivo || "Bloqueado"), ""));
    de(d).forEach(t => bloqueGrid(els[i], ini, t.hora, t.minutos, G_COL[Math.max(0, bs.findIndex(x => x.nombre === t.atiende)) % G_COL.length] + " " + t.estado, t.cliente, t.hora + (t.servicio ? " · " + t.servicio : ""), () => { setF("tfecha", d); abrirTurno(t) }));
  });
}

// ---- Bloquear horarios ----
let kQuien = "", kSemanas = false, kDiasSel = [];
const MOTIVOS = ["Almuerzo", "Descanso", "Trámite"];
function abrirBloqueo() {
  const dia = diaTurnos(), bs = barbActivos(multiLocal() ? tLocFiltro : "").map(b => b.nombre);
  kQuien = tFiltro || ""; kSemanas = false; kDiasSel = [isoDow(dia)];
  $("kMotivo").value = ""; $("kHora").value = "13:00"; $("kMsg").textContent = "";
  const d = $("kDur"); if (!d.options.length) [15, 30, 45, 60, 90, 120, 180, 240, 480].forEach(m => { const o = document.createElement("option"); o.value = String(m); o.textContent = durTxt(m); d.appendChild(o) });
  d.value = "60";
  chips($("kMotivos"), MOTIVOS, () => $("kMotivo").value, v => { $("kMotivo").value = v });
  $("kQuienWrap").hidden = !bs.length;
  chips($("kQuien"), ["", ...bs], () => kQuien, v => { kQuien = v }, v => v || "Todos");
  const rep = () => { chips($("kRep"), [false, true], () => kSemanas, v => { kSemanas = v; rep() }, v => v ? "Todas las semanas" : "Solo el " + diaLargo(dia).toLowerCase()); $("kDias").hidden = !kSemanas; pintaKDias() };
  rep();
  $("kForm").hidden = false; $("kForm").scrollIntoView({ behavior: "smooth", block: "start" });
}
function pintaKDias() {
  const box = $("kDias"); box.innerHTML = "";
  [1, 2, 3, 4, 5, 6, 7].forEach(v => { const c = document.createElement("button"); c.type = "button"; c.className = "chip" + (kDiasSel.includes(v) ? " on" : ""); c.textContent = DIAS_C[v];
    c.onclick = () => { kDiasSel = kDiasSel.includes(v) ? kDiasSel.filter(x => x !== v) : [...kDiasSel, v]; pintaKDias() }; box.appendChild(c) });
}
async function guardarBloqueo() {
  const dia = diaTurnos(), hora = $("kHora").value.slice(0, 5), minutos = parseInt($("kDur").value) || 60, motivo = $("kMotivo").value.trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return say("kMsg", "Elegí desde qué hora.", true);
  if (kSemanas && !kDiasSel.length) return say("kMsg", "Elegí al menos un día.", true);
  const row = { business_id: biz.id, atiende: kQuien, hora, minutos, motivo, shop_id: multiLocal() && tLocFiltro ? tLocFiltro : null };
  if (kSemanas) row.dias = [...kDiasSel].sort((a, b) => a - b); else row.day = dia;
  const ini = aMin(hora), fin = ini + minutos;
  const pisa = turnos.filter(t => t.estado === "pendiente" && (!kQuien || t.atiende === kQuien) && aMin(t.hora) < fin && ini < aMin(t.hora) + num(t.minutos));
  if (pisa.length && !await ask("En ese horario " + (pisa.length === 1 ? "está el turno de " : "están los turnos de ") + pisa.map(t => t.cliente + " (" + t.hora + ")").join(", ") + ". ¿Bloquear igual? Los turnos no se borran.")) return;
  $("kOk").disabled = true;
  const { error } = await sb.from("bloqueos").insert(row);
  $("kOk").disabled = false;
  if (error) return say("kMsg", /bloqueos/.test(error.message || "") ? "Para bloquear horarios, corré supabase/peluqueria.sql en Supabase." : errMsg(error), true);
  $("kForm").hidden = true; toast("Horario bloqueado: " + (motivo || "bloqueado") + ", " + hora + " a " + finDe(hora, minutos) + (kSemanas ? ", todas las semanas" : "")); semana = null; cargarTurnos();
}
async function borrarBloqueo(k) {
  if (!await ask("¿Desbloquear " + (k.motivo || "este horario") + " (" + k.hora + ")" + (k.day ? "" : "? Se desbloquea todas las semanas") + "?")) return;
  const { error } = await sb.from("bloqueos").delete().eq("id", k.id);
  if (error) return aviso(errMsg(error));
  toast("Horario desbloqueado"); semana = null; cargarTurnos();
}
// ---- Cobro rápido: alguien que viene sin turno. Se anota como turno atendido (cuenta para el profesional) y va a la caja.
function abrirRapido() {
  abrirTurno(null); tRapidoOn = true;
  const d = new Date(), m = Math.floor((d.getHours() * 60 + d.getMinutes()) / 5) * 5;
  setF("tdia", hoy()); $("thora").value = String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0");
  $("tFormTit").textContent = "Cobro rápido (sin turno)"; $("tcli").value = ""; $("tcli").placeholder = "Nombre (opcional)";
  $("trepWrap").hidden = true; $("tGuardar").textContent = "Cobrar";
}
function cerrarRapido() { tRapidoOn = false; $("tGuardar").textContent = "Guardar turno"; $("tcli").placeholder = "Nombre" }
async function marcarTurno(t, cambios) {
  Object.assign(t, cambios); pintaTurnos();
  const { error } = await sb.from("turnos").update(cambios).eq("id", t.id);
  if (error) { aviso(errMsg(error)); cargarTurnos() }
}
async function estadoTurno(t, estado) {
  const { error } = await sb.from("turnos").update({ estado }).eq("id", t.id);
  if (error) return aviso(errMsg(error));
  if (estado === "no_vino") seLibero(t);
  cargarTurnos();
}
async function borrarTurno(t) {
  if (!await ask("¿Borrar el turno de " + t.cliente + " (" + t.hora + ")?")) return;
  // Si se repite, ofrece borrar también los que siguen.
  let q = sb.from("turnos").delete().eq("id", t.id), msg = "Turno borrado";
  if (t.serie) {
    const { data } = await sb.from("turnos").select("id,day").eq("business_id", biz.id).eq("serie", t.serie).gt("day", t.day);
    const n = (data || []).length;
    if (n && await ask("Este turno se repite. ¿Borrar también " + (n === 1 ? "el próximo" : "los " + n + " próximos") + " de " + t.cliente + "? (Cancelar borra solo este)")) {
      q = sb.from("turnos").delete().eq("business_id", biz.id).eq("serie", t.serie).gte("day", t.day); msg = "Borrados " + (n + 1) + " turnos de " + t.cliente;
    }
  }
  const { error } = await q;
  if (error) return aviso(errMsg(error));
  toast(msg); if (t.estado === "pendiente") seLibero(t); cargarTurnos();
}
// Se liberó un lugar (borraron un turno o no vino): si hay gente en la lista de espera, avisa.
function seLibero(t) {
  if (t.day < hoy()) return;
  libre = { day: t.day, hora: t.hora, atiende: t.atiende || "", shop_id: t.shop_id || null };
}
// El país del negocio. Sin la columna en la base (o un negocio viejo), es Argentina.
const PAISES = { AR: "Argentina", UY: "Uruguay", ES: "España" };
const paisBiz = () => (biz && PAISES[biz.pais]) ? biz.pais : "AR";
// El país según la hora del celular, para un negocio nuevo.
function paisDelCelu() {
  let z = ""; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || "" } catch { }
  return z === "America/Montevideo" ? "UY" : /^(Europe\/Madrid|Atlantic\/Canary|Africa\/Ceuta)$/.test(z) ? "ES" : "AR";
}
// Número para wa.me con el código del país del negocio: 549 en Argentina, 598 en Uruguay, 34 en España.
// Si ya viene con el código (o con +), se respeta.
function waNumero(tel, pais = paisBiz()) {
  const crudo = String(tel || "").trim();
  let d = crudo.replace(/\D/g, "");
  if (d.length < 8) return null;
  if (crudo.startsWith("+")) return d.startsWith("54") && !d.startsWith("549") ? "549" + d.slice(2) : d;
  if (pais === "UY") return d.startsWith("598") && d.length >= 11 ? d : "598" + d.replace(/^0/, "");
  if (pais === "ES") return d.startsWith("34") && d.length === 11 ? d : "34" + d;
  if (d.startsWith("549")) return d;
  if (d.startsWith("54")) return "549" + d.slice(2);
  return "549" + d.replace(/^0/, "");
}
// Ejemplo de teléfono para el país del negocio.
const TEL_EJ = { AR: "Ej: 3329 412345, con característica, sin 0 ni 15", UY: "Ej: 099 123 456", ES: "Ej: 612 345 678" };
const waLink = (tel, txt) => { const d = waNumero(tel); return d ? "https://wa.me/" + d + "?text=" + encodeURIComponent(txt) : null };
// Link de WhatsApp con el recordatorio escrito: le pide que confirme o que avise para cambiarlo.
function waTurno(t) {
  const regalo = tocaPremio(t) ? ` 🎁 ¡Y esta vez te toca ${(fide().premio || "un regalo").replace(/^./, c => c.toLowerCase())} por ser cliente fiel!` : "";
  const txt = `¡Hola ${t.cliente}! Te recuerdo tu turno en ${biz.name} ${cuandoTxt(t.day)} a las ${t.hora}${t.servicio ? " (" + t.servicio + ")" : ""}${t.atiende ? " con " + t.atiende : ""}.${regalo} ¿Me confirmás que venís? Si no podés, avisame y lo pasamos a otro día. ¡Gracias!`;
  return waLink(t.telefono, txt);
}
// Aviso al barbero de que le agendaron un turno.
function waBarbero(t) {
  const b = barbDe(t.atiende); if (!b || !b.telefono) return null;
  const txt = `Hola ${b.nombre}, tenés un turno nuevo: ${t.cliente}, ${cuandoTxt(t.day)} a las ${t.hora}${t.servicio ? " (" + t.servicio + ")" : ""}.${t.nota ? " Comentario: " + t.nota + "." : ""}`;
  return waLink(b.telefono, txt);
}

// Elegir quién atiende: con barberos cargados, botones; si no, se escribe.
let tAt = "";
function pintaLocalTurno() {
  $("tLocWrap").hidden = !multiLocal();
  if (multiLocal()) chips($("tLocChips"), retailShops().map(x => x.id), () => tLoc, v => { tLoc = v; if (tAt && !barbActivos(tLoc).some(b => b.nombre === tAt)) tAt = ""; pintaAtiende() }, shopName);
}
function pintaAtiende() {
  const l = barbActivos(multiLocal() ? tLoc : "").map(b => b.nombre), box = $("tatChips"), conChips = l.length > 0 && (!tAt || l.includes(tAt));
  box.hidden = !conChips; $("tatiende").hidden = conChips;
  $("tatLbl").innerHTML = conChips ? "¿Con quién? <span class=\"opt\">(opcional)</span>" : "Atiende <span class=\"opt\">(opcional)</span>";
  $("tatiende").value = tAt;
  if (conChips) chips(box, ["", ...l], () => tAt, v => { tAt = v; $("tatiende").value = v }, v => v || "Sin asignar");
}
const defaultsTurno = { estado: "pendiente", origen: "local", serie: null, suscripcion_id: null, sale_id: null, avisado: false, confirmado: false };
async function abrirTurno(t, desde) {
  if (tRapidoOn) cerrarRapido();
  tEdit = t || null; tEstado = t ? t.estado : "pendiente"; tDesdeEspera = desde || null;
  $("ttel").placeholder = TEL_EJ[paisBiz()];
  $("tFormTit").textContent = t ? "Editar turno" : desde ? "Darle el turno a " + desde.cliente : "Nuevo turno";
  setF("tdia", t ? t.day : diaTurnos());
  // Un turno nuevo arranca cuando termina el último del día (o en el lugar que se liberó).
  const ult = turnos.filter(x => x.estado !== "no_vino" && (!tFiltro || x.atiende === tFiltro)).slice(-1)[0];
  $("thora").value = t ? t.hora : desde && libre ? libre.hora : ult ? finTurno(ult) : "09:00";
  $("tdur").value = String(t ? t.minutos : store.get("tDur", "30"));
  if (!$("tdur").value) $("tdur").value = "30";
  $("tcli").value = t ? t.cliente : desde ? desde.cliente : ""; $("ttel").value = t ? t.telefono : desde ? desde.telefono : ""; $("tserv").value = t ? t.servicio : "";
  $("tprecio").value = t && t.precio !== null ? num(t.precio) : "";
  const ls = retailShops();
  tLoc = (t && ls.some(x => x.id === t.shop_id) && t.shop_id) || (libre && desde && ls.some(x => x.id === libre.shop_id) && libre.shop_id) || (ls.some(x => x.id === tLocFiltro) && tLocFiltro) || (ls.some(x => x.id === local) && local) || (ls[0] || {}).id || null;
  pintaLocalTurno();
  tAt = t ? t.atiende : desde && libre ? libre.atiende : tFiltro; pintaAtiende();
  $("tnota").value = t ? t.nota : desde ? desde.nota || "" : "";
  $("trepWrap").hidden = !!t; $("trep").value = "0"; $("tveces").hidden = true;
  $("testWrap").hidden = !t;
  chips($("testado"), Object.keys(ESTADOS), () => tEstado, v => tEstado = v, v => ESTADOS[v]);
  const opts = (id, l) => { const dl = $(id); dl.innerHTML = ""; [...new Set(l.filter(Boolean))].forEach(v => { const o = document.createElement("option"); o.value = v; dl.appendChild(o) }) };
  opts("tservList", catalog.filter(p => p.unit !== "kg").map(p => p.name));
  pintaServChips(); $("tservTot").textContent = "";
  opts("tatList", [...barbActivos().map(b => b.nombre), ...members.map(m => m.display_name)]);
  $("tMsg").textContent = ""; $("tForm").hidden = false;
  $("tForm").scrollIntoView({ behavior: "smooth", block: "start" });
  if (!t && !desde) $("tcli").focus();
  // Clientes que ya vinieron, con su teléfono, para elegirlos de la lista.
  if (!conocidos) {
    const { data } = await sb.from("turnos").select("cliente,telefono,created_at").eq("business_id", biz.id).order("created_at", { ascending: false }).limit(500);
    conocidos = {}; (data || []).forEach(x => { if (!(x.cliente in conocidos) || (!conocidos[x.cliente] && x.telefono)) conocidos[x.cliente] = x.telefono });
  }
  opts("tcliList", Object.keys(conocidos));
}
async function guardarTurno() {
  const cliente = $("tcli").value.trim(), day = isoF("tdia"), hora = $("thora").value.slice(0, 5), minutos = parseInt($("tdur").value) || 30;
  const pr = $("tprecio").value.trim(), precio = pr === "" ? null : parseFloat(pr);
  if (!cliente && !tRapidoOn) { say("tMsg", "Escribí el nombre del cliente.", true); return $("tcli").focus() }
  if (!day) return say("tMsg", "Revisá la fecha.", true);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return say("tMsg", "Elegí la hora.", true);
  if (precio !== null && !(precio >= 0)) return say("tMsg", "El precio tiene que ser un número.", true);
  const row = { day, hora, minutos, cliente: cliente || "Sin turno", telefono: $("ttel").value.trim(), servicio: $("tserv").value.trim(), precio, atiende: $("tatiende").value.trim(), nota: $("tnota").value.trim() };
  if (multiLocal()) row.shop_id = tLoc;
  if (tDesdeEspera) row.de_espera = true;
  if (tEdit) { row.estado = tEstado; if (tEstado === "pendiente" && tEdit.suscripcion_id) row.suscripcion_id = null; if (tEstado !== tEdit.estado) visitas = null; if (tEstado === "no_vino" && tEdit.estado === "pendiente") seLibero(tEdit) }
  // Avisa si se pisa con otro turno de la misma persona que atiende.
  const ese = day === diaTurnos() ? { data: turnos } : await sb.from("turnos").select("*").eq("business_id", biz.id).eq("day", day);
  const ini = aMin(hora), fin = ini + minutos;
  const choca = (ese.data || []).find(x => (!tEdit || x.id !== tEdit.id) && x.estado !== "no_vino" && (x.atiende || "") === row.atiende && (!multiLocal() || row.atiende || enLocal(x, row.shop_id)) && aMin(x.hora) < fin && ini < aMin(x.hora) + num(x.minutos));
  const bq = day === diaTurnos() && !tRapidoOn && bloqueosDe(day).find(k => (!k.atiende || !row.atiende || k.atiende === row.atiende) && aMin(k.hora) < fin && ini < aMin(k.hora) + num(k.minutos));
  if (bq && !await ask(`Ese horario está bloqueado (${bq.motivo || "bloqueado"}, ${bq.hora} a ${finDe(bq.hora, bq.minutos)}${bq.atiende ? ", " + bq.atiende : ""}). ¿Guardarlo igual?`)) return;
  if (choca && !tRapidoOn && !await ask(`Se pisa con el turno de ${choca.cliente} (${choca.hora} a ${finTurno(choca)}${choca.atiende ? ", con " + choca.atiende : ""}). ¿Guardarlo igual?`)) return;
  // Turnos que se repiten: el mismo día y hora cada tantas semanas.
  const cada = tEdit ? 0 : parseInt($("trep").value) || 0, veces = cada ? parseInt($("tveces").value) || 6 : 1;
  let filas = { ...row, business_id: biz.id };
  if (cada) { const serie = crypto.randomUUID(); filas = Array.from({ length: veces }, (_, i) => ({ ...row, business_id: biz.id, day: sumarDia(day, 7 * cada * i), serie })) }
  if (tRapidoOn) filas.id = crypto.randomUUID();
  $("tGuardar").disabled = true;
  const { error } = tEdit ? await sb.from("turnos").update(row).eq("id", tEdit.id) : await sb.from("turnos").insert(filas);
  $("tGuardar").disabled = false;
  if (error) return say("tMsg", errMsg(error), true);
  store.set("tDur", String(minutos));
  if (conocidos && (!conocidos[cliente] || row.telefono)) conocidos[cliente] = row.telefono;
  visitas = null;
  // Si vino de la lista de espera, ya no está esperando.
  if (tDesdeEspera) { await sb.from("espera").delete().eq("id", tDesdeEspera.id); if (libre && libre.day === day && libre.hora === hora) libre = null; rescates = null }
  const nuevo = !tEdit, cambioBarbero = nuevo || tEdit.atiende !== row.atiende || tEdit.day !== day || tEdit.hora !== hora;
  $("tForm").hidden = true; semana = null;
  if (tRapidoOn) { const t = { ...defaultsTurno, ...filas }; cerrarRapido(); tEdit = null; turnos.push(t); cobrarTurno(t); return }
  const rescate = !!tDesdeEspera;
  toast(rescate ? "🎉 ¡Corte rescatado con la lista de espera!" : tEdit ? "Turno guardado" : cada ? `Turno anotado: ${cliente}, cada ${cada === 1 ? "semana" : cada + " semanas"} (${veces} turnos, hasta el ${toAR(sumarDia(day, 7 * cada * (veces - 1))).slice(0, 5)})` : "Turno anotado: " + cliente + ", " + toAR(day).slice(0, 5) + " a las " + hora);
  tEdit = null; tDesdeEspera = null; setF("tfecha", day); cargarTurnos(); window.scrollTo({ top: 0, behavior: "smooth" });
  // Le avisa al barbero que tiene un turno nuevo.
  const wb = cambioBarbero && waBarbero(row);
  if (wb && await ask("¿Le avisás a " + row.atiende + " por WhatsApp que tiene este turno?")) window.open(wb, "_blank", "noopener");
}

// Cortes rescatados con la lista de espera este mes: turnos que se le dieron a alguien que esperaba.
let rescates = null;
async function cargarRescates() {
  const ini = hoy().slice(0, 8) + "01", y = +ini.slice(0, 4), m = +ini.slice(5, 7);
  const finMes = m === 12 ? (y + 1) + "-01-01" : y + "-" + String(m + 1).padStart(2, "0") + "-01";
  const { data, error } = await sb.from("turnos").select("id,precio,estado,day").eq("business_id", biz.id).eq("de_espera", true).gte("day", ini);
  if (error) { rescates = { n: 0, plata: 0 }; return }
  const l = (data || []).filter(t => t.day < finMes && t.estado !== "no_vino");
  rescates = { n: l.length, plata: l.reduce((a, t) => a + num(t.precio), 0) };
}
function pintaRescate() {
  const r = rescates, el = $("eRescate");
  el.hidden = !r || !r.n;
  if (r && r.n) el.textContent = "🎉 Este mes rescataste " + (r.n === 1 ? "1 corte" : r.n + " cortes") + " con la lista de espera" + (r.plata ? " (" + fmt(r.plata) + ")" : "") + ".";
}
// Lista de espera del día
function pintaEspera() {
  pintaRescate();
  const dia = diaTurnos(), pasado = dia < hoy();
  $("eCard").hidden = !biz.turnos || (pasado && !espera.length);
  $("eCant").hidden = !espera.length; $("eCant").textContent = espera.length;
  const lib = libre && libre.day === dia && espera.length;
  $("eLibre").hidden = !lib;
  if (lib) $("eLibre").textContent = "Se liberó el lugar de las " + libre.hora + (libre.atiende ? " con " + libre.atiende : "") + ". Avisale a alguien de la lista.";
  const box = $("eLista"); box.innerHTML = "";
  if (!espera.length) { box.innerHTML = '<div class="mu">Nadie anotado para este día.</div>' }
  espera.forEach(e => {
    const d = document.createElement("div"); d.className = "espera";
    const c = document.createElement("div"); c.className = "t-c"; c.textContent = e.cliente + " ";
    if (e.origen === "online") { c.appendChild(pill("Online", "online")); c.appendChild(document.createTextNode(" ")) }
    if (e.avisado) c.appendChild(pill("Avisado", "off"));
    d.appendChild(c);
    const det = [e.telefono, e.nota].filter(Boolean).join(" · ");
    if (det) { const x = document.createElement("div"); x.className = "t-d"; x.textContent = det; d.appendChild(x) }
    const x = document.createElement("div"); x.className = "t-x";
    x.appendChild(delBtn(async () => {
      const { error } = await sb.from("espera").delete().eq("id", e.id);
      if (error) return aviso(errMsg(error));
      cargarTurnos();
    }, "Sacar de la lista")); d.appendChild(x);
    const ac = document.createElement("div"); ac.className = "t-a";
    const txt = libre && libre.day === dia
      ? `¡Hola ${e.cliente}! Se liberó un turno en ${biz.name} ${cuandoTxt(dia)} a las ${libre.hora}${libre.atiende ? " con " + libre.atiende : ""}. ¿Lo querés? Respondeme y te lo guardo.`
      : `¡Hola ${e.cliente}! Se liberó un lugar en ${biz.name} ${cuandoTxt(dia)}. ¿Querés venir? Respondeme y te paso el horario.`;
    const wa = waLink(e.telefono, txt);
    if (wa && !pasado) { const b = document.createElement("button"); b.type = "button"; b.className = "chip camb"; b.textContent = "Avisar por WhatsApp"; b.onclick = () => { window.open(wa, "_blank", "noopener"); if (!e.avisado) { e.avisado = true; pintaEspera(); sb.from("espera").update({ avisado: true }).eq("id", e.id).then(() => { }) } }; ac.appendChild(b) }
    if (!pasado) { const b = document.createElement("button"); b.type = "button"; b.className = "chip on"; b.textContent = "Darle el turno"; b.onclick = () => abrirTurno(null, e); ac.appendChild(b) }
    if (ac.children.length) d.appendChild(ac);
    box.appendChild(d);
  });
}
async function anotarEspera() {
  const cliente = $("eCli").value.trim(), telefono = $("eTel").value.trim();
  if (!cliente) { $("eCli").focus(); return say("eMsg", "Escribí el nombre.", true) }
  $("eAdd").disabled = true;
  const { error } = await sb.from("espera").insert({ business_id: biz.id, day: diaTurnos(), cliente, telefono });
  $("eAdd").disabled = false;
  if (error) return say("eMsg", errMsg(error), true);
  $("eCli").value = ""; $("eTel").value = ""; say("eMsg", "✓ Anotado en la lista de espera"); cargarTurnos();
}

// Varios servicios en un turno: se tocan los botones y quedan "Corte + Barba", con el precio sumado.
const servicios = () => catalog.filter(p => p.unit === "u" && (p.stock === null || p.stock === undefined));
const servDe = txt => String(txt || "").split(" + ").map(x => x.trim()).filter(Boolean);
function pintaServChips() {
  const box = $("tservChips"), l = servicios(); box.innerHTML = ""; box.hidden = !l.length;
  const elegidos = servDe($("tserv").value).map(x => x.toLowerCase());
  l.forEach(p => {
    const on = elegidos.includes(p.name.toLowerCase());
    const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (on ? " on" : ""); b.textContent = p.name; b.setAttribute("aria-pressed", String(on));
    b.onclick = () => {
      const act = servDe($("tserv").value), i = act.findIndex(x => x.toLowerCase() === p.name.toLowerCase());
      const nuevo = i >= 0 ? act.filter((_, j) => j !== i) : [...act, p.name];
      $("tserv").value = nuevo.join(" + "); precioServ(); pintaServChips();
    };
    box.appendChild(b);
  });
}
// El precio es la suma de los servicios que están en Productos.
function precioServ() {
  const ps = servDe($("tserv").value).map(n => catalog.find(x => x.name.toLowerCase() === n.toLowerCase()));
  if (ps.length && ps.every(Boolean)) $("tprecio").value = ps.reduce((a, p) => a + num(p.price), 0);
  else if (!ps.length) $("tprecio").value = "";
  $("tservTot").textContent = ps.length > 1 && ps.every(Boolean) ? ps.length + " servicios · total " + fmt(ps.reduce((a, p) => a + num(p.price), 0)) : "";
  // Con la duración cargada en los servicios, el turno dura la suma.
  if (ps.length && ps.every(Boolean) && ps.some(p => p.minutos)) {
    const paso = num((biz.reservas_horario || {}).minutos) || 30, m = ps.reduce((a, p) => a + (p.minutos || paso), 0), sel = $("tdur");
    if (![...sel.options].some(o => o.value === String(m))) { const o = document.createElement("option"); o.value = String(m); o.textContent = durTxt(m); sel.appendChild(o) }
    sel.value = String(m);
  }
}
// Cobrar un turno: lleva el servicio a Vender y, al anotar la venta, el turno queda atendido.
function cobrarTurno(t) {
  turnoCobro = t; suscCobro = null; $("tPropina").value = "";
  if (t.shop_id && activeShops().some(x => x.id === t.shop_id) && local !== t.shop_id) { local = t.shop_id; renderLocales(); onLocal(true) }
  goTab("venta");
  const ps = servDe(t.servicio).map(n => catalog.find(x => x.unit !== "kg" && x.name.toLowerCase() === n.toLowerCase()));
  const suma = ps.reduce((a, p) => a + (p ? num(p.price) : 0), 0);
  cart = [];
  if (ps.length && ps.every(Boolean) && !isWholesale(local) && (t.precio === null || num(t.precio) === suma)) ps.forEach(addProd);
  else { renderCart(); $("monto").value = t.precio !== null && t.precio !== undefined ? num(t.precio) : ""; calc() }
  pintaTurnoCobro();
  if (!$("monto").value) $("monto").focus();
}
function pintaTurnoCobro() {
  $("tCobro").hidden = !turnoCobro && !suscCobro;
  $("tPropWrap").hidden = !turnoCobro;
  if (turnoCobro) $("tPropTxt").textContent = "Propina" + (turnoCobro.atiende ? " para " + turnoCobro.atiende : "");
  if (suscCobro && !turnoCobro) $("tCobroTxt").textContent = "Cobrando la suscripción de " + suscCobro.cliente + " · " + suscCobro.plan_nombre;
  if (turnoCobro) $("tCobroTxt").textContent = "Cobrando el turno de " + turnoCobro.cliente + " · " + turnoCobro.hora + (turnoCobro.servicio ? " · " + turnoCobro.servicio : "") + (tocaPremio(turnoCobro) ? " · 🎁 Le toca: " + (fide().premio || "el regalo") : "");
}
async function turnoCobrado(t, saleId) {
  turnoCobro = null; pintaTurnoCobro();
  // La propina va aparte de la venta: es del profesional. Se guarda en el turno.
  const prop = Math.max(0, parseFloat($("tPropina").value) || 0); $("tPropina").value = "";
  let { error } = await sb.from("turnos").update(prop ? { estado: "atendido", sale_id: saleId, propina: prop } : { estado: "atendido", sale_id: saleId }).eq("id", t.id);
  if (error && prop && /propina/.test(error.message || "")) ({ error } = await sb.from("turnos").update({ estado: "atendido", sale_id: saleId }).eq("id", t.id));
  if (error) { aviso("La venta se anotó, pero el turno de " + t.cliente + " no se pudo marcar como atendido. Hacelo desde Turnos con Editar."); return null }
  visitas = null; toast("Turno de " + t.cliente + " atendido"); return t.id;
}
function turnoSinCobrar(id) {
  if (id) sb.from("turnos").update({ estado: "pendiente", sale_id: null }).eq("id", id).then(() => { visitas = null; if (tab === "turnos") cargarTurnos() });
}
function wireTurnos() {
  dateField("tfecha", "date", cargarTurnos);
  dateField("tdia", "date", () => { });
  $("tPrev").onclick = () => { setF("tfecha", sumarDia(diaTurnos(), -1)); cargarTurnos() };
  $("tNext").onclick = () => { setF("tfecha", sumarDia(diaTurnos(), 1)); cargarTurnos() };
  $("tNuevo").onclick = () => abrirTurno(null);
  $("tCancelar").onclick = () => { $("tForm").hidden = true; tEdit = null; tDesdeEspera = null; cerrarRapido() };
  $("tRapido").onclick = abrirRapido;
  $("tBloq").onclick = abrirBloqueo;
  $("kOk").onclick = guardarBloqueo;
  $("kCancelar").onclick = () => { $("kForm").hidden = true };
  $("tGuardar").onclick = guardarTurno;
  $("trep").onchange = () => { $("tveces").hidden = $("trep").value === "0" };
  $("eAdd").onclick = anotarEspera;
  $("tCobroNo").onclick = () => { turnoCobro = null; suscCobro = null; cart = []; renderCart(); sync(); pintaTurnoCobro() };
  // Al elegir un servicio que está en Productos, trae su precio; al elegir un cliente conocido, su teléfono.
  $("tserv").onchange = () => { const p = catalog.find(x => x.name.toLowerCase() === $("tserv").value.trim().toLowerCase()); if (p && $("tprecio").value === "") $("tprecio").value = num(p.price); pintaServChips() };
  $("tcli").onchange = () => { const tel = conocidos && conocidos[$("tcli").value.trim()]; if (tel && !$("ttel").value) $("ttel").value = tel };
}

// ---------------------------------------------------------------
// Peluquería en Ajustes: barberos, servicios típicos y clientes fieles
// ---------------------------------------------------------------
const TIPICOS = ["Corte de pelo", "Corte y barba", "Barba", "Tintura", "Platinado", "Cejas", "Lavado y peinado"];
function pintaPelu() {
  $("pelWrap").hidden = !biz.turnos;
  if (!biz.turnos) return;
  const box = $("bLista"); box.innerHTML = "";
  if (!barberos.length) box.innerHTML = '<div class="mu">Todavía no cargaste a nadie.</div>';
  barberos.forEach(b => {
    const r = document.createElement("div"); r.className = "item";
    const name = document.createElement("span"); name.className = "name"; name.textContent = b.nombre + " ";
    name.appendChild(pill(b.telefono ? "WhatsApp " + b.telefono : "Sin WhatsApp", b.telefono ? "" : "off"));
    if (multiLocal()) { name.appendChild(document.createTextNode(" ")); name.appendChild(pill(b.shop_id && shops.some(x => x.id === b.shop_id) ? shopName(b.shop_id) : "Todos los locales", "off")) }
    if (b.horario) { name.appendChild(document.createTextNode(" ")); name.appendChild(pill(horTxt(b.horario), "ok")) }
    const hor = document.createElement("button"); hor.type = "button"; hor.className = "chip camb"; hor.textContent = "Horario"; hor.onclick = () => abrirHorario(b);
    const tel = document.createElement("button"); tel.type = "button"; tel.className = "chip camb"; tel.textContent = "WhatsApp";
    tel.onclick = async () => { const v = await ask("WhatsApp de " + b.nombre + " (para avisarle de sus turnos)", "text", b.telefono); if (v !== null) updBarbero(b, { telefono: v.trim() }) };
    const loc = document.createElement("select"); loc.setAttribute("aria-label", "Local de " + b.nombre); loc.className = "b-loc";
    [["", "Todos los locales"], ...retailShops().map(x => [x.id, x.name])].forEach(([v, t]) => { const o = document.createElement("option"); o.value = v; o.textContent = t; loc.appendChild(o) });
    loc.value = b.shop_id || ""; loc.hidden = !multiLocal();
    loc.onchange = () => updBarbero(b, { shop_id: loc.value || null });
    r.append(name, hor, tel, loc, delBtn(async () => {
      if (!await ask("¿Sacar a " + b.nombre + "? Sus turnos quedan en la agenda.")) return;
      const { error } = await sb.from("barberos").delete().eq("id", b.id);
      if (error) return aviso(errMsg(error));
      toast(b.nombre + " ya no figura"); reloadRefs();
    }, "Sacar a " + b.nombre));
    box.appendChild(r);
  });
  $("bLocWrap").hidden = !multiLocal();
  const bl = $("bLocal"), antes = bl.value; bl.innerHTML = "";
  [["", "Todos los locales"], ...retailShops().map(x => [x.id, x.name])].forEach(([v, t]) => { const o = document.createElement("option"); o.value = v; o.textContent = t; bl.appendChild(o) });
  bl.value = [...bl.options].some(o => o.value === antes) ? antes : "";
  // Los servicios típicos que todavía no están en Productos.
  const tiene = new Set(catalog.map(p => p.name.trim().toLowerCase())), faltan = TIPICOS.filter(n => !tiene.has(n.toLowerCase()));
  const st = $("sTip"); st.innerHTML = "";
  if (!faltan.length) st.innerHTML = '<div class="mu">Ya tenés todos los servicios típicos cargados.</div>';
  faltan.forEach(n => {
    const r = document.createElement("div"); r.className = "s-row";
    const l = document.createElement("span"); l.textContent = n;
    const i = document.createElement("input"); i.type = "number"; i.inputMode = "decimal"; i.min = "0"; i.placeholder = "Precio"; i.dataset.nombre = n; i.setAttribute("aria-label", "Precio de " + n);
    r.append(l, i); st.appendChild(r);
  });
  // Cuánto dura cada servicio: la agenda y el link reservan ese tiempo.
  const sv = servicios(), sd = $("sDur"); sd.innerHTML = ""; $("sDurWrap").hidden = !sv.length;
  sv.forEach(p => {
    const r = document.createElement("div"); r.className = "s-row";
    const l = document.createElement("span"); l.textContent = p.name + " · " + fmt(p.price);
    const sel = document.createElement("select"); sel.setAttribute("aria-label", "Duración de " + p.name);
    [["", "Sin duración"], ...DURS.map(m => [String(m), durTxt(m)])].forEach(([v, t]) => { const o = document.createElement("option"); o.value = v; o.textContent = t; sel.appendChild(o) });
    sel.value = p.minutos ? String(p.minutos) : "";
    if (p.minutos && sel.value !== String(p.minutos)) { const o = document.createElement("option"); o.value = String(p.minutos); o.textContent = durTxt(p.minutos); sel.appendChild(o); sel.value = o.value }
    sel.onchange = async () => {
      const { error } = await sb.from("products").update({ minutos: sel.value ? parseInt(sel.value) : null }).eq("id", p.id);
      if (error) return aviso(/minutos/.test(error.message || "") ? "Para guardar la duración, corré supabase/peluqueria.sql en Supabase." : errMsg(error));
      p.minutos = sel.value ? parseInt(sel.value) : null; toast(p.name + ": " + (p.minutos ? durTxt(p.minutos) : "sin duración"));
    };
    r.append(l, sel); sd.appendChild(r);
  });
  const f = biz.fidelidad || {};
  $("fOn").checked = !!fide(); $("fVis").value = f.visitas || 10; $("fPremio").value = f.premio || "";
}
// El horario de cada profesional: qué días y de qué hora a qué hora atiende.
const DURS = [15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240];
const durTxt = m => m < 60 ? m + " min" : Math.floor(m / 60) + " h" + (m % 60 ? " " + (m % 60) : "");
const DIAS_C = ["", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
function horTxt(h) {
  const d = [...(h.dias || [])].sort((a, b) => a - b), seguidos = d.length > 2 && d.every((x, i) => !i || x === d[i - 1] + 1);
  return (seguidos ? DIAS_C[d[0]] + " a " + DIAS_C[d[d.length - 1]] : d.map(x => DIAS_C[x]).join(", ")) + " " + h.desde + "–" + h.hasta;
}
let bHor = null, bHorDias = [];
function abrirHorario(b) {
  bHor = b; const h = b.horario || Object.assign({ dias: [1, 2, 3, 4, 5, 6], desde: "09:00", hasta: "19:00" }, biz.reservas_horario || {});
  bHorDias = [...(h.dias || [])];
  $("bHorTit").textContent = "Horario de " + b.nombre;
  $("bHorDesde").value = h.desde; $("bHorHasta").value = h.hasta;
  const box = $("bHorDias"); box.innerHTML = "";
  [1, 2, 3, 4, 5, 6, 7].forEach(v => { const c = document.createElement("button"); c.type = "button"; c.className = "chip"; c.textContent = DIAS_C[v];
    c.onclick = () => { bHorDias = bHorDias.includes(v) ? bHorDias.filter(x => x !== v) : [...bHorDias, v]; pintaHorDias() }; box.appendChild(c) });
  pintaHorDias(); $("bHorMsg").textContent = ""; $("bHorNo").hidden = !b.horario;
  $("bHorWrap").hidden = false; $("bHorWrap").scrollIntoView({ behavior: "smooth", block: "nearest" });
}
function pintaHorDias() { [...$("bHorDias").children].forEach((c, i) => { const on = bHorDias.includes(i + 1); c.classList.toggle("on", on); c.setAttribute("aria-pressed", String(on)) }) }
async function guardarHorario(h) {
  if (h) {
    if (!h.dias.length) return say("bHorMsg", "Elegí al menos un día.", true);
    if (!/^\d{2}:\d{2}$/.test(h.desde) || !/^\d{2}:\d{2}$/.test(h.hasta) || aMin(h.hasta) <= aMin(h.desde)) return say("bHorMsg", "Revisá las horas: Hasta tiene que ser después de Desde.", true);
  }
  const { error } = await sb.from("barberos").update({ horario: h }).eq("id", bHor.id);
  if (error) return say("bHorMsg", /horario/.test(error.message || "") ? "Para guardar horarios, corré supabase/peluqueria.sql en Supabase." : errMsg(error), true);
  $("bHorWrap").hidden = true; toast(h ? "Horario de " + bHor.nombre + ": " + horTxt(h) : bHor.nombre + " atiende en el horario del negocio"); reloadRefs();
}
async function updBarbero(b, cambios) {
  const { error } = await sb.from("barberos").update(cambios).eq("id", b.id);
  if (error) return aviso(errMsg(error));
  toast("Guardado"); reloadRefs();
}
function wirePelu() {
  $("bAdd").onclick = async () => {
    const nombre = $("bNom").value.trim(), telefono = $("bTel").value.trim();
    if (!nombre) { $("bNom").focus(); return say("bMsg", "Escribí el nombre.", true) }
    if (barberos.some(b => b.nombre.toLowerCase() === nombre.toLowerCase())) return say("bMsg", "Ya hay alguien con ese nombre.", true);
    $("bAdd").disabled = true;
    const fila = { business_id: biz.id, nombre, telefono, position: barberos.length + 1 };
    if (multiLocal() && $("bLocal").value) fila.shop_id = $("bLocal").value;
    const { error } = await sb.from("barberos").insert(fila);
    $("bAdd").disabled = false;
    if (error) return say("bMsg", /duplicate|unique/i.test(error.message || "") ? "Ya hay alguien con ese nombre." : errMsg(error), true);
    $("bNom").value = ""; $("bTel").value = ""; say("bMsg", "✓ " + nombre + " agregado"); reloadRefs();
  };
  $("bHorOk").onclick = () => guardarHorario({ dias: [...bHorDias].sort((a, b) => a - b), desde: $("bHorDesde").value.slice(0, 5), hasta: $("bHorHasta").value.slice(0, 5) });
  $("bHorNo").onclick = () => guardarHorario(null);
  $("bHorX").onclick = () => { $("bHorWrap").hidden = true };
  $("sTipAdd").onclick = async () => {
    const filas = [...$("sTip").querySelectorAll("input")].map(i => ({ name: i.dataset.nombre, price: parseFloat(i.value) })).filter(x => x.price > 0);
    // El servicio propio: con nombre, necesita precio; y no puede repetir uno que ya está.
    const otro = $("sOtroNom").value.trim(), otroP = parseFloat($("sOtroPre").value);
    if (otro) {
      if (!(otroP > 0)) { $("sOtroPre").focus(); return say("sTipMsg", "Poné el precio de " + otro + ".", true) }
      if (catalog.some(p => p.name.trim().toLowerCase() === otro.toLowerCase()) || filas.some(x => x.name.toLowerCase() === otro.toLowerCase())) return say("sTipMsg", "Ya tenés un servicio que se llama " + otro + ".", true);
      filas.push({ name: otro, price: otroP });
    }
    if (!filas.length) return say("sTipMsg", "Poné el precio de al menos un servicio, o escribí el tuyo.", true);
    $("sTipAdd").disabled = true;
    const { error } = await sb.from("products").insert(filas.map(x => ({ business_id: biz.id, name: x.name, price: x.price, unit: "u", code: "", stock: null })));
    $("sTipAdd").disabled = false;
    if (error) return say("sTipMsg", errMsg(error), true);
    $("sOtroNom").value = ""; $("sOtroPre").value = "";
    say("sTipMsg", "✓ " + plural(filas.length, "servicio") + " agregado" + (filas.length === 1 ? "" : "s")); reloadRefs();
  };
  $("fGuardar").onclick = async () => {
    const visitasN = parseInt($("fVis").value), premio = $("fPremio").value.trim();
    if ($("fOn").checked && !(visitasN >= 2 && visitasN <= 50)) return say("fMsg", "Las visitas van de 2 a 50.", true);
    $("fGuardar").disabled = true;
    const { error } = await sb.from("businesses").update({ fidelidad: $("fOn").checked ? { visitas: visitasN, premio: premio || "Un corte gratis" } : null }).eq("id", biz.id);
    $("fGuardar").disabled = false;
    if (error) return say("fMsg", errMsg(error), true);
    visitas = null; say("fMsg", $("fOn").checked ? "✓ Guardado: en la agenda vas a ver la visita de cada cliente" : "✓ Guardado"); reloadRefs();
  };
}

// ---------------------------------------------------------------
// Turnos → Suscripciones y Sorteos (además de la agenda)
// ---------------------------------------------------------------
// ---------------------------------------------------------------
// Turnos → Equipo: cuánto factura cada profesional, su comisión, propinas, lo que se le pagó, y estadísticas del mes
// ---------------------------------------------------------------
let eqMes = hoy().slice(0, 7), eqDatos = null, eqPago = null;
const mesTxt = m => { const t = new Date(m + "-15T12:00:00").toLocaleDateString("es-AR", { month: "long", year: "numeric" }); return t.charAt(0).toUpperCase() + t.slice(1) };
const mesMas = (m, n) => { const d = new Date(m + "-15T12:00:00"); d.setMonth(d.getMonth() + n); return d.toISOString().slice(0, 7) };
const finMes = m => sumarDia(mesMas(m, 1) + "-01", -1);
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const vs = (a, b) => { if (!b) return ""; const d = Math.round(100 * (a - b) / b), cu = eqDatos && eqDatos.parcial ? "los mismos días del mes anterior" : "el mes anterior"; return d === 0 ? "igual que " + cu : (d > 0 ? "▲ " + d : "▼ " + -d) + "% vs " + cu };
async function cargarEquipo() {
  $("eqMes").textContent = mesTxt(eqMes); $("eqNext").disabled = eqMes >= hoy().slice(0, 7);
  $("eqRes").textContent = "Cargando…"; $("eqLista").innerHTML = ""; $("eqTotal").hidden = true;
  const ant = mesMas(eqMes, -1), n = eqMes;
  const [t, p, k] = await Promise.all([
    sb.from("turnos").select("*").eq("business_id", biz.id).lte("day", finMes(eqMes)).order("day").limit(20000),
    sb.from("pagos_equipo").select("*").eq("business_id", biz.id).gte("day", eqMes + "-01").lte("day", finMes(eqMes)),
    bloqueos.length ? null : sb.from("bloqueos").select("*").eq("business_id", biz.id)
  ]);
  if (n !== eqMes || tVista !== "equipo") return;
  if (k && !k.error) bloqueos = k.data || [];
  if (t.error) { $("eqRes").textContent = sinRed(t.error) ? "Sin internet: el rendimiento se ve cuando vuelva la conexión." : errMsg(t.error); return }
  const todos = t.data || [];
  // En el mes en curso se compara con los mismos días del mes anterior (del 1 al día de hoy), no con el mes entero.
  const corte = eqMes === hoy().slice(0, 7) ? ant + "-" + hoy().slice(8, 10) : "9999";
  eqDatos = { todos, mes: todos.filter(x => x.day.startsWith(eqMes)), ant: todos.filter(x => x.day.startsWith(ant) && x.day <= corte), parcial: corte !== "9999", pagos: (p && !p.error && p.data) || [], sinPagos: !!(p && p.error) };
  pintaEquipo();
}
function pintaEquipo() {
  const { mes, ant, pagos } = eqDatos, at = l => l.filter(x => x.estado === "atendido");
  const bs = barbActivos(), nombres = [...new Set([...bs.map(b => b.nombre), ...at(mes).map(x => x.atiende || "")])];
  const fila = (l, q) => { const a = at(l).filter(x => (x.atiende || "") === q); return { fact: a.reduce((s, x) => s + num(x.precio), 0), n: a.length, prop: a.reduce((s, x) => s + num(x.propina), 0), min: a.reduce((s, x) => s + num(x.minutos), 0) } };
  const filas = nombres.map(q => ({ q, b: barbDe(q), ...fila(mes, q), antes: fila(ant, q) })).filter(f => f.b || f.n).sort((a, b) => b.fact - a.fact);
  const max = Math.max(1, ...filas.map(f => f.fact)), box = $("eqLista"); box.innerHTML = "";
  const totF = filas.reduce((s, f) => s + f.fact, 0), totN = filas.reduce((s, f) => s + f.n, 0), totAnt = { fact: at(ant).reduce((s, x) => s + num(x.precio), 0) };
  $("eqRes").textContent = filas.length ? "Lo que facturó cada uno con los turnos atendidos del mes." : "Todavía no hay turnos atendidos este mes.";
  let aPagarTot = 0;
  filas.forEach(f => {
    const d = document.createElement("div"); d.className = "eq-fila";
    const top = document.createElement("div"); top.className = "eq-top";
    const nm = document.createElement("b"); nm.textContent = f.q || "Sin asignar"; const mt = document.createElement("b"); mt.textContent = fmt(f.fact);
    top.append(nm, mt);
    const barra = document.createElement("div"); barra.className = "barra"; const i = document.createElement("i"); i.style.width = Math.round(100 * f.fact / max) + "%"; barra.appendChild(i);
    const l1 = document.createElement("div"); l1.className = "mu";
    l1.textContent = [plural(f.n, "servicio") + " realizado" + (f.n === 1 ? "" : "s"), f.n && "ticket " + fmt(Math.round(f.fact / f.n)), vs(f.fact, f.antes.fact)].filter(Boolean).join(" · ");
    d.append(top, barra, l1);
    if (f.b) {
      const com = f.b.comision === null || f.b.comision === undefined ? null : num(f.b.comision), gan = com === null ? 0 : Math.round(f.fact * com / 100);
      const pag = pagos.filter(x => x.atiende === f.q).reduce((s, x) => s + num(x.monto), 0), debe = Math.max(0, gan + f.prop - pag); aPagarTot += debe;
      const l2 = document.createElement("div"); l2.className = "eq-plata";
      l2.textContent = [com === null ? "Sin comisión cargada" : "Comisión " + com + "%: " + fmt(gan), f.prop && "propinas " + fmt(f.prop), pag && "pagado " + fmt(pag), (com !== null || f.prop) && "a pagar " + fmt(debe)].filter(Boolean).join(" · ");
      const ac = document.createElement("div"); ac.className = "t-a";
      const btn = (txt, fn, on) => { const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (on ? " on" : " camb"); b.textContent = txt; b.onclick = fn; ac.appendChild(b) };
      btn(com === null ? "Poner comisión" : "Comisión " + com + "%", () => cambiarComision(f.b));
      if (!eqDatos.sinPagos && (com !== null || f.prop)) btn("Anotar pago", () => abrirPago(f.q, debe), debe > 0);
      d.append(l2, ac);
    }
    box.appendChild(d);
  });
  const tot = $("eqTotal"); tot.hidden = !filas.length;
  tot.innerHTML = '<div class="eq-top"><span>Facturación del equipo</span><b></b></div><div class="mu"></div>';
  tot.querySelector("b").textContent = fmt(totF);
  tot.querySelector(".mu").textContent = [plural(totN, "servicio"), vs(totF, totAnt.fact), aPagarTot && "a pagar al equipo " + fmt(aPagarTot)].filter(Boolean).join(" · ");
  pintaEstadisticas();
}
// Cuántos minutos se podían atender en el mes: días que abre, horario de cada uno, menos los bloqueos.
function minutosDisponibles(m) {
  const h = horarioBiz(), bs = barbActivos(), fin = finMes(m), gente = bs.length ? bs : [null];
  let tot = 0;
  for (let d = m + "-01"; d <= fin; d = sumarDia(d, 1)) {
    gente.forEach(b => {
      const hh = (b && b.horario) || h; if (!(hh.dias || []).includes(isoDow(d))) return;
      let min = (aMin(hh.hasta) - aMin(hh.desde)) * (b ? 1 : Math.max(1, num(h.lugares) || 1));
      bloqueosDe(d).filter(k => !k.atiende || (b && k.atiende === b.nombre)).forEach(k => { min -= num(k.minutos) });
      tot += Math.max(0, min);
    });
  }
  return tot;
}
function pintaEstadisticas() {
  const { todos, mes, ant } = eqDatos, at = l => l.filter(x => x.estado === "atendido"), vivos = l => l.filter(x => x.estado !== "no_vino");
  const fact = at(mes).reduce((s, x) => s + num(x.precio), 0), minAt = at(mes).reduce((s, x) => s + num(x.minutos), 0);
  const disp = minutosDisponibles(eqMes), reserv = vivos(mes).reduce((s, x) => s + num(x.minutos), 0);
  // Clientes nuevos: su primer turno (que no faltó) es de este mes. Vuelven: vinieron el mes anterior y tienen turno este mes.
  const primero = {}; vivos(todos).forEach(x => { const k = claveCli(x); if (!primero[k] || x.day < primero[k]) primero[k] = x.day });
  const delMes = new Set(vivos(mes).map(claveCli)), nuevos = [...delMes].filter(k => (primero[k] || "").startsWith(eqMes)).length;
  const antes = new Set(at(ant).map(claveCli)), vuelven = [...antes].filter(k => delMes.has(k)).length;
  const nuevosAnt = [...new Set(vivos(ant).map(claveCli))].filter(k => (primero[k] || "").startsWith(mesMas(eqMes, -1))).length;
  const kpis = [
    ["Ocupación de la agenda", disp ? pct(reserv, disp) + "%" : "—", disp ? Math.round(reserv / 60) + " h reservadas de " + Math.round(disp / 60) + " h" : "Cargá el horario en Ajustes"],
    ["No vinieron", pct(mes.filter(x => x.estado === "no_vino").length, mes.length) + "%", plural(mes.filter(x => x.estado === "no_vino").length, "turno") + " de " + mes.length],
    ["Clientes que vuelven", antes.size ? pct(vuelven, antes.size) + "%" : "—", antes.size ? vuelven + " de " + plural(antes.size, "cliente") + " del mes anterior" : "Sin datos del mes anterior"],
    ["Clientes nuevos", String(nuevos), vs(nuevos, nuevosAnt) || "primera vez en el negocio"],
    ["Por hora trabajada", minAt ? fmt(Math.round(fact / (minAt / 60))) : "—", minAt ? Math.round(minAt / 60) + " h atendidas" : ""],
    ["Facturación", fmt(fact), vs(fact, at(ant).reduce((s, x) => s + num(x.precio), 0)) || plural(at(mes).length, "servicio")]
  ];
  const kb = $("eqKpis"); kb.innerHTML = "";
  kpis.forEach(([t, v, sub]) => { const d = document.createElement("div"); d.className = "eq-kpi"; d.innerHTML = "<span></span><b></b><small></small>"; d.children[0].textContent = t; d.children[1].textContent = v; d.children[2].textContent = sub; kb.appendChild(d) });
  // Horarios con más turnos (por hora de inicio)
  const porHora = {}; vivos(mes).forEach(x => { const h = x.hora.slice(0, 2); porHora[h] = (porHora[h] || 0) + 1 });
  const hs = Object.entries(porHora).sort((a, b) => b[1] - a[1]).slice(0, 5), mx = Math.max(1, ...hs.map(x => x[1])), hb = $("eqHoras"); hb.innerHTML = "";
  if (!hs.length) hb.innerHTML = '<div class="mu">Todavía no hay turnos este mes.</div>';
  hs.forEach(([h, c]) => { const d = document.createElement("div"); d.className = "eq-barra"; d.innerHTML = '<span></span><div class="barra"><i></i></div><b></b>'; d.children[0].textContent = h + ":00"; d.querySelector("i").style.width = Math.round(100 * c / mx) + "%"; d.children[2].textContent = c; hb.appendChild(d) });
  // Por servicio: lo facturado (repartido según el precio de lista si eran varios) y cuánto deja por hora.
  const sv = {};
  at(mes).forEach(x => {
    const ns = servDe(x.servicio); if (!ns.length) return;
    const ps = ns.map(nm => catalog.find(p => p.name.toLowerCase() === nm.toLowerCase())), lista = ps.reduce((s, p) => s + (p ? num(p.price) : 0), 0);
    ns.forEach((nm, i) => { const parte = lista ? num(x.precio) * (ps[i] ? num(ps[i].price) : 0) / lista : num(x.precio) / ns.length; const o = sv[nm] = sv[nm] || { n: 0, plata: 0, min: 0 }; o.n++; o.plata += parte; o.min += num(x.minutos) / ns.length });
  });
  const sb2 = $("eqServ"); sb2.innerHTML = "";
  const top = Object.entries(sv).sort((a, b) => b[1].plata - a[1].plata).slice(0, 8);
  if (!top.length) sb2.innerHTML = '<div class="mu">Todavía no hay servicios atendidos este mes.</div>';
  top.forEach(([nm, o]) => { const d = document.createElement("div"); d.className = "eq-top"; d.innerHTML = "<span></span><b></b>"; d.children[0].textContent = nm + " · " + o.n + (o.min ? " · " + fmt(Math.round(o.plata / (o.min / 60))) + " por hora" : ""); d.children[1].textContent = fmt(Math.round(o.plata)); sb2.appendChild(d) });
}
async function cambiarComision(b) {
  const v = await ask("Comisión de " + b.nombre + " (% de lo que factura). Vacío = sin comisión.", "number", b.comision ?? "");
  if (v === null) return;
  const c = String(v).trim() === "" ? null : parseFloat(v);
  if (c !== null && !(c >= 0 && c <= 100)) return aviso("La comisión va de 0 a 100%.");
  const { error } = await sb.from("barberos").update({ comision: c }).eq("id", b.id);
  if (error) return aviso(/comision/.test(error.message || "") ? "Para guardar comisiones, corré supabase/peluqueria.sql en Supabase." : errMsg(error));
  b.comision = c; toast(c === null ? b.nombre + ": sin comisión" : "Comisión de " + b.nombre + ": " + c + "%"); pintaEquipo();
}
function abrirPago(quien, debe) {
  eqPago = quien; $("eqPagoTit").textContent = "Pagarle a " + quien;
  $("eqPagoTxt").textContent = debe > 0 ? "En " + mesTxt(eqMes).toLowerCase() + " se le debe " + fmt(debe) + " (comisión y propinas, menos lo ya pagado)." : "No se le debe nada este mes. Podés anotar un adelanto.";
  $("eqMonto").value = debe > 0 ? debe : ""; $("eqNota").value = ""; $("eqPagoMsg").textContent = "";
  $("eqPagoCard").hidden = false; $("eqPagoCard").scrollIntoView({ behavior: "smooth", block: "nearest" });
}
async function guardarPago() {
  const monto = parseFloat($("eqMonto").value);
  if (!(monto > 0)) return say("eqPagoMsg", "Poné cuánto le pagaste.", true);
  const day = eqMes === hoy().slice(0, 7) ? hoy() : finMes(eqMes);
  $("eqPagoOk").disabled = true;
  const { error } = await sb.from("pagos_equipo").insert({ business_id: biz.id, atiende: eqPago, day, monto, nota: $("eqNota").value.trim() });
  $("eqPagoOk").disabled = false;
  if (error) return say("eqPagoMsg", /pagos_equipo/.test(error.message || "") ? "Para anotar pagos, corré supabase/peluqueria.sql en Supabase." : errMsg(error), true);
  $("eqPagoCard").hidden = true; toast("Pago anotado: " + fmt(monto) + " a " + eqPago); cargarEquipo();
}
function wireEquipo() {
  $("eqPrev").onclick = () => { eqMes = mesMas(eqMes, -1); cargarEquipo() };
  $("eqNext").onclick = () => { if (eqMes < hoy().slice(0, 7)) { eqMes = mesMas(eqMes, 1); cargarEquipo() } };
  $("eqPagoOk").onclick = guardarPago;
  $("eqPagoNo").onclick = () => { $("eqPagoCard").hidden = true };
}

const VISTAS_T = { agenda: "Agenda", susc: "Suscripciones", sorteo: "Sorteos", equipo: "Equipo" };
let tVista = "agenda", suscs = [], usos = {}, suscCobro = null, sEdit = null, sPlan = null, sorteos = [], participantes = [];
function abrirVistaT() {
  if (!VISTAS_T[tVista] || (tVista === "equipo" && !isMgr())) tVista = "agenda";
  const box = $("tVista"); box.innerHTML = "";
  // El equipo (cuánto factura cada uno y cuánto se le paga) es solo para el dueño o el encargado.
  Object.entries(VISTAS_T).filter(([k]) => k !== "equipo" || isMgr()).forEach(([k, v]) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (tVista === k ? " on" : ""); b.textContent = v;
    b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(tVista === k));
    b.onclick = () => { tVista = k; abrirVistaT() }; box.appendChild(b);
  });
  $("vAgenda").hidden = tVista !== "agenda"; $("vSusc").hidden = tVista !== "susc"; $("vSorteo").hidden = tVista !== "sorteo"; $("vEquipo").hidden = tVista !== "equipo";
  if (tVista === "agenda") cargarTurnos(); else if (tVista === "susc") { sFiltro = null; sVer = 30; sAbierta = null; cargarSusc(true) } else if (tVista === "equipo") cargarEquipo(); else cargarSorteos();
}
const difDias = (a, b) => Math.round((new Date(b + "T12:00:00") - new Date(a + "T12:00:00")) / 864e5);
// Cuánto le queda a una suscripción en un día: días, cortes y si sigue vigente.
function estadoSusc(s, dia = hoy()) {
  const usados = usos[s.id] || 0, quedanC = s.cortes ? Math.max(0, s.cortes - usados) : null;
  const quedanD = Math.max(0, difDias(dia, s.hasta) + 1), total = difDias(s.desde, s.hasta) + 1;
  const activa = dia >= s.desde && dia <= s.hasta && (quedanC === null || quedanC > 0);
  return { usados, quedanC, quedanD, total, activa, vence: activa && (quedanD <= 5 || quedanC === 1) };
}
const suscDe = t => suscs.find(s => claveCli(s) === claveCli(t) && estadoSusc(s, t.day).activa);
const queda = (s, e) => (e.quedanC === null ? "cortes ilimitados" : e.quedanC === 1 ? "queda 1 corte" : "quedan " + e.quedanC + " cortes") + " · " + (e.quedanD === 1 ? "último día" : e.quedanD + " días");
// Las suscripciones vigentes o vencidas hace poco, y cuántos cortes se usaron de cada una.
async function leerSusc() {
  const { data, error } = await sb.from("suscripciones").select("*").eq("business_id", biz.id).gte("hasta", sumarDia(hoy(), -60)).order("hasta");
  if (error) { suscs = []; return error }
  suscs = data || []; usos = {};
  if (suscs.length) {
    // De a 100, para que la consulta no se haga enorme con cientos de suscriptos.
    const ids = suscs.map(s => s.id), partes = [];
    for (let i = 0; i < ids.length; i += 100) partes.push(sb.from("turnos").select("id,suscripcion_id").eq("business_id", biz.id).in("suscripcion_id", ids.slice(i, i + 100)));
    (await Promise.all(partes)).forEach(r => (r.data || []).forEach(t => { usos[t.suscripcion_id] = (usos[t.suscripcion_id] || 0) + 1 }));
  }
  return null;
}
async function cargarSusc(pintar) {
  const err = await leerSusc();
  if (pintar) pintaSusc(err);
}
// Filtro, búsqueda y cuántas se ven: con cientos de suscriptos, la lista es compacta y se abre cada una.
let sFiltro = null, sBusca = "", sVer = 30, sAbierta = null;
const S_FILTROS = [["vence", "Por vencer"], ["activa", "Activas"], ["cobrar", "Sin cobrar"], ["vencida", "Vencidas"], ["todas", "Todas"]];
function pintaSusc(err) {
  const box = $("sLista"); box.innerHTML = "";
  const act = planes.filter(p => p.activo !== false);
  $("sSinPlanes").hidden = !!act.length; $("sNueva").hidden = !act.length;
  if (err) { $("sRes").textContent = sinRed(err) ? "Sin internet: las suscripciones se ven cuando vuelva la conexión." : errMsg(err); $("sRes").classList.add("err"); $("sFiltros").hidden = $("sBuscaWrap").hidden = true; return }
  $("sRes").classList.remove("err"); $("sRes").textContent = "";
  const conE = suscs.map(s => ({ s, e: estadoSusc(s) })).sort((a, b) => (b.e.activa - a.e.activa) || a.s.hasta.localeCompare(b.s.hasta));
  const sinCobrar = x => !x.s.sale_id && num(x.s.precio) > 0;
  const de = { vence: x => x.e.vence, activa: x => x.e.activa, cobrar: sinCobrar, vencida: x => !x.e.activa, todas: () => true };
  const cuenta = Object.fromEntries(S_FILTROS.map(([k]) => [k, conE.filter(de[k]).length]));
  $("sFiltros").hidden = $("sBuscaWrap").hidden = !conE.length;
  if (!conE.length) { box.innerHTML = '<div class="mu">Todavía no hay suscripciones.</div>'; return }
  if (!sFiltro || (!cuenta[sFiltro] && !sBusca)) sFiltro = cuenta.vence ? "vence" : cuenta.activa ? "activa" : "todas";
  const fb = $("sFiltros"); fb.innerHTML = "";
  S_FILTROS.forEach(([k, txt]) => { if (!cuenta[k] && k !== "todas" && k !== "activa") return;
    const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (sFiltro === k ? " on" : "");
    b.textContent = txt + " (" + cuenta[k] + ")"; b.onclick = () => { sFiltro = k; sVer = 30; sBusca = $("sBusca").value = ""; pintaSusc() }; fb.appendChild(b) });
  const q = sBusca.trim().toLowerCase(), qd = q.replace(/\D/g, "");
  // Buscando, se busca en todas, no solo en el filtro elegido.
  const lista = conE.filter(x => q ? (x.s.cliente.toLowerCase().includes(q) || (qd.length >= 3 && String(x.s.telefono || "").replace(/\D/g, "").includes(qd))) : de[sFiltro](x));
  if (!lista.length) { box.innerHTML = '<div class="mu"></div>'; box.firstChild.textContent = q ? "Ningún suscripto se llama así." : "No hay suscripciones acá."; return }
  lista.slice(0, sVer).forEach(({ s, e }) => {
    const d = document.createElement("div"); d.className = "susc" + (e.vence ? " vence" : "") + (e.activa ? "" : " vencida") + (sAbierta === s.id ? " abierta" : "");
    const fila = document.createElement("button"); fila.type = "button"; fila.className = "s-fila"; fila.setAttribute("aria-expanded", sAbierta === s.id);
    const c = document.createElement("span"); c.className = "t-c"; c.textContent = s.cliente + " ";
    c.appendChild(pill(s.plan_nombre, e.activa ? "ok" : "off"));
    if (sinCobrar({ s })) { c.appendChild(document.createTextNode(" ")); c.appendChild(pill("Sin cobrar", "no")) }
    const r = document.createElement("span"); r.className = "s-queda";
    r.textContent = e.activa ? (e.quedanC === null ? "∞" : e.quedanC + (e.quedanC === 1 ? " corte" : " cortes")) + " · " + e.quedanD + " d" : "Vencida";
    fila.append(c, r);
    const barra = document.createElement("span"); barra.className = "barra"; const i = document.createElement("i");
    i.style.width = Math.round(100 * (s.cortes ? (e.quedanC || 0) / s.cortes : e.quedanD / e.total)) + "%"; barra.appendChild(i); fila.appendChild(barra);
    fila.onclick = () => { sAbierta = sAbierta === s.id ? null : s.id; pintaSusc() };
    d.appendChild(fila);
    const det = document.createElement("div"); det.className = "s-det"; det.hidden = sAbierta !== s.id;
    const l1 = document.createElement("div"); l1.className = "t-d";
    l1.textContent = e.activa ? (e.quedanC === null ? "C" + queda(s, e).slice(1) : "Le " + queda(s, e)) + " · vence el " + toAR(s.hasta).slice(0, 5) : "Vencida" + (s.hasta < hoy() ? " el " + toAR(s.hasta).slice(0, 5) : ": ya usó los " + s.cortes + " cortes");
    const l2 = document.createElement("div"); l2.className = "t-d";
    l2.textContent = (s.cortes ? e.usados + " de " + s.cortes + " cortes usados" : plural(e.usados, "corte") + " usado" + (e.usados === 1 ? "" : "s")) + " · " + fmt(s.precio) + (s.telefono ? " · " + s.telefono : "");
    det.append(l1, l2);
    const ac = document.createElement("div"); ac.className = "t-a";
    const btn = (txt, fn, on) => { const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (on ? " on" : " camb"); b.textContent = txt; b.onclick = fn; ac.appendChild(b) };
    if (sinCobrar({ s })) btn("Cobrar", () => cobrarSusc(s), true);
    const txt = e.activa
      ? `¡Hola ${s.cliente}! Te cuento cómo va tu plan ${s.plan_nombre} en ${biz.name}: te ${queda(s, e)} (vence el ${toAR(s.hasta).slice(0, 5)}). ¿Te reservo un turno?`
      : `¡Hola ${s.cliente}! Se terminó tu plan ${s.plan_nombre} en ${biz.name}. ¿Lo renovamos? Son ${fmt(s.precio)}.`;
    const wa = waLink(s.telefono, txt); if (wa) btn("WhatsApp", () => window.open(wa, "_blank", "noopener"));
    if (!e.activa || e.vence) btn("Renovar", () => abrirSusc(s), e.activa ? false : !sinCobrar({ s }));
    ac.appendChild(delBtn(async () => {
      if (!await ask("¿Borrar la suscripción de " + s.cliente + "? Los turnos que usó quedan en la agenda.")) return;
      const { error } = await sb.from("suscripciones").delete().eq("id", s.id);
      if (error) return aviso(errMsg(error));
      toast("Suscripción borrada"); cargarSusc(true);
    }, "Borrar suscripción"));
    det.appendChild(ac); d.appendChild(det); box.appendChild(d);
  });
  if (lista.length > sVer) {
    const m = document.createElement("button"); m.type = "button"; m.className = "linkbtn"; m.id = "sMas";
    m.textContent = "Ver " + Math.min(30, lista.length - sVer) + " más (quedan " + (lista.length - sVer) + ")";
    m.onclick = () => { sVer += 30; pintaSusc() }; box.appendChild(m);
  }
}
function abrirSusc(de) {
  const act = planes.filter(p => p.activo !== false);
  if (!act.length) return aviso("Primero armá un plan en Ajustes → Turnos → Planes para tus clientes.");
  sPlan = (de && act.find(p => p.id === de.plan_id)) || act[0];
  chips($("sPlanes"), act.map(p => p.id), () => sPlan.id, v => { sPlan = act.find(p => p.id === v); resumenSusc() }, v => { const p = act.find(x => x.id === v); return p.nombre + " · " + fmt(p.precio) });
  $("scli").value = de ? de.cliente : ""; $("stel").value = de ? de.telefono : ""; $("stel").placeholder = TEL_EJ[paisBiz()];
  // Al renovar, la nueva arranca cuando termina la anterior (o hoy, si ya venció).
  setF("sdesde", de && de.hasta >= hoy() ? sumarDia(de.hasta, 1) : hoy());
  $("sMsg").textContent = ""; $("sForm").hidden = false; resumenSusc();
  $("sForm").scrollIntoView({ behavior: "smooth", block: "start" });
  if (!de) $("scli").focus();
}
function resumenSusc() {
  const desde = isoF("sdesde") || hoy(), p = sPlan;
  if (!p) return;
  $("sResumen").textContent = p.nombre + ": " + fmt(p.precio) + ", del " + toAR(desde).slice(0, 5) + " al " + toAR(sumarDia(desde, p.dias - 1)).slice(0, 5) + " · " + (p.cortes ? plural(p.cortes, "corte") : "cortes ilimitados");
  $("sGuardar").textContent = num(p.precio) > 0 ? "Anotar y cobrar" : "Anotar";
}
async function guardarSusc() {
  const cliente = $("scli").value.trim(), telefono = $("stel").value.trim(), desde = isoF("sdesde"), p = sPlan;
  if (!p) return say("sMsg", "Elegí un plan.", true);
  if (!cliente) { $("scli").focus(); return say("sMsg", "Escribí el nombre del cliente.", true) }
  if (!desde) return say("sMsg", "Revisá la fecha.", true);
  $("sGuardar").disabled = true;
  const { data, error } = await sb.from("suscripciones").insert({ business_id: biz.id, plan_id: p.id, plan_nombre: p.nombre, cliente, telefono, desde, hasta: sumarDia(desde, p.dias - 1), cortes: p.cortes || null, precio: num(p.precio) }).select().single();
  $("sGuardar").disabled = false;
  if (error) return say("sMsg", errMsg(error), true);
  $("sForm").hidden = true; toast("Suscripción de " + cliente + " anotada");
  if (num(p.precio) > 0) cobrarSusc(data); else cargarSusc(true);
}
// Cobrar una suscripción: lleva el precio a la caja y, al anotar la venta, queda cobrada.
function cobrarSusc(s) {
  turnoCobro = null; suscCobro = s; goTab("venta");
  cart = []; renderCart(); $("monto").value = num(s.precio); calc(); pintaTurnoCobro();
}
async function suscCobrada(s, saleId) {
  suscCobro = null; pintaTurnoCobro();
  if (!saleId) return null;
  const { error } = await sb.from("suscripciones").update({ sale_id: saleId }).eq("id", s.id);
  if (error) { aviso("La venta se anotó, pero la suscripción de " + s.cliente + " no quedó marcada como cobrada."); return null }
  toast("Suscripción de " + s.cliente + " cobrada"); return s.id;
}
function suscSinCobrar(id) { if (id) sb.from("suscripciones").update({ sale_id: null }).eq("id", id).then(() => { }) }
// Usar el plan en un turno: queda atendido y cuenta un corte.
async function usarPlan(t, s) {
  const { error } = await sb.from("turnos").update({ estado: "atendido", suscripcion_id: s.id }).eq("id", t.id);
  if (error) return aviso(errMsg(error));
  usos[s.id] = (usos[s.id] || 0) + 1; visitas = null;
  const e = estadoSusc(s, t.day);
  toast(t.cliente + " usó su plan: " + (e.quedanC === null ? "cortes ilimitados" : e.quedanC === 0 ? "ya no le quedan cortes" : e.quedanC === 1 ? "le queda 1 corte" : "le quedan " + e.quedanC + " cortes"));
  cargarTurnos();
}

// Sorteos
async function cargarSorteos() {
  const { data, error } = await sb.from("sorteos").select("*").eq("business_id", biz.id).order("created_at", { ascending: false });
  const box = $("soLista");
  if (error) { box.innerHTML = '<div class="mu err"></div>'; box.firstChild.textContent = sinRed(error) ? "Sin internet: los sorteos se ven cuando vuelva la conexión." : errMsg(error); return }
  sorteos = data || [];
  const r = sorteos.length ? await sb.from("sorteo_participantes").select("*").eq("business_id", biz.id).in("sorteo_id", sorteos.map(s => s.id)).order("created_at") : { data: [] };
  participantes = r.data || [];
  pintaSorteos();
}
function pintaSorteos() {
  const box = $("soLista"); box.innerHTML = "";
  if (!sorteos.length) { box.innerHTML = '<div class="mu">Todavía no hiciste sorteos.</div>'; return }
  sorteos.forEach(so => {
    const ps = participantes.filter(p => p.sorteo_id === so.id);
    const d = document.createElement("div"); d.className = "susc sorteo";
    const c = document.createElement("div"); c.className = "t-c"; c.textContent = so.titulo + " ";
    c.appendChild(pill(so.ganador ? "Sorteado" : plural(ps.length, "participante"), so.ganador ? "off" : "ok")); d.appendChild(c);
    if (so.premio) { const p = document.createElement("div"); p.className = "t-d"; p.textContent = "Premio: " + so.premio; d.appendChild(p) }
    const x = document.createElement("div"); x.className = "t-x";
    x.appendChild(delBtn(async () => {
      if (!await ask("¿Borrar el sorteo " + so.titulo + "?")) return;
      const { error } = await sb.from("sorteos").delete().eq("id", so.id);
      if (error) return aviso(errMsg(error));
      cargarSorteos();
    }, "Borrar sorteo")); d.appendChild(x);
    const ac = document.createElement("div"); ac.className = "t-a";
    const btn = (txt, fn, on) => { const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (on ? " on" : " camb"); b.textContent = txt; b.onclick = fn; ac.appendChild(b); return b };
    if (so.ganador) {
      const g = document.createElement("div"); g.className = "t-c"; g.style.marginTop = "8px"; g.textContent = "🏆 Ganó " + so.ganador; d.appendChild(g);
      const wa = waLink(so.ganador_tel, `¡Hola ${so.ganador}! Ganaste el ${so.titulo} de ${biz.name}${so.premio ? ": " + so.premio : ""}. ¡Felicitaciones! Pasá a retirarlo cuando quieras.`);
      if (wa) btn("Avisarle por WhatsApp", () => window.open(wa, "_blank", "noopener"), true);
    } else {
      if (ps.length) { const l = document.createElement("div"); l.className = "t-d"; l.textContent = ps.map(p => p.cliente).join(", "); d.appendChild(l) }
      const f = document.createElement("div"); f.className = "t-2"; f.style.marginTop = "8px";
      const n = document.createElement("input"); n.maxLength = 80; n.placeholder = "Nombre"; n.setAttribute("aria-label", "Nombre del participante");
      const t = document.createElement("input"); t.type = "tel"; t.inputMode = "tel"; t.maxLength = 30; t.placeholder = "WhatsApp"; t.setAttribute("aria-label", "WhatsApp del participante");
      f.append(n, t); d.appendChild(f);
      btn("+ Anotar", async () => {
        const cliente = n.value.trim(); if (!cliente) return n.focus();
        if (ps.some(p => claveCli(p) === claveCli({ cliente, telefono: t.value }))) return aviso(cliente + " ya está anotado.");
        const { error } = await sb.from("sorteo_participantes").insert({ sorteo_id: so.id, business_id: biz.id, cliente, telefono: t.value.trim() });
        if (error) return aviso(errMsg(error));
        cargarSorteos();
      });
      btn("Sumar clientes del mes", () => sumarDelMes(so, ps));
      if (ps.length >= 2) btn("Sortear", () => sortear(so, ps), true);
    }
    d.appendChild(ac); box.appendChild(d);
  });
}
// Suma a los clientes atendidos en los últimos 30 días que todavía no están anotados.
async function sumarDelMes(so, ps) {
  const { data, error } = await sb.from("turnos").select("cliente,telefono,day,estado").eq("business_id", biz.id).eq("estado", "atendido").gte("day", sumarDia(hoy(), -30));
  if (error) return aviso(errMsg(error));
  const ya = new Set(ps.map(claveCli)), nuevos = [];
  (data || []).forEach(t => { const k = claveCli(t); if (!ya.has(k)) { ya.add(k); nuevos.push({ sorteo_id: so.id, business_id: biz.id, cliente: t.cliente, telefono: t.telefono || "" }) } });
  if (!nuevos.length) return aviso("No hay clientes nuevos del último mes para sumar.");
  const r = await sb.from("sorteo_participantes").insert(nuevos);
  if (r.error) return aviso(errMsg(r.error));
  toast("Se sumaron " + plural(nuevos.length, "cliente")); cargarSorteos();
}
async function sortear(so, ps) {
  if (!await ask("¿Sortear " + (so.premio || so.titulo) + " entre " + ps.length + " participantes?")) return;
  const r = new Uint32Array(1); crypto.getRandomValues(r);
  const g = ps[r[0] % ps.length];
  const { error } = await sb.from("sorteos").update({ ganador: g.cliente, ganador_tel: g.telefono || "", sorteado_at: new Date().toISOString() }).eq("id", so.id);
  if (error) return aviso(errMsg(error));
  await cargarSorteos(); aviso("🎉 ¡Ganó " + g.cliente + "!");
}
async function nuevoSorteo() {
  const titulo = $("soTit").value.trim(), premio = $("soPremio").value.trim();
  if (!titulo) { $("soTit").focus(); return say("soMsg", "Ponele un nombre al sorteo.", true) }
  const { error } = await sb.from("sorteos").insert({ business_id: biz.id, titulo, premio });
  if (error) return say("soMsg", errMsg(error), true);
  $("soTit").value = ""; $("soPremio").value = ""; say("soMsg", "✓ Sorteo creado: anotá a los que participan"); cargarSorteos();
}

// Ajustes: planes para clientes y tienda online
function pintaPlanes() {
  $("plWrap").hidden = !biz.turnos;
  if (!biz.turnos) return;
  const box = $("plLista"); box.innerHTML = "";
  if (!planes.length) box.innerHTML = '<div class="mu">Todavía no armaste planes.</div>';
  planes.forEach(p => {
    const r = document.createElement("div"); r.className = "item";
    const name = document.createElement("span"); name.className = "name"; name.textContent = p.nombre + " ";
    name.appendChild(pill(fmt(p.precio) + " · " + p.dias + " días · " + (p.cortes ? plural(p.cortes, "corte") : "ilimitado"), p.activo === false ? "off" : ""));
    const tog = document.createElement("button"); tog.type = "button"; tog.className = "chip camb"; tog.textContent = p.activo === false ? "Activar" : "Pausar";
    tog.onclick = async () => { const { error } = await sb.from("planes").update({ activo: p.activo === false }).eq("id", p.id); if (error) return aviso(errMsg(error)); reloadRefs() };
    r.append(name, tog, delBtn(async () => {
      if (!await ask("¿Borrar el plan " + p.nombre + "? Las suscripciones que ya vendiste siguen igual.")) return;
      const { error } = await sb.from("planes").delete().eq("id", p.id);
      if (error) return aviso(errMsg(error));
      reloadRefs();
    }, "Borrar plan"));
    box.appendChild(r);
  });
  // Tienda
  $("tiOn").checked = !!biz.tienda; $("tiWa").value = biz.tienda_whatsapp || ""; $("tiWa").placeholder = TEL_EJ[paisBiz()];
  const tp = $("tiProds"); tp.innerHTML = "";
  if (!catalog.length) tp.innerHTML = '<div class="mu">Cargá tus productos en Productos (por ejemplo: remeras, perfumes, ceras).</div>';
  catalog.forEach(p => {
    const l = document.createElement("label"); const c = document.createElement("input"); c.type = "checkbox"; c.checked = !!p.en_tienda; c.dataset.id = p.id;
    const s = document.createElement("small"); s.textContent = fmt(p.price) + (p.stock !== null && p.stock !== undefined ? " · " + fmtStock(p) : "");
    l.append(c, document.createTextNode(p.name), s); tp.appendChild(l);
  });
  const ok = !!(biz.tienda && biz.reservas_slug);
  $("tiLink").hidden = !ok;
  if (ok) {
    const url = new URL("../tienda/?n=" + biz.reservas_slug, location.href).href;
    $("tiUrl").textContent = url.replace(/^https?:\/\//, ""); $("tiAbrir").href = url;
    $("tiCompartir").href = "https://wa.me/?text=" + encodeURIComponent("Mirá lo que vendemos en " + biz.name + " y pedí desde acá: " + url);
  }
}
function wireClientes() {
  $("sNueva").onclick = () => abrirSusc(null);
  $("sBusca").oninput = () => { sBusca = $("sBusca").value; sVer = 30; pintaSusc() };
  $("sCancelar").onclick = () => { $("sForm").hidden = true };
  $("sGuardar").onclick = guardarSusc;
  dateField("sdesde", "date", resumenSusc);
  $("scli").onchange = () => { const tel = conocidos && conocidos[$("scli").value.trim()]; if (tel && !$("stel").value) $("stel").value = tel };
  $("soAdd").onclick = nuevoSorteo;
  $("plAdd").onclick = async () => {
    const nombre = $("plNom").value.trim(), precio = parseFloat($("plPrecio").value), dias = parseInt($("plDias").value), co = $("plCortes").value.trim(), cortes = co === "" ? null : parseInt(co);
    if (!nombre) { $("plNom").focus(); return say("plMsg", "Ponele un nombre al plan.", true) }
    if (!(precio >= 0)) return say("plMsg", "Escribí el precio.", true);
    if (!(dias >= 1 && dias <= 366)) return say("plMsg", "Los días van de 1 a 366.", true);
    if (cortes !== null && !(cortes >= 1 && cortes <= 100)) return say("plMsg", "Los cortes van de 1 a 100, o dejalo vacío para ilimitados.", true);
    const { error } = await sb.from("planes").insert({ business_id: biz.id, nombre, precio, dias, cortes });
    if (error) return say("plMsg", errMsg(error), true);
    $("plNom").value = ""; $("plPrecio").value = ""; $("plCortes").value = ""; say("plMsg", "✓ Plan agregado"); reloadRefs();
  };
  $("tiGuardar").onclick = async () => {
    const on = $("tiOn").checked, wa = $("tiWa").value.trim();
    if (on && wa.replace(/\D/g, "").length < 8) { $("tiWa").focus(); return say("tiMsg", "Escribí el WhatsApp donde te llegan los pedidos.", true) }
    const marcados = [...$("tiProds").querySelectorAll("input")];
    const si = marcados.filter(c => c.checked).map(c => c.dataset.id), no = marcados.filter(c => !c.checked).map(c => c.dataset.id);
    if (on && !si.length) return say("tiMsg", "Elegí al menos un producto para la tienda.", true);
    const cambios = { tienda: on, tienda_whatsapp: wa };
    if (on && !biz.reservas_slug) cambios.reservas_slug = slugDe(biz.name);
    $("tiGuardar").disabled = true;
    let { error } = await sb.from("businesses").update(cambios).eq("id", biz.id);
    if (!error && si.length) ({ error } = await sb.from("products").update({ en_tienda: true }).eq("business_id", biz.id).in("id", si));
    if (!error && no.length) ({ error } = await sb.from("products").update({ en_tienda: false }).eq("business_id", biz.id).in("id", no));
    $("tiGuardar").disabled = false;
    if (error) return say("tiMsg", /reservas_slug|duplicate|unique/i.test(error.message || "") && !/column/i.test(error.message || "") ? "El link con el nombre de tu negocio ya lo usa otro. Elegí uno en Turnos online, abajo." : errMsg(error), true);
    say("tiMsg", on ? "✓ Guardado: tu tienda ya funciona" : "✓ Guardado"); reloadRefs();
  };
  $("tiCopiar").onclick = async () => { const u = new URL("../tienda/?n=" + biz.reservas_slug, location.href).href; try { await navigator.clipboard.writeText(u); toast("Link copiado") } catch (e) { aviso(u) } };
}

// ---------------------------------------------------------------
// Turnos online: el link para que los clientes saquen turno solos
// ---------------------------------------------------------------
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
let rDias = [];
const slugDe = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
const linkReservas = slug => new URL("../turno/?n=" + slug, location.href).href;
function pintaReservas() {
  $("resWrap").hidden = !biz.turnos;
  const h = Object.assign({ dias: [1, 2, 3, 4, 5, 6], desde: "09:00", hasta: "19:00", minutos: 30, lugares: 1 }, biz.reservas_horario || {});
  $("rOn").checked = !!biz.reservas;
  $("rSlug").value = biz.reservas_slug || slugDe(biz.name);
  rDias = [...h.dias]; pintaDias();
  $("rDesde").value = h.desde; $("rHasta").value = h.hasta; $("rMin").value = String(h.minutos); $("rLug").value = h.lugares;
  const conBarb = barbActivos().length > 0; $("rLugNota").hidden = !conBarb; $("rLug").closest("div").hidden = conBarb;
  const ok = !!(biz.reservas && biz.reservas_slug);
  $("rLink").hidden = !ok;
  if (ok) {
    const url = linkReservas(biz.reservas_slug);
    $("rUrl").textContent = url.replace(/^https?:\/\//, ""); $("rAbrir").href = url;
    $("rWa").href = "https://wa.me/?text=" + encodeURIComponent("Sacá tu turno en " + biz.name + " desde acá: " + url);
  }
}
function pintaDias() {
  const box = $("rSemana"); box.innerHTML = "";
  DIAS.forEach((d, i) => {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip" + (rDias.includes(i + 1) ? " on" : ""); b.textContent = d; b.setAttribute("aria-pressed", String(rDias.includes(i + 1)));
    b.onclick = () => { rDias = rDias.includes(i + 1) ? rDias.filter(x => x !== i + 1) : [...rDias, i + 1].sort(); pintaDias() };
    box.appendChild(b);
  });
}
async function guardarReservas() {
  const slug = slugDe($("rSlug").value), desde = $("rDesde").value.slice(0, 5), hasta = $("rHasta").value.slice(0, 5);
  const minutos = parseInt($("rMin").value) || 30, lugares = parseInt($("rLug").value);
  $("rSlug").value = slug;
  if (slug.length < 3) return say("rMsg", "El link tiene que tener al menos 3 letras o números.", true);
  if (!rDias.length) return say("rMsg", "Elegí al menos un día.", true);
  if (!/^\d{2}:\d{2}$/.test(desde) || !/^\d{2}:\d{2}$/.test(hasta) || aMin(hasta) - aMin(desde) < minutos) return say("rMsg", "Revisá el horario: tiene que entrar al menos un turno entre Desde y Hasta.", true);
  if (!(lugares >= 1 && lugares <= 10)) return say("rMsg", "Turnos a la vez va de 1 a 10.", true);
  $("rGuardar").disabled = true;
  const { error } = await sb.from("businesses").update({ reservas: $("rOn").checked, reservas_slug: slug, reservas_horario: { dias: rDias, desde, hasta, minutos, lugares } }).eq("id", biz.id);
  $("rGuardar").disabled = false;
  if (error) return say("rMsg", /reservas_slug|duplicate|unique/i.test(error.message || "") && !/column/i.test(error.message || "") ? "Ese link ya lo usa otro negocio. Probá con otro." : /reservas/.test(error.message || "") ? "Falta actualizar la base de datos para los turnos online (supabase/reservas.sql)." : errMsg(error), true);
  say("rMsg", $("rOn").checked ? "✓ Guardado: tu link ya funciona" : "✓ Guardado"); reloadRefs();
}
function wireReservas() {
  $("rGuardar").onclick = guardarReservas;
  $("rSlug").onblur = () => { $("rSlug").value = slugDe($("rSlug").value) };
  $("rCopiar").onclick = async () => { try { await navigator.clipboard.writeText(linkReservas(biz.reservas_slug)); toast("Link copiado") } catch (e) { aviso(linkReservas(biz.reservas_slug)) } };
}

// ---------------------------------------------------------------
// Fiado: lo que cada cliente se llevó sin pagar y lo que fue pagando
// ---------------------------------------------------------------
// Cuánto debe cada cliente (por nombre). Suma también lo fiado sin internet que todavía no se subió.
function saldos() {
  const m = {}, nom = id => (clientes.find(c => c.id === id) || {}).name || "Cliente borrado";
  fiados.forEach(f => { const n = nom(f.client_id); m[n] = (m[n] || 0) + (f.kind === "pago" ? -1 : 1) * num(f.amount) });
  pendientes().filter(x => x.payment === "Fiado" && x.client_name).forEach(x => { m[x.client_name] = (m[x.client_name] || 0) + num(x.amount) });
  return m;
}
async function cargarFiado() {
  const [cl, fd] = await Promise.all([sb.from("clients").select("*").eq("business_id", biz.id).order("name"),
    sb.from("fiados").select("*").eq("business_id", biz.id).order("created_at", { ascending: false })]);
  if (!cl.error) clientes = cl.data || [];
  if (!fd.error) fiados = fd.data || [];
  guardarCaja(); pintaFiado(); syncCli();
}
let fdCli = null, fdPago = null;
function pintaFiado() {
  const usa = !!(biz && biz.fiado);
  $("fiadoCard").hidden = !usa && !fiados.length;
  if ($("fiadoCard").hidden) return;
  const m = saldos(), deben = Object.keys(m).filter(n => m[n] > 0.5).sort((a, b) => m[b] - m[a]);
  $("fdTotal").textContent = fmt(deben.reduce((a, n) => a + m[n], 0));
  const t = $("fdLista"); t.innerHTML = "";
  if (!deben.length) emptyRow(t, usa ? "Nadie te debe nada. Para fiar, elegí Fiado como medio de pago." : "Nadie te debe nada.");
  deben.forEach(n => {
    const tr = document.createElement("tr"), c3 = td(), cli = clientes.find(c => c.name === n);
    if (cli) { const b = document.createElement("button"); b.type = "button"; b.className = "chip camb"; b.textContent = "Cobrar"; b.onclick = () => abrirCobro(cli, m[n]); c3.appendChild(b) }
    tr.append(td(n), td(fmt(m[n]), "n"), c3); t.appendChild(tr);
  });
  const mv = $("fdMov"); mv.innerHTML = "";
  if (!fiados.length) emptyRow(mv, "Todavía no hay movimientos");
  fiados.slice(0, 20).forEach(f => {
    const tr = document.createElement("tr"), c3 = td(), cli = clientes.find(c => c.id === f.client_id);
    const txt = toAR(f.day) + " · " + (cli ? cli.name : "Cliente borrado") + " · " + (f.kind === "pago" ? "pagó" + (f.payment ? " (" + f.payment + ")" : "") : "fiado");
    const v = td((f.kind === "pago" ? "-" : "+") + fmt(f.amount), "n"); if (f.kind === "pago") v.style.color = "var(--ac)";
    if (f.kind === "pago" && isMgr()) c3.appendChild(delBtn(() => borrarCobro(f), "Borrar pago"));
    tr.append(td(txt), v, c3); mv.appendChild(tr);
  });
}
function abrirCobro(cli, debe) {
  fdCli = cli; $("fdNom").textContent = cli.name; $("fdMonto").value = Math.round(debe * 100) / 100; $("fdCobro").hidden = false; say("fdMsg", "");
  const pn = payNames(false); if (!pn.includes(fdPago)) fdPago = pn[0];
  chips($("fdPagos"), pn, () => fdPago, v => { fdPago = v });
  $("fdMonto").focus();
}
async function anotarCobro() {
  const amount = parseFloat($("fdMonto").value);
  if (!fdCli) return;
  if (!(amount > 0)) return say("fdMsg", "Escribí cuánto paga.", true);
  if (!fdPago) return say("fdMsg", "Elegí cómo paga.", true);
  $("fdOk").disabled = true;
  const { error } = await sb.from("fiados").insert({ business_id: biz.id, client_id: fdCli.id, kind: "pago", amount, payment: fdPago, shop_id: local, day: hoy() });
  $("fdOk").disabled = false;
  if (error) return say("fdMsg", errMsg(error), true);
  $("fdCobro").hidden = true; say("fdMsg", "✓ Pago de " + fdCli.name + " anotado"); fdCli = null;
  await cargarFiado(); if (isMgr()) refresh();
}
async function borrarCobro(f) {
  if (!await ask("¿Borrar este pago de " + fmt(f.amount) + "? Vuelve a sumarse a lo que debe.")) return;
  const { error } = await sb.from("fiados").delete().eq("id", f.id);
  if (error) return aviso(errMsg(error));
  await cargarFiado(); refresh();
}

// ---------------------------------------------------------------
// Ticket
// ---------------------------------------------------------------
let anchoTxt = store.get("ancho", "58 mm");
function aplicarAncho() {
  const w = parseInt(anchoTxt);
  let st = $("pgst"); if (!st) { st = document.createElement("style"); st.id = "pgst"; document.head.appendChild(st) }
  st.textContent = `@page{size:${w}mm auto;margin:2mm}@media print{#ticket{width:${w - 4}mm;font-size:${w < 70 ? 11 : 13}px}}`;
}
function printTicket(s) {
  const t = $("ticket"); t.innerHTML = "";
  const add = (txt, cls) => { const d = document.createElement("div"); d.textContent = txt; if (cls) d.className = cls; t.appendChild(d) };
  const row = (a, b, cls) => { const d = document.createElement("div"); d.className = "tr " + (cls || ""); const x = document.createElement("span"); x.textContent = a; const y = document.createElement("span"); y.textContent = b; d.append(x, y); t.appendChild(d) };
  const line = () => { const d = document.createElement("div"); d.className = "ts"; t.appendChild(d) };
  if (biz.logo) { const i = new Image(); i.src = biz.logo; i.className = "tlogo"; i.alt = ""; t.appendChild(i) }
  add(biz.name, "tc tb"); add(shopName(s.shop_id), "tc");
  add(new Date(s.created_at).toLocaleString("es-AR", { dateStyle: "short", timeStyle: "short" }), "tc");
  if (s.client_name) add("Cliente: " + s.client_name, "tc");
  line();
  (s.items || []).forEach(i => { row(i.name, fmt(lineTotal(i))); add("  " + (i.unit === "kg" ? i.qty + " g" : i.qty + " x " + fmt(i.price)), "tm") });
  if ((s.items || []).length) line();
  row("TOTAL", fmt(s.amount), "tb"); row("Pago", s.payment);
  if (num(s.paid_with) > 0) { row("Paga con", fmt(s.paid_with)); row("Vuelto", fmt(num(s.paid_with) - num(s.amount))) }
  if (biz.ticket_footer) { line(); add(biz.ticket_footer, "tc") }
  add("No válido como factura", "tc tm");
  window.print();
}

// ---------------------------------------------------------------
// Lo más vendido (cierre del día y del mes) y alertas de stock
// ---------------------------------------------------------------
// Suma los productos de las ventas. Los de kilo se guardan en gramos.
function masVendidos(lista) {
  const m = new Map();
  lista.forEach(v => (Array.isArray(v.items) ? v.items : []).forEach(i => {
    const k = i.id || i.name, kg = i.unit === "kg";
    const x = m.get(k) || { name: i.name, kg, qty: 0, total: 0 };
    x.qty += kg ? num(i.qty) / 1000 : num(i.qty); x.total += num(i.qty) * num(i.price) / (kg ? 1000 : 1);
    m.set(k, x);
  }));
  return [...m.values()].sort((a, b) => b.total - a.total || b.qty - a.qty);
}
const fmtCant = x => (Math.round(x.qty * 1000) / 1000).toLocaleString("es-AR") + (x.kg ? " kg" : " u");
function kpis(box, items) {
  box.innerHTML = "";
  items.forEach(([t, v, s]) => {
    const k = document.createElement("div"); k.className = "kpi";
    const a = document.createElement("span"); a.textContent = t; const b = document.createElement("b"); b.textContent = v; k.append(a, b);
    if (s) { const c = document.createElement("small"); c.textContent = s; k.appendChild(c) }
    box.appendChild(k);
  });
}
function pintaTop(table, lista, n, vacio) {
  table.innerHTML = ""; table.className = "masv";
  const top = masVendidos(lista).slice(0, n);
  if (!top.length) return emptyRow(table, vacio);
  top.forEach((x, i) => { const tr = document.createElement("tr"); tr.append(td(i + 1 + ".", "pos"), td(x.name), td(fmtCant(x), "n cant"), td(fmt(x.total), "n")); table.appendChild(tr) });
}
const promedio = l => l.length ? fmt(sum(l) / l.length) : "$0";

// Alertas de stock: sin stock, o que al ritmo de venta de los últimos 30 días se terminan en 7 días o menos.
let alertasStock = [], vendido30 = new Map();
async function cargarAlertas() {
  if (!isMgr() || !catalog.some(hayStock)) { alertasStock = []; return pintaAlertas() }
  const d = new Date(); d.setDate(d.getDate() - 30);
  const desde = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const { data } = await sb.from("sales").select("items").eq("business_id", biz.id).gte("day", desde).order("created_at", { ascending: false }).limit(2000);
  vendido30 = new Map();
  (data || []).forEach(v => (Array.isArray(v.items) ? v.items : []).forEach(i => { if (i.id) vendido30.set(i.id, (vendido30.get(i.id) || 0) + (i.unit === "kg" ? num(i.qty) / 1000 : num(i.qty))) }));
  calcAlertas();
}
function calcAlertas() {
  if (!isMgr()) { alertasStock = []; return pintaAlertas() }
  alertasStock = catalog.filter(hayStock).map(p => {
    const porDia = (vendido30.get(p.id) || 0) / 30, st = num(p.stock);
    return { p, dias: st <= 0 ? 0 : porDia > 0 ? st / porDia : Infinity };
  }).filter(x => x.dias <= 7).sort((a, b) => a.dias - b.dias || a.p.name.localeCompare(b.p.name));
  pintaAlertas();
}
function pintaAlertas() {
  const n = alertasStock.length, sin = alertasStock.filter(x => x.dias === 0).length;
  $("stockAviso").hidden = !n || !isMgr();
  $("stockAviso").textContent = n ? `⚠ ${n} producto${n === 1 ? "" : "s"} con poco stock${sin ? ` (${sin} sin stock)` : ""}. Tocá para ver cuáles.` : "";
  $("stockCard").hidden = !n;
  const t = $("stockList"); t.innerHTML = "";
  alertasStock.slice(0, 30).forEach(({ p, dias }) => {
    const tr = document.createElement("tr");
    const e = td(dias === 0 ? "Sin stock" : `Alcanza para ${Math.max(1, Math.round(dias))} día${Math.round(dias) <= 1 ? "" : "s"}`, "n");
    e.style.color = dias === 0 ? "var(--rd)" : "var(--wa)";
    const nom = td(p.name, "stock-n");
    if (dias) { const q = document.createElement("small"); q.textContent = "quedan " + fmtStock(p); nom.appendChild(q) }
    tr.append(nom, e); t.appendChild(tr);
  });
  if (n > 30) { const tr = document.createElement("tr"); const c = td(`y ${n - 30} más`, "mu"); c.colSpan = 2; tr.appendChild(c); t.appendChild(tr) }
}
// El cierre como texto, para mandarlo por WhatsApp o guardarlo.
async function compartirCierre() {
  const dia = isoF("dia") || hoy(), f = new Date(dia + "T12:00").toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  const l = [`Cierre de caja · ${biz.name}`, f.charAt(0).toUpperCase() + f.slice(1), "", `Vendido: ${fmt(sum(ventas))} (${ventas.length} venta${ventas.length === 1 ? "" : "s"})`, `Ticket promedio: ${promedio(ventas)}`];
  const pagos = [...new Set(ventas.map(x => x.payment))].map(pg => [pg, ventas.filter(x => x.payment === pg)]);
  if (pagos.length) { l.push("", "Por medio de pago:"); pagos.forEach(([pg, v]) => l.push(`· ${pg}: ${fmt(sum(v))}`)) }
  if (cobrosDia.length) l.push("", `Cobros de fiado: ${fmt(sum(cobrosDia))}`);
  const top = masVendidos(ventas).slice(0, 5);
  if (top.length) { l.push("", "Lo más vendido:"); top.forEach((x, i) => l.push(`${i + 1}. ${x.name} · ${fmtCant(x)} · ${fmt(x.total)}`)) }
  const txt = l.join("\n");
  if (navigator.share) { try { await navigator.share({ text: txt }); return } catch (e) { if (e && e.name === "AbortError") return } }
  try { await navigator.clipboard.writeText(txt); toast("Cierre copiado: pegalo en WhatsApp") } catch (e) { aviso(txt) }
}

// ---------------------------------------------------------------
// Resumen del día
// ---------------------------------------------------------------
let ventas = [], gastosDia = [], aper = [], cobrosDia = [];
const abiertos = new Set(), abiertosRes = new Set(), abiertosProv = new Set();
async function cargarResumen() {
  const dia = isoF("dia") || hoy();
  const [s, e, o, c] = await Promise.all([
    sb.from("sales").select("*").eq("business_id", biz.id).eq("day", dia).order("created_at", { ascending: false }),
    sb.from("expenses").select("*").eq("business_id", biz.id).eq("day", dia),
    sb.from("openings").select("*").eq("business_id", biz.id).eq("day", dia),
    sb.from("fiados").select("*").eq("business_id", biz.id).eq("kind", "pago").eq("day", dia)
  ]);
  if (s.error) return aviso(errMsg(s.error));
  ventas = s.data || []; gastosDia = e.data || []; aper = o.data || []; cobrosDia = (!c.error && c.data) || [];
  pintarResumen(); cargarAlertas();
}
function pintarResumen() {
  $("total").textContent = fmt(sum(ventas));
  kpis($("cierreKpis"), [["Vendido", fmt(sum(ventas))], ["Ventas", String(ventas.length)], ["Ticket promedio", promedio(ventas)]]);
  pintaTop($("cierreTop"), ventas, 5, "Todavía no hay productos vendidos este día");
  const sd = gastosDia.filter(x => x.kind !== "withdrawal"), retiros = gastosDia.filter(x => x.kind === "withdrawal");
  const btn = k => `<button type="button" class="chip camb" data-k="${k}" style="font-size:16px;min-width:40px;min-height:36px;padding:4px 10px;margin-right:8px" aria-label="Ver por medio de pago">${abiertosRes.has(k) ? "▴" : "▾"}</button>`;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const sub = (pg, v) => `<tr><td style="padding-left:22px;color:var(--mu);font-weight:400">${esc(pg)}</td><td class="n" style="color:var(--mu)" data-label="">${fmt(v)}</td><td></td><td></td></tr>`;
  let h = `<tr class="bh"><td>Resumen del día</td><td class="n hd">Ingresos</td><td class="n hd">Egresos</td><td class="n hd">Balance</td></tr>`, ti = 0, te = 0;
  const shown = shops.filter(s => s.active || ventas.some(v => v.shop_id === s.id));
  shown.forEach(l => {
    const vl = ventas.filter(x => x.shop_id === l.id), i = sum(vl), e = sum(sd.filter(x => x.shop_id === l.id)); ti += i; te += e;
    h += `<tr class="bs"><td><span>${btn(l.id)}${esc(l.name)}</span></td><td class="n" data-label="Ingresos">${fmt(i)}</td><td class="n" data-label="Egresos">${fmt(e)}</td><td class="n" data-label="Balance">${fs(i - e)}</td></tr>`;
    if (abiertosRes.has(l.id)) pagosVenta(l.kind === "wholesale", vl).forEach(pg => { h += sub(pg, sum(vl.filter(x => x.payment === pg))) });
  });
  const ge = sum(sd.filter(x => !x.shop_id)); te += ge;
  if (ge) h += `<tr class="bs"><td>Egresos generales</td><td class="n" data-label="Ingresos">$0</td><td class="n" data-label="Egresos">${fmt(ge)}</td><td class="n" data-label="Balance">${fs(-ge)}</td></tr>`;
  h += `<tr class="bh"><td><span>${btn("total")}Total del día</span></td><td class="n" data-label="Ingresos">${fmt(ti)}</td><td class="n" data-label="Egresos">${fmt(te)}</td><td class="n" data-label="Balance">${fs(ti - te)}</td></tr>`;
  if (abiertosRes.has("total")) pagosVenta(false, ventas).forEach(pg => { h += sub(pg, sum(ventas.filter(x => x.payment === pg))) });
  $("rdia").className = "bt"; $("rdia").innerHTML = h;
  $("rdia").querySelectorAll("button[data-k]").forEach(b => b.onclick = () => { const k = b.dataset.k; abiertosRes.has(k) ? abiertosRes.delete(k) : abiertosRes.add(k); pintarResumen() });

  const box = $("porGrupo"); box.innerHTML = "";
  shown.forEach(l => {
    const vs = ventas.filter(x => x.shop_id === l.id), loc = document.createElement("div"); loc.className = "loc";
    const head = document.createElement("div"); head.className = "tot";
    const hl = document.createElement("span"); const hb = document.createElement("b"); hb.textContent = l.name; const hs = document.createElement("span"); hs.className = "mu"; hs.textContent = vs.length + " venta" + (vs.length === 1 ? "" : "s");
    hl.append(hb, document.createElement("br"), hs);
    const hv = document.createElement("span"); hv.className = "big"; hv.textContent = fmt(sum(vs)); head.append(hl, hv);
    const tb = document.createElement("table");
    pagosVenta(l.kind === "wholesale", vs).forEach(pg => {
      const sp = vs.filter(x => x.payment === pg), key = l.id + "|" + pg, open = abiertos.has(key);
      const tr = document.createElement("tr");
      const c3 = td(); c3.style.width = "64px";
      if (sp.length) {
        const b = document.createElement("button"); b.type = "button"; b.className = "chip camb"; b.style.cssText = "min-width:48px;min-height:40px;padding:4px 12px"; b.textContent = open ? "▴" : "▾"; b.setAttribute("aria-label", "Ver ventas");
        b.onclick = () => { open ? abiertos.delete(key) : abiertos.add(key); pintarResumen() }; c3.appendChild(b);
      }
      tr.append(td(pg + (sp.length ? ` (${sp.length})` : "")), td(fmt(sum(sp)), "n"), c3); tb.appendChild(tr);
      if (open && sp.length) {
        const tr2 = document.createElement("tr"); const cell = td(); cell.colSpan = 3;
        const inner = document.createElement("table"); inner.style.cssText = "background:var(--ac2);border-radius:8px";
        sp.forEach(v => {
          const r = document.createElement("tr");
          r.append(td(hora(v.created_at) + (v.client_name ? ` · ${v.client_name}` : "") + (v.items && v.items.length ? " · " + v.items.map(i => i.name).join(", ") : "")), td(fmt(v.amount), "n"));
          const d3 = td(); d3.appendChild(delBtn(() => borrarVenta(v))); r.appendChild(d3); inner.appendChild(r);
        });
        cell.appendChild(inner); tr2.appendChild(cell); tb.appendChild(tr2);
      }
    });
    const rl = retiros.filter(x => x.shop_id === l.id), ap = aper.find(x => x.shop_id === l.id), cl = cobrosDia.filter(x => x.shop_id === l.id);
    if (rl.length || ap || cl.length) {
      const rt = sum(rl), ini = ap ? num(ap.amount) : 0, efe = sum(vs.filter(x => /efectivo/i.test(x.payment))) + sum(cl.filter(x => /efectivo/i.test(x.payment)));
      const fila = (txt, val, color, cls) => { const r = document.createElement("tr"); if (cls) r.className = cls; const a = td(txt), b = td(val, "n"); if (color) { a.style.color = color; b.style.color = color } r.append(a, b, td()); tb.appendChild(r) };
      if (ap) fila("Caja inicial", "+" + fmt(ini));
      if (cl.length) fila(`Cobros de fiado (${cl.length})`, "+" + fmt(sum(cl)), "var(--ac)");
      if (rl.length) fila(`Retiros de caja (${rl.length})`, "-" + fmt(rt), "var(--rd)");
      fila("Efectivo en caja", fmt(ini + efe - rt), null, "bs");
    }
    loc.append(head, tb); box.appendChild(loc);
  });

  const pp = gastosDia.filter(x => x.kind === "supplier");
  $("rptot").textContent = fmt(sum(pp)); $("rpcant").textContent = pp.length + " pago" + (pp.length === 1 ? "" : "s");
  const g = {}; pp.forEach(x => { (g[x.name] = g[x.name] || []).push(x) });
  const names = Object.keys(g).sort((a, b) => sum(g[b]) - sum(g[a]));
  const rpl = $("rpl"); rpl.innerHTML = "";
  if (!names.length) emptyRow(rpl, "Sin pagos a proveedores este día");
  names.forEach(n => {
    const arr = g[n], open = abiertosProv.has(n), tr = document.createElement("tr"), c1 = td();
    const b = document.createElement("button"); b.type = "button"; b.className = "chip camb"; b.style.cssText = "min-width:40px;min-height:36px;padding:4px 10px;margin-right:8px"; b.textContent = open ? "▴" : "▾"; b.setAttribute("aria-label", "Ver pagos");
    b.onclick = () => { open ? abiertosProv.delete(n) : abiertosProv.add(n); pintarResumen() };
    c1.append(b, document.createTextNode(n + (arr.length > 1 ? " (" + arr.length + ")" : "")));
    tr.append(c1, td(fmt(sum(arr)), "n")); rpl.appendChild(tr);
    if (open) arr.forEach(x => {
      const r = document.createElement("tr"); const d1 = td((x.shop_id ? shopName(x.shop_id) : "General") + " · " + x.payment); d1.style.cssText = "padding-left:22px;color:var(--mu)";
      const d2 = td(fmt(x.amount), "n"); d2.style.color = "var(--mu)"; const d3 = td(); d3.appendChild(delBtn(() => borrarGasto(x)));
      r.append(d1, d2, d3); rpl.appendChild(r);
    });
  });

  const t = $("lista"); t.innerHTML = "";
  if (!ventas.length) return emptyRow(t, "Sin ventas este día");
  ventas.forEach(v => {
    const tr = document.createElement("tr"), c3 = td();
    c3.appendChild(delBtn(() => borrarVenta(v)));
    tr.append(td(`${hora(v.created_at)} · ${shopName(v.shop_id)}` + (v.client_name ? ` (${v.client_name})` : "") + ` · ${v.payment}` + (v.items && v.items.length ? " · " + v.items.map(i => i.name).join(", ") : "")), td(fmt(v.amount), "n"), c3);
    t.appendChild(tr);
  });
}
async function borrarVenta(v) {
  if (!await ask("¿Borrar esta venta de " + fmt(v.amount) + "?")) return;
  const { error } = await sb.from("sales").delete().eq("id", v.id);
  if (error) return aviso(errMsg(error));
  refresh();
}
async function borrarGasto(x) {
  if (!await ask("¿Borrar este pago de " + fmt(x.amount) + (x.name ? " (" + x.name + ")" : "") + "?")) return;
  const { error } = await sb.from("expenses").delete().eq("id", x.id);
  if (error) return aviso(errMsg(error));
  refresh();
}

// ---------------------------------------------------------------
// Caja inicial
// ---------------------------------------------------------------
let alocal = null, adata = [];
function renderALocales() {
  if (!retailShops().find(s => s.id === alocal)) alocal = (retailShops()[0] || {}).id;
  chips($("alocales"), retailShops().map(s => s.id), () => alocal, v => { alocal = v; pintarAper() }, shopName);
}
async function cargarAper() {
  const { data, error } = await sb.from("openings").select("*").eq("business_id", biz.id).eq("day", isoF("adia") || hoy());
  if (error) return aviso(errMsg(error));
  adata = data || []; pintarAper();
}
function pintarAper() {
  const e = adata.find(x => x.shop_id === alocal);
  $("ahint").textContent = e ? "Ya cargado para " + shopName(alocal) + ": " + fmt(e.amount) + ". Al guardar se reemplaza." : "";
  const t = $("alista"); t.innerHTML = "";
  retailShops().forEach(l => {
    const x = adata.find(y => y.shop_id === l.id), tr = document.createElement("tr"), c2 = td(x ? fmt(x.amount) : "Sin cargar", "n"), c3 = td();
    if (!x) c2.style.color = "var(--mu)";
    if (x) c3.appendChild(delBtn(async () => {
      if (!await ask("¿Borrar la caja inicial de " + l.name + "?")) return;
      const { error } = await sb.from("openings").delete().eq("shop_id", l.id).eq("day", x.day);
      error ? aviso(errMsg(error)) : cargarAper();
    }));
    tr.append(td(l.name), c2, c3); t.appendChild(tr);
  });
}
async function guardarAper() {
  const v = $("amonto").value, monto = parseFloat(v);
  if (v === "" || !(monto >= 0)) return say("amsg", "Escribí el monto con el que inicia la caja.", true);
  if (!alocal) return say("amsg", "Elegí un local.", true);
  $("aenviar").disabled = true;
  const { error } = await sb.from("openings").upsert({ business_id: biz.id, shop_id: alocal, day: isoF("adia") || hoy(), amount: monto, updated_at: new Date().toISOString() }, { onConflict: "shop_id,day" });
  $("aenviar").disabled = false;
  if (error) return say("amsg", errMsg(error), true);
  say("amsg", "✓ Caja inicial guardada"); $("amonto").value = ""; cargarAper();
}

// ---------------------------------------------------------------
// Pagos (proveedores, impuestos, retiros)
// ---------------------------------------------------------------
const TIPOS = { "Proveedor": "supplier", "Impuestos": "tax", "Retiro de caja": "withdrawal" };
let ptipo = "Proveedor", plocal = null, ppago = null, pprov = null, pdata = [];
function renderPTipo() {
  const pv = ptipo === "Proveedor", ret = ptipo === "Retiro de caja";
  $("plocwrap").hidden = !(pv || ret); $("provwrap").hidden = !pv; $("detwrap").hidden = pv; $("pagowrap").hidden = ret;
  $("detlbl").textContent = ret ? "Detalle (opcional)" : "Detalle";
  $("pnom").placeholder = ret ? "Ej: Retiro para cambio" : "Ej: Ingresos Brutos";
  $("penviar").textContent = pv ? "Anotar pago a proveedor" : ret ? "Anotar retiro de caja" : "Anotar pago de impuestos";
  const opts = ret ? retailShops().map(s => s.id) : [...retailShops().map(s => s.id), "general"];
  if (!opts.includes(plocal)) plocal = opts[0];
  chips($("plocales"), opts, () => plocal, v => plocal = v, v => v === "general" ? "General" : shopName(v));
  const pn = payNames(false); if (!pn.includes(ppago)) ppago = pn[0];
  chips($("ppagos"), pn, () => ppago, v => ppago = v);
}
async function cargarProv() {
  const { data, error } = await sb.from("expenses").select("*").eq("business_id", biz.id).eq("day", isoF("pdia") || hoy()).order("created_at", { ascending: false });
  if (error) return aviso(errMsg(error));
  pdata = data || []; pintarProv();
}
function pintarProv() {
  const box = $("ptot"); box.innerHTML = "";
  const tot = (label, v) => { if (!v) return; const d = document.createElement("div"); d.className = "tot"; const b = document.createElement("b"); b.textContent = label; const s = document.createElement("span"); s.className = "big"; s.style.fontSize = "22px"; s.textContent = fmt(v); d.append(b, s); box.appendChild(d) };
  retailShops().forEach(l => tot(l.name, sum(pdata.filter(x => x.shop_id === l.id && x.kind === "supplier"))));
  tot("General", sum(pdata.filter(x => !x.shop_id && x.kind === "supplier")));
  tot("Impuestos", sum(pdata.filter(x => x.kind === "tax")));
  retailShops().forEach(l => tot("Retiro de caja – " + l.name, sum(pdata.filter(x => x.shop_id === l.id && x.kind === "withdrawal"))));
  const t = $("plista"); t.innerHTML = "";
  if (!pdata.length) return emptyRow(t, "Sin pagos este día");
  pdata.forEach(v => {
    const where = v.shop_id ? shopName(v.shop_id) : "General";
    const txt = v.kind === "tax" ? `Impuestos · ${v.name} · ${v.payment}` : v.kind === "withdrawal" ? `Retiro de caja · ${where}` + (v.name ? ` · ${v.name}` : "") : `${where} · ${v.name} · ${v.payment}`;
    const tr = document.createElement("tr"), c3 = td(); c3.appendChild(delBtn(() => borrarGasto(v)));
    tr.append(td(txt), td(fmt(v.amount), "n"), c3); t.appendChild(tr);
  });
}
async function anotarPago() {
  const ret = ptipo === "Retiro de caja", pv = ptipo === "Proveedor";
  const monto = parseFloat($("pmonto").value), name = pv ? pprov : $("pnom").value.trim();
  if (!name && !ret) return say("pmsg", pv ? "Elegí un proveedor de la lista o agregalo abajo." : "Escribí un detalle.", true);
  if (!(monto > 0)) return say("pmsg", "Escribí el monto.", true);
  $("penviar").disabled = true;
  const { error } = await sb.from("expenses").insert({
    business_id: biz.id, kind: TIPOS[ptipo], day: isoF("pdia") || hoy(), amount: monto, name: name || "",
    shop_id: ptipo === "Impuestos" || plocal === "general" ? null : plocal, payment: ret ? "Efectivo" : ppago
  });
  $("penviar").disabled = false;
  if (error) return say("pmsg", errMsg(error), true);
  say("pmsg", ret ? "✓ Retiro anotado" : "✓ Pago anotado");
  $("pmonto").value = ""; $("pnom").value = ""; pprov = null; $("pbus").value = ""; $("pres").hidden = true; $("pdel").hidden = true;
  cargarProv();
}
function syncProv() { const v = $("pbus").value.trim(); pprov = provs.some(c => c.name === v) ? v : null; $("pdel").hidden = !pprov }
function listaProvs(all) { listaBox($("pres"), provs, all ? "" : $("pbus").value.trim().toLowerCase(), c => { $("pbus").value = c.name; $("pres").hidden = true; syncProv() }) }

// ---------------------------------------------------------------
// Balance del mes
// ---------------------------------------------------------------
let bsales = [], bexp = [], bcost = [], balCsv = [];
function monthRange() {
  const m = isoM("bmes") || hoy().slice(0, 7), [y, mo] = m.split("-").map(Number);
  const end = new Date(y, mo, 0).getDate();
  return [m, m + "-01", m + "-" + String(end).padStart(2, "0")];
}
async function cargarBal() {
  const [, a, b] = monthRange();
  const [s, e, c] = await Promise.all([
    sb.from("sales").select("shop_id,payment,amount,client_name,day,created_at,items").eq("business_id", biz.id).gte("day", a).lte("day", b),
    sb.from("expenses").select("*").eq("business_id", biz.id).gte("day", a).lte("day", b),
    sb.from("sale_costs").select("base,cost").eq("business_id", biz.id).gte("day", a).lte("day", b)
  ]);
  if (s.error) return aviso(errMsg(s.error));
  bsales = s.data || []; bexp = e.data || []; bcost = c.data || []; pintarBal();
}
function pintarBal() {
  const R = retailShops();
  const shop = bsales.filter(x => !isWholesale(x.shop_id)), mayS = bsales.filter(x => isWholesale(x.shop_id));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const bc = [];
  const row = (label, tot, per, cls) => {
    bc.push([label, Math.round(tot)].concat(R.map((l, i) => per ? Math.round(per[i]) : "")));
    return `<tr class="${cls || ""}"><td>${esc(label)}</td><td class="n" data-label="Total">${fmt(tot)}</td>` + R.map((l, i) => per && R.length > 1 ? `<td class="n" data-label="${esc(l.name)}">${fmt(per[i])}</td>` : "<td></td>").join("") + "</tr>";
  };
  bc.push(["INGRESOS", "Total", ...R.map(l => l.name)]);
  let h = `<tr class="bh"><td>Ingresos</td><td class="n hd">Total</td>` + R.map(l => `<td class="n hd">${R.length > 1 ? esc(l.name) : ""}</td>`).join("") + "</tr>";
  pagosVenta(false, shop).forEach(pg => { const v = shop.filter(x => x.payment === pg); h += row("Caja diaria – " + pg, sum(v), R.map(l => sum(v.filter(x => x.shop_id === l.id)))) });
  const subtot = sum(shop);
  h += row("Subtotal caja diaria", subtot, R.map(l => sum(shop.filter(x => x.shop_id === l.id))), "bs");
  const may = sum(mayS);
  if (shops.some(s => s.kind === "wholesale")) h += row("Ventas mayoristas", may);
  h += row("Total ingresos", subtot + may, null, "bs");
  bc.push(["EGRESOS", "", ...R.map(() => "")]);
  h += `<tr class="bh"><td>Egresos</td><td></td>` + R.map(() => "<td></td>").join("") + "</tr>";
  const prov = bexp.filter(x => x.kind === "supplier"), imp = bexp.filter(x => x.kind === "tax"), ret = bexp.filter(x => x.kind === "withdrawal");
  h += row("Proveedores", sum(prov), R.map(l => sum(prov.filter(x => x.shop_id === l.id))));
  h += row("Impuestos", sum(imp));
  const eg = sum(prov) + sum(imp);
  h += row("Total egresos", eg, null, "bs");
  h += row("Balance (ingresos – egresos)", subtot + may - eg, null, "bh");
  h += row("Retiros de caja (no se descuentan del balance)", sum(ret), R.map(l => sum(ret.filter(x => x.shop_id === l.id))));
  const gb = bcost.reduce((a, x) => a + num(x.base), 0), gc = bcost.reduce((a, x) => a + num(x.cost), 0), vendido = subtot + may;
  const g = $("bgan"); g.innerHTML = "";
  if (!bcost.length) {
    g.innerHTML = '<div class="mu">Cargá el costo de tus productos en Ajustes → Productos y acá vas a ver cuánto ganaste con lo que vendiste.</div>';
  } else {
    const fila = (a, b, cls) => { const x = document.createElement("div"); x.textContent = a; const y = document.createElement("div"); y.className = "n"; y.textContent = b; if (cls) { x.className = cls; y.className += " " + cls } g.append(x, y) };
    const box = g; g.className = "gan";
    fila("Vendido de productos con costo", fmt(gb)); fila("Lo que te costaron", fmt(gc));
    fila("Ganancia", fs(gb - gc) + (gc > 0 ? " (" + margen(gb, gc) + ")" : ""), "gtot");
    const nota = document.createElement("div"); nota.className = "mu"; nota.style.gridColumn = "1/-1";
    const cob = vendido > 0 ? Math.min(100, Math.round(gb / vendido * 100)) : 100;
    nota.textContent = (cob < 100 ? `Son el ${cob}% de lo que vendiste este mes: el resto no tiene costo cargado. ` : "") + "No descuenta impuestos ni gastos; para eso mirá el balance de arriba.";
    box.appendChild(nota);
    bc.push([]); bc.push(["GANANCIA DE PRODUCTOS CON COSTO", ""]); bc.push(["Vendido", Math.round(gb)]); bc.push(["Costo", Math.round(gc)]); bc.push(["Ganancia", Math.round(gb - gc)]);
  }
  if (!bcost.length) g.className = "";
  // Ventas del mes: cantidad, ticket promedio, el mejor día y lo más vendido.
  const porDia = {}; bsales.forEach(x => { porDia[x.day] = (porDia[x.day] || 0) + num(x.amount) });
  const mejor = Object.keys(porDia).sort((a, b) => porDia[b] - porDia[a])[0];
  kpis($("mesKpis"), [["Ventas", String(bsales.length)], ["Ticket promedio", promedio(bsales)],
    ["Mejor día", mejor ? new Date(mejor + "T12:00").toLocaleDateString("es-AR", { weekday: "short", day: "numeric" }) : "—", mejor ? fmt(porDia[mejor]) : ""]]);
  pintaTop($("mesTop"), bsales, 10, "Todavía no hay productos vendidos este mes");
  balCsv = bc; $("btabla").className = "bt"; $("btabla").innerHTML = h;
  const pc = {}; mayS.forEach(x => { const k = x.client_name || "Sin cliente"; pc[k] = (pc[k] || 0) + num(x.amount) });
  const ks = Object.keys(pc).sort((a, b) => pc[b] - pc[a]);
  $("bclicard").hidden = !shops.some(s => s.kind === "wholesale");
  const t = $("bcli"); t.innerHTML = "";
  if (!ks.length) emptyRow(t, "Sin ventas mayoristas este mes");
  ks.forEach(k => { const tr = document.createElement("tr"); tr.append(td(k), td(fmt(pc[k]), "n")); t.appendChild(tr) });
}

// ---------------------------------------------------------------
// Ajustes
// ---------------------------------------------------------------
let punit = "Unidad";
function renderSettings() {
  mColor = colorValido(biz.color) ? biz.color : null; mLogo = biz.logo || null; $("mFondo").value = biz.fondo || "auto"; pintaMarcaCfg();
  $("cbiz").value = biz.name; $("cpais").value = paisBiz(); $("pie").value = biz.ticket_footer || ""; $("cfiado").checked = !!biz.fiado; $("cturnos").checked = !!biz.turnos; $("cnotas").checked = !!biz.notas; pintaReservas(); pintaPelu(); pintaPlanes();
  chips($("anchos"), ["58 mm", "80 mm"], () => anchoTxt, v => { anchoTxt = v; store.set("ancho", v); aplicarAncho() });
  if (!isMgr()) return;
  // Locales
  const cs = $("cshops"); cs.innerHTML = "";
  shops.forEach(s => {
    const r = document.createElement("div"); r.className = "item";
    const name = document.createElement("span"); name.className = "name"; name.textContent = s.name;
    const pill = document.createElement("span"); pill.className = "pill" + (s.active ? "" : " off"); pill.textContent = s.kind === "wholesale" ? "Mayorista" : s.active ? "Activo" : "Inactivo"; name.appendChild(pill);
    const ren = document.createElement("button"); ren.type = "button"; ren.className = "chip camb"; ren.textContent = "Renombrar";
    ren.onclick = async () => { const v = await ask("Nuevo nombre para " + s.name, "text", s.name); if (v && v.trim()) upd("shops", s.id, { name: v.trim() }) };
    const tog = document.createElement("button"); tog.type = "button"; tog.className = "chip camb"; tog.textContent = s.active ? "Desactivar" : "Activar";
    tog.onclick = () => { if (s.active && activeShops().length === 1) return aviso("Tiene que quedar al menos un local activo."); upd("shops", s.id, { active: !s.active }) };
    r.append(name, ren, tog); cs.appendChild(r);
  });
  // Medios de pago
  const cp = $("cpays"); cp.innerHTML = "";
  pays.forEach(p => {
    const r = document.createElement("div"); r.className = "item";
    const name = document.createElement("span"); name.className = "name"; name.textContent = p.name;
    const pill = document.createElement("span"); pill.className = "pill" + (p.active ? "" : " off"); pill.textContent = p.active ? "Activo" : "Inactivo"; name.appendChild(pill);
    const tog = document.createElement("button"); tog.type = "button"; tog.className = "chip camb"; tog.textContent = p.active ? "Desactivar" : "Activar";
    tog.onclick = () => { if (p.active && pays.filter(x => x.active).length === 1) return aviso("Tiene que quedar al menos un medio de pago."); upd("payment_methods", p.id, { active: !p.active }) };
    r.append(name, tog);
    if (shops.some(s => s.kind === "wholesale")) {
      const wh = document.createElement("button"); wh.type = "button"; wh.className = "chip camb"; wh.textContent = p.wholesale ? "En mayorista: sí" : "En mayorista: no";
      wh.onclick = () => upd("payment_methods", p.id, { wholesale: !p.wholesale }); r.appendChild(wh);
    }
    cp.appendChild(r);
  });
  // Equipo
  const tt = $("cteam"); tt.innerHTML = "";
  members.forEach(m => {
    const tr = document.createElement("tr");
    const nm = td((m.display_name || "Sin nombre") + (m.user_id === user.id ? " (vos)" : ""));
    const rl = td(({ owner: "Dueño", admin: "Administrador", cashier: "Cajero" })[m.role], "n");
    const c3 = td();
    if (role === "owner" && m.user_id !== user.id) {
      const sw = document.createElement("button"); sw.type = "button"; sw.className = "chip camb"; sw.textContent = m.role === "admin" ? "Pasar a cajero" : "Pasar a admin";
      sw.onclick = async () => { const { error } = await sb.from("members").update({ role: m.role === "admin" ? "cashier" : "admin" }).eq("business_id", biz.id).eq("user_id", m.user_id); error ? aviso(errMsg(error)) : reloadRefs() };
      c3.append(sw, delBtn(async () => {
        if (!await ask("¿Sacar a " + (m.display_name || "esta persona") + " del negocio? Sus ventas quedan guardadas.")) return;
        const { error } = await sb.from("members").delete().eq("business_id", biz.id).eq("user_id", m.user_id); error ? aviso(errMsg(error)) : reloadRefs();
      }, "Sacar del equipo"));
    }
    tr.append(nm, rl, c3); tt.appendChild(tr);
  });
  cargarInvites(); renderPlan();
  // Productos
  chips($("pu"), ["Unidad", "Kilo"], () => punit, v => punit = v);
  renderCatalog();
}
async function upd(table, id, patch) {
  const { error } = await sb.from(table).update(patch).eq("id", id);
  if (error) return aviso(errMsg(error));
  reloadRefs();
}
async function reloadRefs() { await loadRefs(biz.id); startApp() }
async function cargarInvites() {
  const { data } = await sb.from("invites").select("*").eq("business_id", biz.id).is("used_by", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false });
  const box = $("cinvites"); box.innerHTML = "";
  (data || []).forEach(inv => {
    const r = document.createElement("div"); r.className = "item";
    const c = document.createElement("span"); c.className = "code"; c.textContent = inv.code;
    const d = document.createElement("span"); d.className = "mu"; d.style.flex = "1 1 120px"; d.textContent = (inv.role === "admin" ? "Administrador" : "Cajero") + " · vence " + new Date(inv.expires_at).toLocaleDateString("es-AR");
    const cp = document.createElement("button"); cp.type = "button"; cp.className = "chip camb"; cp.textContent = "Copiar";
    cp.onclick = async () => { const msg = `Te invito a la caja de ${biz.name}. Entrá a ${location.origin + location.pathname}, creá tu cuenta y usá el código ${inv.code}`; try { await navigator.clipboard.writeText(msg); toast("Invitación copiada") } catch (e) { aviso(msg) } };
    r.append(c, d, cp, delBtn(async () => { await sb.from("invites").delete().eq("code", inv.code); cargarInvites() }, "Anular código"));
    box.appendChild(r);
  });
}
// Administración de la app: códigos de alta y negocios. Solo para los administradores de la plataforma.
async function cargarAdmin() {
  if ($("adm").hidden) return;
  const [ov, uc, cs] = await Promise.all([sb.rpc("admin_overview"), sb.rpc("admin_user_count"),
    sb.from("signup_codes").select("*").is("used_by", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false })]);
  const negocios = ov.data || [];
  const activos = negocios.filter(b => b.plan === "active").length;
  const pl = (n, uno, varios) => n + " " + (n === 1 ? uno : varios);
  $("adminStats").textContent = `${pl(uc.data ?? 0, "usuario", "usuarios")} · ${pl(negocios.length, "negocio", "negocios")} · ${activos} pagando`;
  adminNegocios = negocios;
  const { data: ps } = await sb.from("platform_settings").select("*").eq("id", 1).single();
  if (ps) { $("admSlots").value = ps.founder_slots; $("admFounder").value = ps.founder_price; $("admRegular").value = ps.regular_price; $("admUy").value = ps.price_uy ?? ""; $("admEs").value = ps.price_es ?? "";
    [["admPAr", "pelu_ar"], ["admPAr1", "pelu_ar_1"], ["admPUy", "pelu_uy"], ["admPUy1", "pelu_uy_1"], ["admPEs", "pelu_es"], ["admPEs1", "pelu_es_1"]].forEach(([i, c]) => $(i).value = ps[c] ?? "") }
  const box = $("adminCodes"); box.innerHTML = "";
  (cs.data || []).forEach(sc => {
    const r = document.createElement("div"); r.className = "item";
    const c = document.createElement("span"); c.className = "code"; c.textContent = sc.code;
    const d = document.createElement("span"); d.className = "mu"; d.style.flex = "1 1 120px"; d.textContent = (sc.note ? sc.note + " · " : "") + "vence " + new Date(sc.expires_at).toLocaleDateString("es-AR");
    const cp = document.createElement("button"); cp.type = "button"; cp.className = "chip camb"; cp.textContent = "Copiar";
    cp.onclick = async () => { const msg = `Tu código de alta para la caja es ${sc.code}. Entrá a ${location.origin + location.pathname}, tocá "Crear cuenta" y después "Crear mi negocio". Tenés 7 días de prueba gratis.`; try { await navigator.clipboard.writeText(msg); toast("Mensaje copiado") } catch (e) { aviso(msg) } };
    r.append(c, d, cp, delBtn(async () => { await sb.from("signup_codes").delete().eq("code", sc.code); cargarAdmin() }, "Anular código"));
    box.appendChild(r);
  });
  pintaSugerencias(); pintaNegocios();
}
// Estado de cada negocio para el panel: pagando, en prueba, vencido o gratis.
let adminNegocios = [], adminFiltro = "Todos";
function tipoNegocio(b) {
  const pagaHasta = b.paid_until && new Date(b.paid_until) > Date.now();
  if (b.plan === "free") return "Gratis";
  if (pagaHasta) return "Pagando";
  return new Date(b.trial_ends_at) > Date.now() ? "En prueba" : "Vencidos";
}
function pintaNegocios() {
  const tipos = ["Todos", "Pagando", "En prueba", "Vencidos", "Gratis"];
  const cuenta = k => k === "Todos" ? adminNegocios.length : adminNegocios.filter(b => tipoNegocio(b) === k).length;
  chips($("adminFiltro"), tipos, () => adminFiltro, v => { adminFiltro = v; pintaNegocios() }, v => `${v} (${cuenta(v)})`);
  const negocios = adminNegocios.filter(b => adminFiltro === "Todos" || tipoNegocio(b) === adminFiltro);
  const t = $("adminBiz"); t.innerHTML = "";
  if (!negocios.length) { t.innerHTML = `<div class="mu" style="padding:10px 0">${adminNegocios.length ? "No hay negocios en este grupo" : "Todavía no hay negocios"}</div>`; return }
  negocios.forEach(b => {
    const dias = Math.ceil((new Date(b.trial_ends_at) - Date.now()) / 864e5);
    const pagaHasta = b.paid_until && new Date(b.paid_until) > Date.now();
    const estado = b.plan === "free" ? "Gratis" : b.plan === "active" && pagaHasta ? "Pagando" + (b.price ? " " + fmt(b.price) : "") + " (hasta " + new Date(b.paid_until).toLocaleDateString("es-AR") + ")"
      : b.plan === "paused" && pagaHasta ? "Canceló (usa hasta " + new Date(b.paid_until).toLocaleDateString("es-AR") + ")"
      : dias > 0 ? `Prueba: ${dias} día${dias === 1 ? "" : "s"}` : "Vencido";
    const r = document.createElement("div"); r.className = "item"; r.style.display = "block";
    const n = document.createElement("div"); n.style.fontWeight = "600"; n.textContent = b.name;
    const d = document.createElement("div"); d.className = "mu"; d.textContent = `${b.owner_email || ""} · ${estado} · ${b.sales_30d} ventas en 30 días`;
    const g = document.createElement("button"); g.type = "button"; g.className = "linkbtn"; g.style.padding = "4px 0";
    g.textContent = b.plan === "free" ? "Quitar acceso gratis" : "Dar acceso gratis";
    g.onclick = async () => {
      if (!await ask((b.plan === "free" ? "¿Quitarle el acceso gratis a " : "¿Darle acceso gratis, sin pagar, a ") + b.name + "?")) return;
      const { error } = await sb.rpc("admin_set_free", { p_business: b.business_id, p_free: b.plan !== "free" });
      if (error) return aviso(errMsg(error));
      toast("Listo"); if (b.business_id === biz.id) reloadRefs(); cargarAdmin();
    };
    // Para quien paga por transferencia: suma 30 días desde hoy (o desde lo que ya tenía pago).
    const m = document.createElement("button"); m.type = "button"; m.className = "linkbtn"; m.style.padding = "4px 0"; m.style.marginLeft = "16px";
    m.textContent = "Anotar un mes pagado"; m.hidden = b.plan === "free";
    m.onclick = async () => {
      if (!await ask("¿Anotar un mes pagado para " + b.name + "? Se suman 30 días de uso.")) return;
      const { data, error } = await sb.rpc("admin_mark_paid", { p_business: b.business_id });
      if (error) return aviso(errMsg(error));
      toast("Pagado hasta el " + new Date(data).toLocaleDateString("es-AR")); if (b.business_id === biz.id) reloadRefs(); cargarAdmin();
    };
    r.append(n, d, g, m); t.appendChild(r);
  });
}
async function pintaSugerencias() {
  const { data } = await sb.rpc("admin_suggestions");
  const box = $("adminSug"); box.innerHTML = "";
  const list = data || [];
  if (!list.length) { box.innerHTML = '<div class="mu" style="padding:10px 0">Todavía no hay sugerencias</div>'; return }
  list.forEach(x => {
    const r = document.createElement("div"); r.className = "item"; r.style.display = "block"; if (x.done) r.style.opacity = ".6";
    const b = document.createElement("div"); b.style.whiteSpace = "pre-wrap"; b.style.fontWeight = x.done ? "400" : "600"; b.textContent = x.body;
    const d = document.createElement("div"); d.className = "mu"; d.textContent = [x.business, x.email, new Date(x.created_at).toLocaleDateString("es-AR")].filter(Boolean).join(" · ");
    const row = document.createElement("div"); row.className = "row"; row.style.alignItems = "center";
    const ok = document.createElement("button"); ok.type = "button"; ok.className = "linkbtn"; ok.textContent = x.done ? "Marcar como no leída" : "Marcar como leída";
    ok.onclick = async () => { const { error } = await sb.from("suggestions").update({ done: !x.done }).eq("id", x.id); error ? aviso(errMsg(error)) : pintaSugerencias() };
    row.append(ok, delBtn(async () => { if (!await ask("¿Borrar esta sugerencia?")) return; await sb.from("suggestions").delete().eq("id", x.id); pintaSugerencias() }, "Borrar sugerencia"));
    r.append(b, d, row); box.appendChild(r);
  });
  const nuevas = list.filter(x => !x.done).length;
  $("adminStats").textContent = $("adminStats").textContent.replace(/ · \d+ sugerencias? sin leer$/, "") + (nuevas ? ` · ${nuevas} sugerencia${nuevas === 1 ? "" : "s"} sin leer` : "");
}
async function invitar(rol) {
  const { error } = await sb.from("invites").insert({ business_id: biz.id, role: rol });
  if (error) return aviso(errMsg(error));
  toast("Código creado"); cargarInvites();
}
// Ganancia sobre el costo, como la calculan los comercios: costo 100 y precio 140 = 40%.
// "1.500" = 1500, "12,5" = 12.5, "1500.5" = 1500.5
const numAR = t => { t = String(t).trim().replace(/[$\s]/g, ""); if (t.includes(",")) t = t.replace(/\./g, "").replace(",", "."); else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ""); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN };
const margen = (precio, costo) => Math.round((num(precio) - costo) / costo * 100) + "%";
async function guardarCosto(id, v) {
  const { error } = v === null ? await sb.from("product_costs").delete().eq("product_id", id)
    : await sb.from("product_costs").upsert({ product_id: id, business_id: biz.id, cost: v }, { onConflict: "product_id" });
  if (error) return aviso(errMsg(error));
  reloadRefs();
}
const filtrados = () => { const f = $("pf").value.trim().toLowerCase(); return catalog.filter(p => p.name.toLowerCase().includes(f)) };
function renderCatalog() {
  const t = $("plist2"), list = filtrados();
  pintaAumento();
  if (!list.length) return emptyRow(t, "Sin productos");
  t.innerHTML = "";
  list.forEach(p => {
    const tr = document.createElement("tr");
    const c2 = td(fmt(p.price) + (p.unit === "kg" ? " /kg" : "") + " ✎", "n"); c2.style.cursor = "pointer"; c2.title = "Cambiar precio";
    c2.onclick = async () => { const v = parseFloat(await ask("Nuevo precio de " + p.name, true, p.price)); if (v > 0) upd("products", p.id, { price: v }) };
    const co = document.createElement("span"); co.className = "costo"; co.title = "Cambiar costo";
    co.textContent = p.id in costs ? "costo " + fmt(costs[p.id]) + (costs[p.id] > 0 ? " · gana " + margen(p.price, costs[p.id]) : "") : "+ costo";
    co.onclick = async e => {
      e.stopPropagation();
      const r = await ask("Costo de " + p.name + (p.unit === "kg" ? " (por kilo)" : "") + ": lo que te sale a vos. Vacío = sin costo.", "text", p.id in costs ? String(costs[p.id]) : "");
      if (r === null) return;
      const t = String(r).trim();
      if (t === "") return guardarCosto(p.id, null);
      const v = numAR(t); if (!(v >= 0)) return aviso("Escribí un número, por ejemplo 1500.");
      guardarCosto(p.id, v);
    };
    c2.appendChild(co);
    const cs = td((hayStock(p) ? fmtStock(p) : "—") + " ✎", "n"); cs.style.cursor = "pointer"; cs.title = "Cambiar stock";
    if (hayStock(p) && num(p.stock) <= 0) cs.classList.add("sin-stock");
    cs.onclick = async () => {
      const r = await ask("Stock de " + p.name + (p.unit === "kg" ? " (en kilos)" : " (unidades)") + ". Escribí la cantidad que hay, o +10 para sumar lo que llegó. Vacío = no controlar.", "text", hayStock(p) ? String(num(p.stock)) : "");
      if (r === null) return;
      const t = String(r).trim().replace(",", ".");
      if (t === "") return upd("products", p.id, { stock: null });
      const v = parseFloat(t); if (isNaN(v)) return aviso("Escribí un número, por ejemplo 12 o +10.");
      upd("products", p.id, { stock: /^\+/.test(t) && hayStock(p) ? num(p.stock) + v : v });
    };
    const c3 = td(); c3.appendChild(delBtn(async () => { if (await ask("¿Borrar " + p.name + "?")) { const { error } = await sb.from("products").delete().eq("id", p.id); error ? aviso(errMsg(error)) : reloadRefs() } }));
    // Unidad o kilo: se puede cambiar después de cargarlo o importarlo. Las ventas ya hechas guardan su propia unidad.
    const c1 = td(p.name + (p.code ? " · " + p.code : ""));
    const un = document.createElement("span"); un.className = "costo unidad"; un.title = "Cambiar si se vende por unidad o por kilo";
    un.textContent = (p.unit === "kg" ? "por kilo" : "por unidad") + " ✎";
    un.onclick = async () => {
      const kg = p.unit !== "kg";
      let m = `¿Vender ${p.name} ${kg ? "por kilo" : "por unidad"}? El precio de ${fmt(p.price)} pasa a ser ${kg ? "por kilo" : "por unidad"}.`;
      if (hayStock(p)) m += ` El stock (${num(p.stock).toLocaleString("es-AR")}) pasa a contarse en ${kg ? "kilos" : "unidades"}: revisalo después.`;
      if (await ask(m)) upd("products", p.id, { unit: kg ? "kg" : "u" });
    };
    c1.appendChild(un);
    tr.append(c1, c2, cs, c3); t.appendChild(tr);
  });
}

// Aumentar precios por porcentaje: se aplica a los productos de la lista (filtrada o completa).
let aumRed = 10;
function pintaAumento() {
  if ($("paum").hidden) return;
  chips($("aumRed"), [1, 10, 100], () => aumRed, v => { aumRed = v; pintaAumento() }, v => v === 1 ? "Sin redondear" : "A $" + v);
  const n = filtrados().length, pct = numAR($("aumPct").value), f = $("pf").value.trim();
  const ej = filtrados()[0];
  let t = n === catalog.length ? `Se aplica a todos tus productos (${n}).` : n === 1 ? `Se aplica al único producto que coincide con "${f}".` : `Se aplica a los ${n} productos que coinciden con "${f}".`;
  if (!f) t += " Para aumentar solo algunos, escribí primero en el filtro de la lista (por ejemplo, la marca).";
  if (ej && pct > -90) t += ` Ejemplo: ${ej.name} pasa de ${fmt(ej.price)} a ${fmt(Math.max(aumRed, Math.round(ej.price * (1 + pct / 100) / aumRed) * aumRed))}.`;
  $("aumAlc").textContent = t;
}
async function aumentar() {
  const pct = numAR($("aumPct").value), list = filtrados();
  if (!(pct > -90 && pct <= 1000) || pct === 0) return aviso("Escribí el porcentaje, por ejemplo 10.");
  if (!list.length) return aviso("No hay productos en la lista.");
  if (!await ask(`¿${pct > 0 ? "Aumentar" : "Bajar"} ${Math.abs(pct)}% el precio de ${list.length === 1 ? "1 producto" : list.length + " productos"}${$("aumCosto").checked ? " y su costo" : ""}?`)) return;
  $("aumOk").disabled = true;
  const { data, error } = await sb.rpc("raise_prices", { p_business: biz.id, p_ids: list.map(p => p.id), p_pct: pct, p_step: aumRed, p_cost: $("aumCosto").checked });
  $("aumOk").disabled = false;
  if (error) return aviso(errMsg(error));
  toast(`Listo: ${data} precio${data === 1 ? "" : "s"} actualizado${data === 1 ? "" : "s"}`);
  $("aumPct").value = ""; $("paum").hidden = true; reloadRefs();
}

// Importar productos desde una planilla de Excel o CSV.
let importar = null;
async function leerImport(file) {
  const box = $("pimpRes"); box.textContent = "Leyendo " + file.name + "…"; importar = null;
  let res;
  try {
    const { leerPlanilla, armarProductos } = await import("./planilla.js?v=50");
    res = armarProductos(await leerPlanilla(file));
  } catch (e) {
    box.innerHTML = ""; const d = document.createElement("div"); d.className = "imp-err";
    d.textContent = /xls_viejo/.test(e && e.message) ? "Ese archivo es de un Excel viejo (.xls). Abrilo en Excel y guardalo como .xlsx, o descargá la planilla de ejemplo."
      : "No pude leer ese archivo. Probá guardarlo como .xlsx o .csv."; box.appendChild(d); return;
  }
  box.innerHTML = "";
  const p = document.createElement("div"); p.style.marginTop = "12px"; box.appendChild(p);
  if (res.falta) { p.className = "imp-err"; p.textContent = "No encontré la fila de títulos. La planilla tiene que tener columnas llamadas Nombre y Precio."; return }
  const { productos, errores } = res;
  const existe = x => catalog.some(c => (x.code && c.code === x.code) || c.name.trim().toLowerCase() === x.name.toLowerCase());
  const act = productos.filter(existe).length, nuevos = productos.length - act;
  p.textContent = productos.length ? `Encontré ${productos.length} producto${productos.length === 1 ? "" : "s"}: ${nuevos} nuevo${nuevos === 1 ? "" : "s"} y ${act} que ya tenías (se actualizan).` : "No encontré productos para importar.";
  if (productos.length) {
    const tb = document.createElement("table"); tb.style.marginTop = "8px";
    productos.slice(0, 5).forEach(x => { const tr = document.createElement("tr"); tr.append(td(x.name), td(fmt(x.price) + (x.unit === "kg" ? " /kg" : ""), "n"), td(x.cost !== undefined ? "costo " + fmt(x.cost) : "", "n mu")); tb.appendChild(tr) });
    const sc = document.createElement("div"); sc.className = "scroll"; sc.appendChild(tb); box.appendChild(sc);
    if (productos.length > 5) { const m = document.createElement("div"); m.className = "mu"; m.textContent = "y " + (productos.length - 5) + " más."; box.appendChild(m) }
  }
  if (errores.length) {
    const e = document.createElement("div"); e.className = "imp-err";
    e.textContent = `${errores.length} fila${errores.length === 1 ? "" : "s"} no se van a importar: ` + errores.slice(0, 4).join(" · ") + (errores.length > 4 ? " · …" : "");
    box.appendChild(e);
  }
  if (!productos.length) return;
  importar = productos;
  const b = document.createElement("button"); b.className = "btn sm"; b.id = "pimpOk"; b.textContent = `Importar ${productos.length} producto${productos.length === 1 ? "" : "s"}`;
  b.onclick = async () => {
    b.disabled = true; b.textContent = "Importando…";
    let n = 0, a = 0;
    for (let i = 0; i < importar.length; i += 500) {
      const { data, error } = await sb.rpc("import_products", { p_business: biz.id, p_rows: importar.slice(i, i + 500) });
      if (error) { b.disabled = false; b.textContent = "Probar de nuevo"; return aviso(errMsg(error) + (i ? ` Ya se importaron los primeros ${i}.` : "")) }
      n += data.nuevos; a += data.actualizados;
    }
    importar = null; box.innerHTML = ""; $("pimp").hidden = true;
    toast(`Listo: ${n} nuevo${n === 1 ? "" : "s"}, ${a} actualizado${a === 1 ? "" : "s"}`); reloadRefs();
  };
  box.appendChild(b);
}

// Sugerencias: le llegan al administrador de la app.
async function enviarSugerencia() {
  const body = $("sugTxt").value.trim();
  if (body.length < 3) return say("sugMsg", "Escribí tu sugerencia.", true);
  $("sugBtn").disabled = true;
  const { error } = await sb.from("suggestions").insert({ business_id: biz.id, body });
  $("sugBtn").disabled = false;
  if (error) return say("sugMsg", errMsg(error), true);
  $("sugTxt").value = ""; say("sugMsg", "✓ ¡Gracias! Ya nos llegó.");
}

// ---------------------------------------------------------------
// Escáner de código de barras
// ---------------------------------------------------------------
const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf", "qr_code"];
let detectorP = null;
// Usa el lector del navegador si existe (Chrome en Android); si no, uno propio que funciona en iPhone y computadoras.
function getDetector() {
  if (detectorP) return detectorP;
  detectorP = (async () => {
    if ("BarcodeDetector" in window) {
      try {
        const ok = await window.BarcodeDetector.getSupportedFormats();
        const f = FORMATS.filter(x => ok.includes(x));
        if (f.includes("ean_13")) return new window.BarcodeDetector({ formats: f });
      } catch (e) { }
    }
    if (!window.BarcodeDetectionAPI) await new Promise((res, rej) => {
      const sc = document.createElement("script"); sc.src = "vendor/barcode-detector/ponyfill.js"; sc.onload = res; sc.onerror = rej; document.head.appendChild(sc);
    });
    const api = window.BarcodeDetectionAPI;
    const wasm = new URL("vendor/barcode-detector/zxing_reader.wasm", location.href).href;
    api.prepareZXingModule({ overrides: { locateFile: (path, prefix) => path.endsWith(".wasm") ? wasm : prefix + path } });
    return new api.BarcodeDetector({ formats: FORMATS });
  })();
  detectorP.catch(() => { detectorP = null });
  return detectorP;
}
function escanear(cb) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return aviso("Este navegador no deja usar la cámara. Usá un lector de mano o escribí el código.");
  const ov = document.createElement("div"); ov.className = "scan";
  ov.innerHTML = '<div class="scan-view"><video playsinline muted autoplay></video><div class="scan-frame"></div></div><div class="scan-msg">Abriendo la cámara…</div>';
  const v = ov.querySelector("video"), msg = ov.querySelector(".scan-msg");
  const c = document.createElement("button"); c.type = "button"; c.className = "btn"; c.style.cssText = "width:auto;padding:12px 28px;margin:0"; c.textContent = "Cancelar";
  ov.appendChild(c); document.body.appendChild(ov);
  const cv = document.createElement("canvas"), ctx = cv.getContext("2d", { willReadFrequently: true });
  let stream, done = false, busy = false, timer;
  const stop = () => { done = true; clearInterval(timer); if (stream) stream.getTracks().forEach(t => t.stop()); ov.remove() };
  c.onclick = stop;
  Promise.all([
    navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }),
    getDetector()
  ]).then(async ([st, det]) => {
    if (done) { st.getTracks().forEach(t => t.stop()); return }
    stream = st; v.srcObject = st; try { await v.play() } catch (e) { }
    msg.textContent = "Apuntá al código de barras";
    timer = setInterval(async () => {
      if (busy || done || !v.videoWidth) return;
      busy = true;
      try {
        cv.width = v.videoWidth; cv.height = v.videoHeight; ctx.drawImage(v, 0, 0);
        const r = await det.detect(cv);
        if (r.length && !done) { const val = r[0].rawValue; if (navigator.vibrate) navigator.vibrate(80); stop(); cb(val) }
      } catch (e) { }
      busy = false;
    }, 250);
  }).catch(e => {
    stop();
    aviso(e && e.name === "NotAllowedError" ? "No hay permiso para usar la cámara. Activalo en la configuración del navegador para esta página."
      : e && e.name === "NotFoundError" ? "No encontramos una cámara en este dispositivo."
        : "No se pudo abrir el escáner. Revisá la conexión y probá de nuevo.");
  });
}
// Un código que no está cargado: el dueño puede darlo de alta en el momento.
async function codigoNuevo(code) {
  if (!isMgr()) { $("res").innerHTML = '<div class="mu" style="margin-top:6px">No hay un producto con el código ' + code.replace(/\D/g, "") + '. Pedile al dueño que lo cargue.</div>'; return }
  const name = await ask("El código " + code + " no está cargado. ¿Cómo se llama el producto?", "text", "");
  if (!name || !name.trim()) return;
  const price = parseFloat(await ask("Precio de " + name.trim() + " ($ por unidad)", true, ""));
  if (!(price > 0)) return;
  const { data, error } = await sb.from("products").insert({ business_id: biz.id, name: name.trim(), price, unit: "u", code }).select().single();
  if (error) return aviso(errMsg(error));
  catalog.push(data); catalog.sort((a, b) => a.name.localeCompare(b.name)); renderCatalog();
  addProd(data); toast("Producto agregado");
}

// ---------------------------------------------------------------
// Navegación y eventos
// ---------------------------------------------------------------
let tab = "venta", channel = null;
// Cada rubro ve lo suyo: la peluquería arranca en Turnos, "Vender" pasa a "Cobrar" y no ve el fiado
// (salvo que ya lo use); el comercio no ve la agenda de turnos.
function pintaRubro() {
  const p = esPelu(), tv = $("tabVenta"), tt = $("tabTurnos");
  tv.lastChild.textContent = p ? "Cobrar" : "Vender";
  if (p) tt.parentNode.insertBefore(tt, tv); else tv.parentNode.insertBefore(tv, tt);
  $("turnosCfg").hidden = !p || !isMgr();
  $("fiadoCfg").hidden = (p && !biz.fiado) || !isMgr();
  $("crubro").value = p ? "peluqueria" : "comercio";
  // Solo un comercio que ya existía puede pasarse a peluquería; a comercio ya no se vuelve.
  $("crubro").hidden = $("crubroLbl").hidden = p;
  // Los ejemplos de los campos, según el rubro.
  $("pn").placeholder = p ? "Ej: Cera para peinar" : "Ej: Gaseosa 1,5 L";
  $("nNueva").placeholder = p ? "Ej: pedir shampoo" : "Ej: pedir pan";
}
function refresh() {
  if (tab === "resumen") cargarResumen();
  else if (tab === "prov") cargarProv();
  else if (tab === "apertura") cargarAper();
  else if (tab === "balance") cargarBal();
  else if (tab === "turnos") abrirVistaT();
}
function goTab(t) {
  tab = t;
  $$("#tabs .tab").forEach(x => { const on = x.dataset.t === t; x.classList.toggle("on", on); x.setAttribute("aria-current", on ? "page" : "false") });
  ["venta", "turnos", "resumen", "apertura", "prov", "balance"].forEach(s => $(s).hidden = s !== t);
  if (t === "apertura") renderALocales();
  if (t === "prov") renderPTipo();
  refresh(); window.scrollTo({ top: 0 });
}
// Ajustes es una pantalla aparte: tapa la caja y las pestañas hasta que se vuelve.
let scrollCaja = 0;
// El panel de administración de Kovo funciona igual, en su propia pantalla.
function mostrarPantalla(cual) {
  const abierta = !$("cfgbox").hidden || !$("adminbox").hidden;
  if (cual && !abierta) scrollCaja = window.scrollY;
  $("cfgbox").hidden = cual !== "ajustes"; $("adminbox").hidden = cual !== "admin";
  $("screen-app").classList.toggle("en-ajustes", !!cual);
  $("cfg").setAttribute("aria-expanded", String(cual === "ajustes")); $("adm").setAttribute("aria-expanded", String(cual === "admin"));
  window.scrollTo({ top: cual ? 0 : scrollCaja });
  if (cual === "admin") cargarAdmin();
}
function abrir(cual) { if (history.state && history.state.pantalla) history.replaceState({ pantalla: cual }, ""); else history.pushState({ pantalla: cual }, ""); mostrarPantalla(cual) }
function cerrar() { if (history.state && history.state.pantalla) history.back(); else mostrarPantalla(null) }

// Ver la app como cajero: solo para el administrador de Kovo, para revisar lo que ven los cajeros.
let realRole = null, esAdminApp = false;
async function verComo(r) {
  role = r; mostrarPantalla(null);
  if (history.state && history.state.pantalla) history.replaceState(null, "");
  await loadRefs(biz.id); startApp(); goTab("venta");
  toast(r === "cashier" ? "Ahora ves Kovo como un cajero" : "Volviste a ver Kovo como " + (realRole === "owner" ? "dueño" : "administrador"));
}
function pintaVista() {
  const puede = esAdminApp && (realRole === "owner" || realRole === "admin"), yo = realRole === "owner" ? "Dueño" : "Administrador";
  $("vistaCard").hidden = !puede; $("vistaBanner").hidden = !puede || role === realRole;
  $("vistaVolver").textContent = "Volver a ver como " + yo.toLowerCase();
  if (puede) chips($("vistaChips"), [realRole, "cashier"], () => role, v => { if (v !== role) verComo(v) }, v => v === "cashier" ? "Cajero" : yo);
}
function wireOnce() {
  document.querySelectorAll("input[type=number]").forEach(i => i.addEventListener("wheel", () => i.blur()));
  $("monto").oninput = calc; $("paga").oninput = calc;
  $("enviar").onclick = anotarVenta; $("undo").onclick = deshacer; $("imp").onclick = () => { if (last) printTicket(last) };
  $("busq").oninput = renderResults; $("busq").onkeydown = e => { if (e.key === "Enter") enterBusq() };
  if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) { $("bcam").hidden = false; $("pcam").hidden = false }
  // Lector de mano (USB/Bluetooth): escribe muy rápido y termina con Enter. Si no hay un campo enfocado, va al buscador.
  let burst = "", lastKey = 0;
  document.addEventListener("keydown", e => {
    if (tab !== "venta" || $("prodwrap").hidden || document.querySelector(".ov,.scan")) return;
    const el = document.activeElement, typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA");
    if (typing) return;
    const now = Date.now(); if (now - lastKey > 80) burst = ""; lastKey = now;
    if (/^[0-9A-Za-z]$/.test(e.key)) burst += e.key;
    else if (e.key === "Enter" && burst.length >= 6) { e.preventDefault(); $("busq").value = burst; burst = ""; enterBusq() }
  });
  $("bcam").onclick = () => escanear(v => { $("busq").value = v; enterBusq() });
  $("pcam").onclick = () => escanear(v => { $("pc").value = v });
  $("cbus").oninput = () => { syncCli(); listaClis(false) };
  $("cbtn").onclick = () => { if (!$("cres").hidden) $("cres").hidden = true; else listaClis(true) };
  $("madd").onclick = async () => {
    const n = $("mnuevo").value.trim(); if (!n) return;
    if (!clientes.some(c => c.name === n)) {
      const { data, error } = await sb.from("clients").insert({ business_id: biz.id, name: n }).select().single();
      if (error) return aviso(errMsg(error));
      clientes.push(data); clientes.sort((a, b) => a.name.localeCompare(b.name));
    }
    $("cbus").value = n; $("mnuevo").value = ""; syncCli();
  };
  $("mnuevo").onkeydown = e => { if (e.key === "Enter") $("madd").click() };
  $("mdel").onclick = async () => {
    const c = clientes.find(x => x.name === mcli);
    if (c && await ask("¿Quitar a " + mcli + " de la lista?")) {
      const { error } = await sb.from("clients").delete().eq("id", c.id);
      if (error) return aviso(errMsg(error));
      clientes = clientes.filter(x => x.id !== c.id); $("cbus").value = ""; syncCli();
    }
  };
  dateField("vfecha", "date", chkFecha);
  dateField("dia", "date", cargarResumen);
  dateField("adia", "date", cargarAper);
  dateField("pdia", "date", cargarProv);
  dateField("bmes", "month", cargarBal);
  $("csv").onclick = () => downloadCsv("ventas-" + (isoF("dia") || hoy()) + ".csv",
    [["Fecha", "Hora", "Local", "Cliente", "Medio de pago", "Monto"]].concat(ventas.slice().reverse().map(v => [toAR(v.day), hora(v.created_at), shopName(v.shop_id), v.client_name || "", v.payment, num(v.amount)])));
  $("aenviar").onclick = guardarAper;
  chips($("ptipos"), Object.keys(TIPOS), () => ptipo, v => { ptipo = v; renderPTipo() });
  $("penviar").onclick = anotarPago;
  $("pbus").oninput = () => { syncProv(); listaProvs(false) };
  $("pbtn").onclick = () => { if (!$("pres").hidden) $("pres").hidden = true; else listaProvs(true) };
  $("padd2").onclick = async () => {
    const n = $("pnuevo").value.trim(); if (!n) return;
    if (!provs.some(c => c.name === n)) {
      const { data, error } = await sb.from("providers").insert({ business_id: biz.id, name: n }).select().single();
      if (error) return aviso(errMsg(error));
      provs.push(data); provs.sort((a, b) => a.name.localeCompare(b.name));
    }
    $("pbus").value = n; $("pnuevo").value = ""; syncProv();
  };
  $("pnuevo").onkeydown = e => { if (e.key === "Enter") $("padd2").click() };
  $("pdel").onclick = async () => {
    const c = provs.find(x => x.name === pprov);
    if (c && await ask("¿Quitar a " + pprov + " de la lista?")) {
      const { error } = await sb.from("providers").delete().eq("id", c.id);
      if (error) return aviso(errMsg(error));
      provs = provs.filter(x => x.id !== c.id); $("pbus").value = ""; syncProv();
    }
  };
  $("bdl1").onclick = () => downloadCsv("balance-" + monthRange()[0] + ".csv", balCsv);
  $("bdl2").onclick = () => {
    const f = [["Tipo", "Fecha", "Hora", "Local", "Cliente / Proveedor / Detalle", "Medio de pago", "Monto", "Productos"]];
    bsales.slice().sort((a, b) => a.created_at < b.created_at ? -1 : 1).forEach(v => f.push(["Venta", toAR(v.day), hora(v.created_at), shopName(v.shop_id), v.client_name || "", v.payment, num(v.amount), (v.items || []).map(i => i.name).join(", ")]));
    bexp.forEach(v => f.push([{ supplier: "Proveedor", tax: "Impuestos", withdrawal: "Retiro de caja" }[v.kind], toAR(v.day), "", v.shop_id ? shopName(v.shop_id) : "General", v.name || "", v.payment || "", num(v.amount), ""]));
    downloadCsv("copia-seguridad-" + monthRange()[0] + ".csv", f);
  };
  $$("#tabs .tab").forEach(b => b.onclick = () => goTab(b.dataset.t));
  $("adm").onclick = () => $("adminbox").hidden ? abrir("admin") : cerrar();
  // Al salir de Ajustes sin guardar, vuelve la apariencia guardada.
  const cerrarCfg = () => { pintaMarca(biz.color, biz.fondo, biz.logo); cerrar() };
  $("cfg").onclick = () => $("cfgbox").hidden ? abrir("ajustes") : cerrarCfg();
  $("cfgBack").onclick = cerrarCfg; $("admBack").onclick = cerrar;
  $("vistaVolver").onclick = () => verComo(realRole);
  // El botón "atrás" del celular cierra Ajustes o el panel en vez de salir de la app.
  window.addEventListener("popstate", () => mostrarPantalla(history.state && history.state.pantalla || null));
  $("cbizSave").onclick = async () => {
    const name = $("cbiz").value.trim(); if (!name) return aviso("Escribí el nombre del negocio.");
    // El país va solo si cambió, así un negocio con la base vieja igual puede cambiar el nombre.
    const cambios = { name }, pais = $("cpais").value; if (pais !== paisBiz()) cambios.pais = pais;
    const { error } = await sb.from("businesses").update(cambios).eq("id", biz.id);
    if (error) return aviso(errMsg(error));
    toast("Guardado"); reloadRefs();
  };
  $("cfiado").onchange = async () => {
    const on = $("cfiado").checked;
    const { error } = await sb.from("businesses").update({ fiado: on }).eq("id", biz.id);
    if (error) { $("cfiado").checked = !on; return aviso(errMsg(error)) }
    toast(on ? "Fiado activado: ya aparece como medio de pago" : "Fiado desactivado"); reloadRefs();
  };
  wireMarca();
  $("crubro").onchange = async () => {
    const p = $("crubro").value === "peluqueria";
    const { error } = await sb.from("businesses").update({ turnos: p }).eq("id", biz.id);
    if (error) { $("crubro").value = p ? "comercio" : "peluqueria"; return aviso(errMsg(error)) }
    toast(p ? "Listo: Kovo quedó armado para peluquería, con la pestaña Turnos" : "Listo: Kovo quedó armado para comercio"); reloadRefs();
  };
  $("cturnos").onchange = async () => {
    const on = $("cturnos").checked;
    const { error } = await sb.from("businesses").update({ turnos: on }).eq("id", biz.id);
    if (error) { $("cturnos").checked = !on; return aviso(errMsg(error)) }
    toast(on ? "Turnos activado: ya aparece la pestaña Turnos" : "Turnos desactivado"); reloadRefs();
  };
  wireTurnos(); wireNotas(); wireReservas(); wirePelu(); wireClientes(); wireEquipo();
  $("cnotas").onchange = async () => {
    const on = $("cnotas").checked;
    const { error } = await sb.from("businesses").update({ notas: on }).eq("id", biz.id);
    if (error) { $("cnotas").checked = !on; return aviso(errMsg(error)) }
    toast(on ? "Anotador activado: está en Vender" : "Anotador desactivado"); reloadRefs();
  };
  $("fdOk").onclick = anotarCobro;
  $("fdNo").onclick = () => { $("fdCobro").hidden = true; fdCli = null };
  $("fdMonto").onkeydown = e => { if (e.key === "Enter") anotarCobro() };
  $("pieSave").onclick = async () => {
    const { error } = await sb.from("businesses").update({ ticket_footer: $("pie").value.trim() }).eq("id", biz.id);
    if (error) return aviso(errMsg(error));
    toast("Mensaje guardado"); reloadRefs();
  };
  $("cshopAdd").onclick = async () => {
    const n = $("cshopNew").value.trim(); if (!n) return;
    const { error } = await sb.from("shops").insert({ business_id: biz.id, name: n, kind: "retail", position: shops.length + 1 });
    if (error) return aviso(errMsg(error));
    $("cshopNew").value = ""; reloadRefs();
  };
  $("cpayAdd").onclick = async () => {
    const n = $("cpayNew").value.trim(); if (!n) return;
    const { error } = await sb.from("payment_methods").insert({ business_id: biz.id, name: n, position: pays.length + 1 });
    if (error) return aviso(errMsg(error));
    $("cpayNew").value = ""; reloadRefs();
  };
  $("cierreShare").onclick = compartirCierre;
  $("stockAviso").onclick = () => { goTab("resumen"); setTimeout(() => $("stockCard").scrollIntoView({ behavior: "smooth", block: "start" }), 300) };
  $("planBtn").onclick = suscribir; $("planMes").onclick = pagarMes; $("planCancel").onclick = cancelarSuscripcion;
  $("admPrecios").onclick = async () => {
    const v = { founder_slots: parseInt($("admSlots").value), founder_price: parseFloat($("admFounder").value), regular_price: parseFloat($("admRegular").value) };
    if (!(v.founder_slots >= 0 && v.founder_price > 0 && v.regular_price > 0)) return aviso("Revisá los precios.");
    // Los precios de Uruguay y España van solo si la base ya los tiene (supabase/cobro-pais.sql).
    const pel = ["admPAr", "admPAr1", "admPUy", "admPUy1", "admPEs", "admPEs1"], col = ["pelu_ar", "pelu_ar_1", "pelu_uy", "pelu_uy_1", "pelu_es", "pelu_es_1"];
    if (pel.some(i => $(i).value !== "")) {
      pel.forEach((i, k) => v[col[k]] = parseFloat($(i).value));
      if (!col.every(c => v[c] > 0)) return aviso("Revisá los precios de peluquería: completá los seis.");
      if (v.pelu_ar_1 > v.pelu_ar || v.pelu_uy_1 > v.pelu_uy || v.pelu_es_1 > v.pelu_es) return aviso("En peluquería, el primer mes no puede costar más que el precio normal.");
    }
    if ($("admUy").value !== "" || $("admEs").value !== "") {
      v.price_uy = parseFloat($("admUy").value); v.price_es = parseFloat($("admEs").value);
      if (!(v.price_uy > 0 && v.price_es > 0)) return aviso("Revisá los precios de Uruguay y España.");
    }
    const { error } = await sb.from("platform_settings").update(v).eq("id", 1);
    error ? aviso(errMsg(error)) : toast("Precios guardados");
  };
  $("adminNew").onclick = async () => {
    const { error } = await sb.from("signup_codes").insert({ note: $("adminNote").value.trim() });
    if (error) return aviso(errMsg(error));
    $("adminNote").value = ""; toast("Código de alta creado"); cargarAdmin();
  };
  $("invCashier").onclick = () => invitar("cashier");
  $("invAdmin").onclick = () => invitar("admin");
  $("pf").oninput = renderCatalog;
  $("pp").addEventListener("wheel", () => $("pp").blur());
  $("pco").addEventListener("wheel", () => $("pco").blur());
  $("aumPct").addEventListener("wheel", () => $("aumPct").blur());
  $("paumBtn").onclick = () => { $("paum").hidden = !$("paum").hidden; $("pimp").hidden = true; pintaAumento() };
  $("pimpBtn").onclick = () => { $("pimp").hidden = !$("pimp").hidden; $("paum").hidden = true };
  $("aumPct").oninput = pintaAumento;
  $("aumOk").onclick = aumentar;
  $("pimpPick").onclick = () => $("pimpFile").click();
  $("pimpFile").onchange = () => { const f = $("pimpFile").files[0]; $("pimpFile").value = ""; if (f) leerImport(f) };
  $("pimpModelo").onclick = () => downloadCsv("productos-kovo.csv", [["Nombre", "Precio", "Costo", "Código", "Stock", "Unidad"]].concat(esPelu()
    ? [["Corte", 8000, "", "", "", "u"], ["Cera para peinar", 6500, 4000, "7790000000017", 12, "u"]]
    : [["Queso cremoso", 12000, 8500, "", 5, "kg"], ["Gaseosa 1,5 L", 3200, 2300, "7790000000017", 24, "u"]]));
  $("sugBtn").onclick = enviarSugerencia;
  $("padd").onclick = async () => {
    const name = $("pn").value.trim(), price = parseFloat($("pp").value), code = $("pc").value.trim(), st = $("ps").value.trim(), co = $("pco").value.trim();
    if (!name || !(price > 0)) return say("pm2", "Escribí el nombre y el precio.", true);
    if (co !== "" && !(parseFloat(co) >= 0)) return say("pm2", "El costo tiene que ser un número.", true);
    const { data, error } = await sb.from("products").insert({ business_id: biz.id, name, price, unit: punit === "Kilo" ? "kg" : "u", code, stock: st === "" ? null : parseFloat(st) }).select().single();
    if (error) return say("pm2", errMsg(error), true);
    if (co !== "") { const r = await sb.from("product_costs").insert({ product_id: data.id, business_id: biz.id, cost: parseFloat(co) }); if (r.error) aviso(errMsg(r.error)) }
    $("pn").value = ""; $("pp").value = ""; $("pc").value = ""; $("ps").value = ""; $("pco").value = ""; say("pm2", "✓ Producto agregado"); reloadRefs();
  };
  aplicarAncho();
  // Actualización en vivo del resumen cuando otro dispositivo anota algo
  if (isMgr() && sb.channel) {
    let t = null;
    const bump = () => { clearTimeout(t); t = setTimeout(refresh, 400) };
    channel = sb.channel("caja-" + biz.id);
    if (biz.notas) channel.on("postgres_changes", { event: "*", schema: "public", table: "notas", filter: "business_id=eq." + biz.id }, () => cargarNotas());
    if (biz.turnos) channel.on("postgres_changes", { event: "*", schema: "public", table: "turnos", filter: "business_id=eq." + biz.id }, () => { if (tab === "turnos") pedirTurnos() });
    if (biz.turnos) channel.on("postgres_changes", { event: "*", schema: "public", table: "espera", filter: "business_id=eq." + biz.id }, () => { if (tab === "turnos") pedirTurnos() });
    if (biz.fiado) channel.on("postgres_changes", { event: "*", schema: "public", table: "fiados", filter: "business_id=eq." + biz.id }, () => { bump(); cargarFiado() });
    ["sales", "expenses", "openings"].forEach(tb => channel.on("postgres_changes", { event: "*", schema: "public", table: tb, filter: "business_id=eq." + biz.id }, bump));
    channel.subscribe();
  }
}

// ---------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------
// Sin internet, Supabase no puede renovar la sesión: se usa la que quedó guardada en el celular.
function usuarioGuardado() {
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (/^sb-.+-auth-token$/.test(k)) { const s = JSON.parse(localStorage.getItem(k)); if (s && s.user) return s.user }
    }
  } catch (e) { }
  return null;
}
async function boot() {
  if (window.__SB__) sb = window.__SB__;
  else {
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
      document.body.innerHTML = '<div class="center"><div class="panel card"><h1 class="card-title">Falta configurar la base de datos</h1><p>Completá <code>js/config.js</code> con los datos de tu proyecto de Supabase. Los pasos están en el README.</p></div></div>';
      return;
    }
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/+esm");
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
  }
  const { data } = await sb.auth.getSession();
  user = (data.session && data.session.user) || (!navigator.onLine ? usuarioGuardado() : null);
  addEventListener("online", subirPendientes); addEventListener("offline", pintaRed);
  setInterval(subirPendientes, 30e3);
  if (user) await enter(); else show("auth");
  sb.auth.onAuthStateChange(async (ev, session) => {
    if (ev === "PASSWORD_RECOVERY") {
      const p = await ask("Escribí tu nueva contraseña (mínimo 8 caracteres)", "text", "");
      if (p && p.length >= 8) { const { error } = await sb.auth.updateUser({ password: p }); aviso(error ? errMsg(error) : "Contraseña cambiada.") }
    }
    const u = session && session.user;
    if (u && (!user || u.id !== user.id)) { user = u; await enter() }
    if (!u && user) { user = null; show("auth") }
  });
}
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => { });
iniciarInstalar();
boot();
