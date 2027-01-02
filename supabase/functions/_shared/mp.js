// Lógica de las funciones de Mercado Pago. Está en JavaScript común (sin nada de Deno)
// para poder probarla con Node: tests/mp.test.mjs.
import * as paddle from "./paddle.js";
const MP = "https://api.mercadopago.com";
export const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const SITIO = "https://appkovo.com/app/";
// Cada país cobra con su cuenta: Argentina y Uruguay con Mercado Pago (cada una en su moneda), España con Paddle.
const MONEDA = { AR: "ARS", UY: "UYU" };
const tokenDe = (env, pais) => pais === "UY" ? env.MP_ACCESS_TOKEN_UY : env.MP_ACCESS_TOKEN;

function clientes(env, fetchFn, pais = "AR") {
  const leer = async r => { const t = await r.text(); try { return t ? JSON.parse(t) : null } catch { return t } };
  const mp = async (path, opts = {}) => {
    const r = await fetchFn(MP + path, {
      method: opts.method || "GET",
      headers: { Authorization: "Bearer " + tokenDe(env, pais), "Content-Type": "application/json" },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const j = await leer(r);
    if (!r.ok) throw Object.assign(new Error(`mercadopago ${r.status}: ${(j && (j.message || j.error)) || ""}`), { status: r.status });
    return j;
  };
  // Supabase con la clave de servicio (o con la sesión del usuario si se pasa "auth").
  const db = async (path, opts = {}) => {
    const key = opts.auth ? env.SUPABASE_ANON_KEY : env.SUPABASE_SERVICE_ROLE_KEY;
    const headers = { apikey: key, "Content-Type": "application/json" };
    if (opts.auth) headers.Authorization = opts.auth;
    else if (/^eyJ/.test(key)) headers.Authorization = "Bearer " + key; // las claves viejas son JWT
    const r = await fetchFn(env.SUPABASE_URL + path, { method: opts.method || "GET", headers, body: opts.body ? JSON.stringify(opts.body) : undefined });
    const j = await leer(r);
    if (!r.ok) throw new Error(`supabase ${r.status}: ${(j && (j.message || j.msg)) || ""}`);
    return j;
  };
  return { mp, db };
}

const res = (status, body) => ({ status, body });

// La llama la app (Ajustes → Mi plan). body: { business_id, action: "suscribir" | "pagar_mes" | "cancelar" | "revisar" | "cambiar_plan", payer_email?, nivel? }
export async function crearSuscripcion({ env, fetch: fetchFn, authHeader, body }) {
  const { db } = clientes(env, fetchFn);
  if (!authHeader) return res(401, { error: "sin_sesion" });
  const b = body && body.business_id;
  if (!b) return res(400, { error: "falta_negocio" });

  let user;
  try { user = await db("/auth/v1/user", { auth: authHeader }) } catch { return res(401, { error: "sin_sesion" }) }
  const rol = await db("/rest/v1/rpc/my_role", { method: "POST", auth: authHeader, body: { b } });
  if (rol !== "owner") return res(403, { error: "solo_el_duenio" });

  const [biz] = await db(`/rest/v1/businesses?id=eq.${encodeURIComponent(b)}&select=id,name,trial_ends_at,mp_preapproval_id,mp_status,pais,cobro_pais,turnos,intro_price`);
  if (!biz) return res(404, { error: "no_existe" });
  // Revisar y cancelar van a la cuenta donde se hizo la suscripción; suscribir y pagar, a la del país de hoy.
  const pais = ["revisar", "cancelar", "cambiar_plan"].includes(body.action) ? (biz.cobro_pais || "AR") : (biz.pais || "AR");
  if (pais === "ES") return paddle.crear({ env, fetch: fetchFn, db, biz, user, body });
  if (!tokenDe(env, pais)) return res(500, { error: pais === "UY" ? "falta_mp_uruguay" : "falta_mp_access_token" });
  const { mp } = clientes(env, fetchFn, pais);
  const moneda = MONEDA[pais] || "ARS";
  const aviso = env.SUPABASE_URL + "/functions/v1/mp-webhook" + (pais === "AR" ? "" : "?pais=" + pais);

  // Revisar: le pregunta a Mercado Pago cómo está la suscripción, por si el aviso no llegó.
  if (body.action === "revisar") {
    if (!biz.mp_preapproval_id) return res(400, { error: "sin_suscripcion" });
    const pre = await mp(`/preapproval/${encodeURIComponent(biz.mp_preapproval_id)}`);
    if (pre.external_reference !== b) return res(409, { error: "otro_negocio" });
    return res(200, await aplicar(mp, db, pre, null));
  }

  // Cambiar de plan con la suscripción activa: el próximo cobro ya va con el precio del plan nuevo.
  if (body.action === "cambiar_plan") {
    const c = await paddle.cambioDePlan(db, biz, body, pais);
    if (c.error) return res(c.status, { error: c.error });
    await mp(`/preapproval/${encodeURIComponent(biz.mp_preapproval_id)}`, { method: "PUT", body: { auto_recurring: { transaction_amount: c.precio, currency_id: moneda } } });
    await db("/rest/v1/rpc/nivel_aplicar", { method: "POST", body: { p_business: b, p_nivel: c.nivel, p_price: c.precio, p_intro: c.intro } });
    return res(200, { ok: true, price: c.precio });
  }

  if (body.action === "cancelar") {
    if (!biz.mp_preapproval_id) return res(400, { error: "sin_suscripcion" });
    const path = `/preapproval/${encodeURIComponent(biz.mp_preapproval_id)}`;
    // Si ya está cancelada en Mercado Pago, o no existe en esta cuenta (por ejemplo, se creó con las
    // credenciales de prueba), no hay nada que cobrar: solo se anota en el negocio. Según el caso,
    // Mercado Pago contesta 400, 401, 403 o 404 cuando la suscripción es de otra cuenta.
    const actual = await mp(path).catch(e => { if ([400, 401, 403, 404].includes(e.status)) return null; throw e });
    let estado = "cancelled";
    if (actual && actual.status !== "cancelled") estado = (await mp(path, { method: "PUT", body: { status: "cancelled" } })).status || "cancelled";
    await db("/rest/v1/rpc/mp_apply", { method: "POST", body: { p_business: b, p_preapproval: biz.mp_preapproval_id, p_status: estado, p_next: null } });
    return res(200, { ok: true, status: estado });
  }

  const price = Number(await db("/rest/v1/rpc/subscription_price", { method: "POST", body: { b } }));

  // Pagar un mes, sin suscripción: acepta dinero en cuenta, débito, prepagas y efectivo.
  // Cuando Mercado Pago aprueba el pago, el aviso (procesarAviso) le suma 30 días al negocio.
  if (body.action === "pagar_mes") {
    const pref = await mp("/checkout/preferences", {
      method: "POST",
      body: {
        items: [{ id: "kovo-mes", title: `Kovo · 1 mes · ${biz.name}`.slice(0, 120), quantity: 1, unit_price: price, currency_id: moneda }],
        external_reference: "mes:" + b,
        payer: { email: (body.payer_email || user.email || "").trim() || undefined },
        back_urls: { success: (env.SITE_URL || SITIO) + "?pago=ok", pending: (env.SITE_URL || SITIO) + "?pago=pendiente", failure: env.SITE_URL || SITIO },
        auto_return: "approved",
        notification_url: aviso,
        statement_descriptor: "KOVO",
      },
    });
    return res(200, { init_point: pref.init_point, price });
  }
  const auto = { frequency: 1, frequency_type: "months", transaction_amount: price, currency_id: moneda };
  // Durante la prueba gratis, el primer cobro se hace cuando termina la prueba.
  if (biz.trial_ends_at && new Date(biz.trial_ends_at) - Date.now() > 10 * 60e3) auto.start_date = new Date(biz.trial_ends_at).toISOString();
  const pre = await mp("/preapproval", {
    method: "POST",
    body: {
      reason: `Kovo · ${biz.name}`.slice(0, 120),
      external_reference: b,
      payer_email: (body.payer_email || user.email || "").trim(),
      auto_recurring: auto,
      back_url: (env.SITE_URL || SITIO) + "?suscripcion=ok",
      status: "pending",
    },
  });
  await db("/rest/v1/rpc/mp_attach", { method: "POST", body: { p_business: b, p_preapproval: pre.id, p_price: price } });
  return res(200, { init_point: pre.init_point, price });
}

// La llama Mercado Pago cada vez que cambia una suscripción o se cobra una cuota.
// No se confía en lo que dice el aviso: se vuelve a consultar a Mercado Pago con nuestra clave.
export async function procesarAviso({ env, fetch: fetchFn, url, body }) {
  const q = new URL(url).searchParams;
  // Los avisos de la cuenta de Uruguay llegan con ?pais=UY (así se configura en esa cuenta).
  const pais = q.get("pais") === "UY" ? "UY" : "AR";
  if (!tokenDe(env, pais)) return res(500, { error: "falta_token_" + pais });
  const { mp, db } = clientes(env, fetchFn, pais);
  const tipo = String((body && (body.type || body.topic)) || q.get("type") || q.get("topic") || "");
  const id = String((body && body.data && body.data.id) || q.get("data.id") || q.get("id") || "");
  if (!id) return res(200, { ignorado: "sin_id" });

  // Si Mercado Pago no conoce el id (por ejemplo, el aviso de prueba "Simular notificación"), no hay nada que hacer.
  const buscar = path => mp(path).catch(e => { if (e.status === 404) return null; throw e });
  let preId, cuota = null;
  // Pago de un mes suelto (Checkout Pro): solo cuenta cuando está aprobado.
  if (tipo === "payment") {
    const pago = await buscar(`/v1/payments/${encodeURIComponent(id)}`);
    const m = pago && /^mes:([0-9a-f-]{36})$/.exec(pago.external_reference || "");
    if (!m) return res(200, { ignorado: "no_es_un_mes" });
    if (pago.status !== "approved") return res(200, { ignorado: pago.status });
    const ok = await db("/rest/v1/rpc/mp_pay_month", { method: "POST", body: { p_business: m[1], p_payment: String(pago.id), p_amount: pago.transaction_amount } });
    return res(200, { ok, mes: true });
  }
  if (/authorized_payment/.test(tipo)) { cuota = await buscar(`/authorized_payments/${encodeURIComponent(id)}`); preId = cuota && cuota.preapproval_id }
  else if (/preapproval/.test(tipo) && !/plan/.test(tipo)) preId = id;
  else return res(200, { ignorado: tipo });
  if (!preId) return res(200, { ignorado: "sin_suscripcion" });

  const pre = await buscar(`/preapproval/${encodeURIComponent(preId)}`);
  if (!pre) return res(200, { ignorado: "no_existe" });
  if (!pre.external_reference) return res(200, { ignorado: "sin_negocio" });
  return res(200, await aplicar(mp, db, pre, cuota));
}

// Anota en el negocio el estado de la suscripción que devolvió Mercado Pago.
async function aplicar(mp, db, pre, cuota) {
  const ok = await db("/rest/v1/rpc/mp_apply", {
    method: "POST",
    body: { p_business: pre.external_reference, p_preapproval: pre.id, p_status: pre.status, p_next: pre.next_payment_date || null },
  });
  // Precio del primer mes (de lanzamiento o con descuento): cobrada la primera cuota, la suscripción pasa al precio normal.
  let precio;
  const cobradas = Number((pre.summarized && pre.summarized.charged_quantity) || 0);
  if (ok && pre.status === "authorized" && (cobradas >= 1 || (cuota && cuota.status === "processed"))) {
    const [biz] = await db(`/rest/v1/businesses?id=eq.${encodeURIComponent(pre.external_reference)}&select=intro_price,pais`);
    if (biz && biz.intro_price) {
      precio = Number(await db("/rest/v1/rpc/precio_normal", { method: "POST", body: { b: pre.external_reference } }));
      await mp(`/preapproval/${encodeURIComponent(pre.id)}`, { method: "PUT", body: { auto_recurring: { transaction_amount: precio, currency_id: MONEDA[biz.pais] || "ARS" } } });
      await db("/rest/v1/rpc/mp_set_price", { method: "POST", body: { p_business: pre.external_reference, p_price: precio } });
    }
  }
  return { ok, status: pre.status, precio };
}

// Los avisos de Paddle (España) los recibe la función paddle-webhook.
export async function procesarAvisoPaddle({ env, fetch: fetchFn, body }) {
  const { db } = clientes(env, fetchFn);
  return paddle.procesarAviso({ env, fetch: fetchFn, db, body });
}
