// Tienda online: el cliente elige productos y manda el pedido por WhatsApp al negocio.
// No tiene cuenta: solo lee lo que devuelve tienda_info (supabase/clientes.sql).
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "../app/js/config.js";

const $ = id => document.getElementById(id);
let info, carrito = {};
const fmt = n => { const t = Math.round(Number(n) || 0).toLocaleString("es-AR"); return info && info.pais === "ES" ? t + " €" : "$" + t };
// Número para wa.me con el código del país del negocio (igual que en la app).
function waNumero(tel, pais) {
  const crudo = String(tel || "").trim(); const d = crudo.replace(/\D/g, "");
  if (d.length < 8) return null;
  if (crudo.startsWith("+")) return d.startsWith("54") && !d.startsWith("549") ? "549" + d.slice(2) : d;
  if (pais === "UY") return d.startsWith("598") && d.length >= 11 ? d : "598" + d.replace(/^0/, "");
  if (pais === "ES") return d.startsWith("34") && d.length === 11 ? d : "34" + d;
  if (d.startsWith("549")) return d;
  if (d.startsWith("54")) return "549" + d.slice(2);
  return "549" + d.replace(/^0/, "");
}
const tope = p => p.stock === null || p.stock === undefined ? 99 : Math.floor(Number(p.stock));
function pintar() {
  const box = $("tProds"); box.innerHTML = "";
  info.productos.forEach(p => {
    const d = document.createElement("div"); d.className = "ti-item";
    const n = document.createElement("b"); n.textContent = p.nombre;
    const pr = document.createElement("div"); pr.className = "pr"; pr.textContent = fmt(p.precio) + (p.unidad === "kg" ? " el kilo" : "");
    d.append(n, pr);
    if (p.stock !== null && p.stock !== undefined && p.stock <= 5) { const s = document.createElement("small"); s.textContent = p.stock == 1 ? "¡Queda 1!" : "Quedan " + p.stock; d.appendChild(s) }
    const q = document.createElement("div"); q.className = "ti-q";
    const menos = document.createElement("button"); menos.type = "button"; menos.className = "chip camb"; menos.textContent = "−"; menos.setAttribute("aria-label", "Uno menos de " + p.nombre);
    const c = document.createElement("span"); c.textContent = carrito[p.id] || 0;
    const mas = document.createElement("button"); mas.type = "button"; mas.className = "chip on"; mas.textContent = "+"; mas.setAttribute("aria-label", "Uno más de " + p.nombre);
    menos.onclick = () => { carrito[p.id] = Math.max(0, (carrito[p.id] || 0) - 1); pintar() };
    mas.onclick = () => { carrito[p.id] = Math.min(tope(p), (carrito[p.id] || 0) + 1); pintar() };
    menos.disabled = !carrito[p.id]; mas.disabled = (carrito[p.id] || 0) >= tope(p);
    q.append(menos, c, mas); d.appendChild(q); box.appendChild(d);
  });
  const items = info.productos.filter(p => carrito[p.id] > 0), total = items.reduce((a, p) => a + p.precio * carrito[p.id], 0), n = items.reduce((a, p) => a + carrito[p.id], 0);
  $("tTot").firstChild.textContent = fmt(total);
  $("tTot").querySelector("small").textContent = n ? n + (n === 1 ? " producto" : " productos") : "Elegí qué querés";
  $("tPedir").disabled = !n;
}
function pedir() {
  const items = info.productos.filter(p => carrito[p.id] > 0), cli = $("tCli").value.trim(), nota = $("tNota").value.trim(), msg = $("tMsg");
  if (!items.length) return;
  if (!cli) { msg.classList.add("err"); msg.textContent = "Escribí tu nombre."; $("tCli").focus(); return }
  msg.textContent = "";
  const total = items.reduce((a, p) => a + p.precio * carrito[p.id], 0);
  const txt = "¡Hola! Quiero hacer un pedido en " + info.nombre + ":\n" + items.map(p => "• " + carrito[p.id] + " × " + p.nombre + " (" + fmt(p.precio * carrito[p.id]) + ")").join("\n") +
    "\nTotal: " + fmt(total) + "\nA nombre de: " + cli + (nota ? "\n" + nota : "");
  const url = "https://wa.me/" + waNumero(info.whatsapp, info.pais) + "?text=" + encodeURIComponent(txt);
  if (window.__DEMO__) { window.__pedido = url; msg.classList.remove("err"); msg.textContent = "En la tienda de verdad, acá se abre WhatsApp con el pedido escrito."; return }
  location.href = url;
}
async function boot() {
  let sb = window.__SB__;
  if (!sb) { const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.4/+esm"); sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { persistSession: false } }) }
  $("tDemo").hidden = !window.__DEMO__;
  const slug = new URLSearchParams(location.search).get("n") || (window.__DEMO__ ? "demo" : "");
  const { data } = slug ? await sb.rpc("tienda_info", { p_slug: slug }) : { data: null };
  $("tCarga").hidden = true;
  if (!data || !waNumero(data.whatsapp, data.pais) || !data.productos.length) { $("tCerrado").hidden = false; return }
  info = data; document.title = info.nombre + " · Tienda";
  $("tNom").textContent = info.nombre;
  $("tForm").hidden = false; $("tPie").hidden = false;
  $("tPedir").onclick = pedir; $("tCli").oninput = () => { $("tMsg").textContent = "" };
  pintar();
}
boot();
