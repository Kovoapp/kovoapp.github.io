// Cobro con Stripe, para los negocios de España (en euros). JavaScript común, se prueba con Node: tests/mp.test.mjs.
// Necesita el secreto STRIPE_SECRET_KEY (sk_live_... o sk_test_...) de la cuenta de Stripe de España.
// Se guarda en las mismas columnas que Mercado Pago: mp_preapproval_id es el id de la suscripción
// de Stripe y mp_status usa los mismos estados (pending, authorized, paused, cancelled).
const API = "https://api.stripe.com/v1";
const SITIO = "https://appkovo.com/app/";
const res = (status, body) => ({ status, body });

// Stripe recibe los datos como formulario: { a: { b: 1 } } → a[b]=1
function form(obj, pre = "", out = new URLSearchParams()) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null || v === "") continue;
    const key = pre ? `${pre}[${k}]` : k;
    if (typeof v === "object") form(v, key, out); else out.append(key, String(v));
  }
  return out;
}

function cliente(env, fetchFn) {
  return async (path, opts = {}) => {
    const r = await fetchFn(API + path, {
      method: opts.method || "GET",
      headers: { Authorization: "Bearer " + env.STRIPE_SECRET_KEY, "Content-Type": "application/x-www-form-urlencoded" },
      body: opts.body ? form(opts.body).toString() : undefined,
    });
    const t = await r.text(); let j; try { j = t ? JSON.parse(t) : null } catch { j = t }
    if (!r.ok) throw Object.assign(new Error(`stripe ${r.status}: ${(j && j.error && j.error.message) || ""}`), { status: r.status });
    return j;
  };
}

// Estado de Stripe → el mismo que usa Mercado Pago en la base.
const ESTADO = { active: "authorized", trialing: "authorized", past_due: "paused", unpaid: "paused", paused: "paused", canceled: "cancelled", incomplete_expired: "cancelled" };
const estado = s => ESTADO[s] || "pending";
// Fin del período pagado (en las versiones nuevas de la API está en el ítem de la suscripción).
const finPeriodo = sub => {
  const t = sub.current_period_end || (sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].current_period_end) || sub.trial_end;
  return t ? new Date(t * 1000).toISOString() : null;
};

const precioDe = sub => { const p = sub.items && sub.items.data && sub.items.data[0] && sub.items.data[0].price; return p && p.unit_amount != null ? p.unit_amount / 100 : null };
async function aplicar(db, sub) {
  const b = sub.metadata && sub.metadata.business_id;
  if (!b) return { ignorado: "sin_negocio" };
  const ok = await db("/rest/v1/rpc/mp_apply", { method: "POST", body: { p_business: b, p_preapproval: sub.id, p_status: estado(sub.status), p_next: finPeriodo(sub) } });
  return { ok, status: estado(sub.status) };
}

// Suscribir, pagar un mes, cancelar o revisar, para un negocio de España.
export async function crear({ env, fetch: fetchFn, db, biz, user, body }) {
  if (!env.STRIPE_SECRET_KEY) return res(500, { error: "falta_stripe" });
  const st = cliente(env, fetchFn);
  const b = biz.id, sitio = env.SITE_URL || SITIO;

  if (body.action === "revisar" || body.action === "cancelar") {
    if (!biz.mp_preapproval_id) return res(400, { error: "sin_suscripcion" });
    const path = `/subscriptions/${encodeURIComponent(biz.mp_preapproval_id)}`;
    if (body.action === "revisar") return res(200, await aplicar(db, await st(path)));
    // Si ya no existe en esta cuenta, solo se anota en el negocio.
    const actual = await st(path).catch(e => { if ([400, 404].includes(e.status)) return null; throw e });
    let s = "cancelled";
    if (actual && actual.status !== "canceled") s = estado((await st(path, { method: "DELETE" })).status);
    await db("/rest/v1/rpc/mp_apply", { method: "POST", body: { p_business: b, p_preapproval: biz.mp_preapproval_id, p_status: s, p_next: null } });
    return res(200, { ok: true, status: s });
  }

  const price = Number(await db("/rest/v1/rpc/subscription_price", { method: "POST", body: { b } }));
  const email = (body.payer_email || user.email || "").trim() || undefined;
  const item = (recurring) => ({ quantity: 1, price_data: { currency: "eur", unit_amount: Math.round(price * 100), product_data: { name: `Kovo · ${recurring ? "mensual" : "1 mes"} · ${biz.name}`.slice(0, 120) }, ...(recurring ? { recurring: { interval: "month" } } : {}) } });

  if (body.action === "pagar_mes") {
    const s = await st("/checkout/sessions", { method: "POST", body: {
      mode: "payment", locale: "es", customer_email: email, client_reference_id: b,
      line_items: { 0: item(false) }, metadata: { business_id: b, tipo: "mes" },
      success_url: sitio + "?pago=ok", cancel_url: sitio,
    } });
    return res(200, { init_point: s.url, price });
  }
  // Durante la prueba gratis, el primer cobro es cuando termina (Stripe pide que falten al menos 2 días).
  const fin = biz.trial_ends_at ? Math.floor(new Date(biz.trial_ends_at) / 1000) : 0;
  const s = await st("/checkout/sessions", { method: "POST", body: {
    mode: "subscription", locale: "es", customer_email: email, client_reference_id: b,
    line_items: { 0: item(true) },
    subscription_data: { metadata: { business_id: b }, trial_end: fin - Date.now() / 1000 > 2 * 86400 + 600 ? fin : undefined },
    metadata: { business_id: b, tipo: "suscripcion" },
    success_url: sitio + "?suscripcion=ok", cancel_url: sitio,
  } });
  return res(200, { init_point: s.url, price });
}

// Avisos de Stripe. No se confía en lo que trae el aviso: se vuelve a consultar a Stripe con nuestra clave.
export async function procesarAviso({ env, fetch: fetchFn, db, body }) {
  if (!env.STRIPE_SECRET_KEY) return res(500, { error: "falta_stripe" });
  const st = cliente(env, fetchFn);
  const tipo = String((body && body.type) || ""), obj = (body && body.data && body.data.object) || {};
  const buscar = path => st(path).catch(e => { if (e.status === 404) return null; throw e });

  if (tipo === "checkout.session.completed" || tipo === "checkout.session.async_payment_succeeded") {
    const s = obj.id && await buscar(`/checkout/sessions/${encodeURIComponent(obj.id)}`);
    const b = s && s.metadata && s.metadata.business_id;
    if (!b) return res(200, { ignorado: "sin_negocio" });
    if (s.mode === "payment") {
      if (s.payment_status !== "paid") return res(200, { ignorado: s.payment_status });
      const ok = await db("/rest/v1/rpc/mp_pay_month", { method: "POST", body: { p_business: b, p_payment: "stripe-" + s.id, p_amount: s.amount_total / 100 } });
      return res(200, { ok, mes: true });
    }
    const sub = s.subscription && await buscar(`/subscriptions/${encodeURIComponent(typeof s.subscription === "string" ? s.subscription : s.subscription.id)}`);
    if (!sub) return res(200, { ignorado: "sin_suscripcion" });
    await db("/rest/v1/rpc/mp_attach", { method: "POST", body: { p_business: b, p_preapproval: sub.id, p_price: precioDe(sub) } });
    return res(200, await aplicar(db, sub));
  }
  let subId = null;
  if (/^customer\.subscription\./.test(tipo)) subId = obj.id;
  else if (/^invoice\.(paid|payment_failed)$/.test(tipo)) subId = obj.subscription || (obj.parent && obj.parent.subscription_details && obj.parent.subscription_details.subscription);
  else return res(200, { ignorado: tipo });
  if (!subId) return res(200, { ignorado: "sin_suscripcion" });
  const sub = await buscar(`/subscriptions/${encodeURIComponent(typeof subId === "string" ? subId : subId.id)}`);
  if (!sub) return res(200, { ignorado: "no_existe" });
  return res(200, await aplicar(db, sub));
}

// Revisa la firma del aviso (cabecera Stripe-Signature) con STRIPE_WEBHOOK_SECRET (whsec_...).
// Aunque igual se vuelve a consultar a Stripe, así nadie más puede hacer que la función trabaje.
export async function firmaValida(raw, cabecera, secreto, ahora = Date.now()) {
  if (!secreto) return true;
  const partes = Object.fromEntries(String(cabecera || "").split(",").map(p => p.split("=")).filter(p => p.length === 2).map(([k, v]) => [k.trim(), v]));
  const firmas = String(cabecera || "").split(",").filter(p => p.trim().startsWith("v1=")).map(p => p.trim().slice(3));
  const t = Number(partes.t);
  if (!t || !firmas.length || Math.abs(ahora / 1000 - t) > 600) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${t}.${raw}`)));
  const hex = [...mac].map(x => x.toString(16).padStart(2, "0")).join("");
  return firmas.includes(hex);
}
