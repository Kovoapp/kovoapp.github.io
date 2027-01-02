// Cobro con Paddle, para los negocios de España (en euros). Paddle cobra en nombre de Kovo y se encarga del IVA.
// JavaScript común, se prueba con Node: tests/cobro-pais.test.mjs.
// Secretos: PADDLE_API_KEY (de Paddle → Developer tools → Authentication), PADDLE_PRODUCT_ID (el producto "Kovo",
// pro_...), PADDLE_WEBHOOK_SECRET (del destino del webhook) y, para probar, PADDLE_SANDBOX=1.
// Se guarda en las mismas columnas que Mercado Pago: mp_preapproval_id es el id de la suscripción de Paddle (sub_...)
// y mp_status usa los mismos estados (pending, authorized, paused, cancelled).
const SITIO = "https://appkovo.com/";
const res = (status, body) => ({ status, body });

// Revisa un cambio de plan de peluquería y calcula el precio nuevo. Lo usan Mercado Pago y Paddle.
// Si todavía no pagó el primer mes, sigue con el descuento.
export async function cambioDePlan(db, biz, body, pais) {
  const nivel = body && body.nivel;
  if (!["esencial", "profesional", "premium"].includes(nivel)) return { status: 400, error: "nivel_invalido" };
  if (!biz.turnos) return { status: 400, error: "solo_peluqueria" };
  if (!biz.mp_preapproval_id || biz.mp_status !== "authorized") return { status: 400, error: "sin_suscripcion" };
  const excede = await db("/rest/v1/rpc/nivel_excede", { method: "POST", body: { b: biz.id, p_nivel: nivel } });
  if (excede) return { status: 409, error: "excede_" + excede };
  const intro = !!biz.intro_price;
  const precio = Number(await db("/rest/v1/rpc/nivel_precio", { method: "POST", body: { p_pais: pais, p_nivel: nivel, p_primero: intro } }));
  if (!(precio > 0)) return { status: 500, error: "sin_precio" };
  return { nivel, precio, intro };
}

function cliente(env, fetchFn) {
  const api = env.PADDLE_SANDBOX === "1" ? "https://sandbox-api.paddle.com" : "https://api.paddle.com";
  return async (path, opts = {}) => {
    const r = await fetchFn(api + path, {
      method: opts.method || "GET",
      headers: { Authorization: "Bearer " + env.PADDLE_API_KEY, "Content-Type": "application/json" },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    const t = await r.text(); let j; try { j = t ? JSON.parse(t) : null } catch { j = t }
    if (!r.ok) throw Object.assign(new Error(`paddle ${r.status}: ${(j && j.error && (j.error.detail || j.error.code)) || ""}`), { status: r.status });
    return j && j.data;
  };
}

// Estado de Paddle → el mismo que usa Mercado Pago en la base.
const ESTADO = { active: "authorized", trialing: "authorized", past_due: "paused", paused: "paused", canceled: "cancelled" };
const estado = s => ESTADO[s] || "pending";
const finPeriodo = sub => (sub.current_billing_period && sub.current_billing_period.ends_at) || sub.next_billed_at || null;
const negocioDe = x => x && x.custom_data && x.custom_data.business_id;

async function aplicar(db, sub) {
  const b = negocioDe(sub);
  if (!b) return { ignorado: "sin_negocio" };
  const ok = await db("/rest/v1/rpc/mp_apply", { method: "POST", body: { p_business: b, p_preapproval: sub.id, p_status: estado(sub.status), p_next: finPeriodo(sub) } });
  return { ok, status: estado(sub.status) };
}
const precioDe = sub => { const it = sub.items && sub.items[0]; const a = it && it.price && it.price.unit_price && it.price.unit_price.amount; return a != null ? Number(a) / 100 : null };

// Suscribir, pagar un mes, cancelar o revisar, para un negocio de España.
// Para pagar devuelve el link a appkovo.com/pagar/, que abre el pago de Paddle.
export async function crear({ env, fetch: fetchFn, db, biz, user, body }) {
  if (!env.PADDLE_API_KEY || !env.PADDLE_PRODUCT_ID) return res(500, { error: "falta_paddle" });
  const pd = cliente(env, fetchFn);
  const b = biz.id, sitio = env.SITE_URL ? env.SITE_URL.replace(/app\/?$/, "") : SITIO;

  if (body.action === "revisar" || body.action === "cancelar") {
    if (!biz.mp_preapproval_id) return res(400, { error: "sin_suscripcion" });
    const path = `/subscriptions/${encodeURIComponent(biz.mp_preapproval_id)}`;
    if (body.action === "revisar") return res(200, await aplicar(db, await pd(path)));
    const actual = await pd(path).catch(e => { if ([400, 404].includes(e.status)) return null; throw e });
    let s = "cancelled";
    if (actual && actual.status !== "canceled") s = estado((await pd(path + "/cancel", { method: "POST", body: { effective_from: "immediately" } })).status);
    await db("/rest/v1/rpc/mp_apply", { method: "POST", body: { p_business: b, p_preapproval: biz.mp_preapproval_id, p_status: s, p_next: null } });
    return res(200, { ok: true, status: s });
  }

  // Cambiar de plan: el próximo cobro ya va con el precio nuevo, sin cobrar nada ahora.
  if (body.action === "cambiar_plan") {
    const c = await cambioDePlan(db, biz, body, "ES");
    if (c.error) return res(c.status, { error: c.error });
    const path = `/subscriptions/${encodeURIComponent(biz.mp_preapproval_id)}`;
    const sub = await pd(path), it = sub && sub.items && sub.items[0];
    await pd(path, { method: "PATCH", body: {
      proration_billing_mode: "do_not_bill",
      items: [{ quantity: 1, price: { description: (it && it.price && it.price.description) || "Kovo · mensual", product_id: env.PADDLE_PRODUCT_ID, unit_price: { amount: String(Math.round(c.precio * 100)), currency_code: "EUR" }, billing_cycle: { interval: "month", frequency: 1 } } }],
    } });
    await db("/rest/v1/rpc/nivel_aplicar", { method: "POST", body: { p_business: b, p_nivel: c.nivel, p_price: c.precio, p_intro: c.intro } });
    return res(200, { ok: true, price: c.precio });
  }

  const price = Number(await db("/rest/v1/rpc/subscription_price", { method: "POST", body: { b } }));
  const mes = body.action === "pagar_mes";
  const p = { description: `Kovo · ${mes ? "1 mes" : "mensual"} · ${biz.name}`.slice(0, 200), product_id: env.PADDLE_PRODUCT_ID, unit_price: { amount: String(Math.round(price * 100)), currency_code: "EUR" } };
  if (!mes) {
    p.billing_cycle = { interval: "month", frequency: 1 };
    // Durante la prueba gratis, el primer cobro es cuando termina.
    const dias = biz.trial_ends_at ? Math.floor((new Date(biz.trial_ends_at) - Date.now()) / 864e5) : 0;
    if (dias >= 1) p.trial_period = { interval: "day", frequency: dias };
  }
  const tx = await pd("/transactions", { method: "POST", body: { items: [{ quantity: 1, price: p }], custom_data: { business_id: b, tipo: mes ? "mes" : "suscripcion" }, collection_mode: "automatic" } });
  const email = (body.payer_email || user.email || "").trim();
  const q = new URLSearchParams({ txn: tx.id, vuelta: mes ? "pago=ok" : "suscripcion=ok" });
  if (email) q.set("email", email);
  return res(200, { init_point: sitio + "pagar/?" + q, price });
}

// Avisos de Paddle. No se confía en lo que trae el aviso: se vuelve a consultar a Paddle con nuestra clave.
export async function procesarAviso({ env, fetch: fetchFn, db, body }) {
  if (!env.PADDLE_API_KEY) return res(500, { error: "falta_paddle" });
  const pd = cliente(env, fetchFn);
  const tipo = String((body && body.event_type) || ""), obj = (body && body.data) || {};
  const buscar = path => pd(path).catch(e => { if (e.status === 404) return null; throw e });

  if (tipo === "transaction.completed" || tipo === "transaction.paid") {
    const tx = obj.id && await buscar(`/transactions/${encodeURIComponent(obj.id)}`);
    const b = negocioDe(tx);
    if (!b) return res(200, { ignorado: "sin_negocio" });
    if (!["completed", "paid"].includes(tx.status)) return res(200, { ignorado: tx.status });
    if (!tx.subscription_id) {
      const total = Number((tx.details && tx.details.totals && tx.details.totals.total) || 0) / 100;
      const ok = await db("/rest/v1/rpc/mp_pay_month", { method: "POST", body: { p_business: b, p_payment: "paddle-" + tx.id, p_amount: total } });
      return res(200, { ok, mes: true });
    }
    obj.id = tx.subscription_id;
    // Cobrado el primer mes con descuento, los siguientes van al precio normal (sin cobrar nada ahora).
    const total = Number((tx.details && tx.details.totals && tx.details.totals.total) || 0);
    if (total > 0) {
      const leer = async () => (await db(`/rest/v1/businesses?id=eq.${encodeURIComponent(b)}&select=intro_price,mp_preapproval_id`))[0];
      const sub = await pd(`/subscriptions/${encodeURIComponent(tx.subscription_id)}`);
      let biz = await leer();
      // Si es el primer aviso de esta suscripción (sin prueba gratis), primero se guarda en el negocio.
      if (biz && biz.mp_preapproval_id !== sub.id && sub.status !== "canceled") {
        await db("/rest/v1/rpc/mp_attach", { method: "POST", body: { p_business: b, p_preapproval: sub.id, p_price: precioDe(sub) } });
        biz = await leer();
      }
      if (biz && biz.intro_price && biz.mp_preapproval_id === sub.id) {
        const precio = Number(await db("/rest/v1/rpc/precio_normal", { method: "POST", body: { b } }));
        const it = sub.items && sub.items[0];
        await pd(`/subscriptions/${encodeURIComponent(tx.subscription_id)}`, { method: "PATCH", body: {
          proration_billing_mode: "do_not_bill",
          items: [{ quantity: 1, price: { description: (it && it.price && it.price.description) || "Kovo · mensual", product_id: env.PADDLE_PRODUCT_ID, unit_price: { amount: String(Math.round(precio * 100)), currency_code: "EUR" }, billing_cycle: { interval: "month", frequency: 1 } } }],
        } });
        await db("/rest/v1/rpc/mp_set_price", { method: "POST", body: { p_business: b, p_price: precio } });
        // Ya quedó guardada; no volver a anotarla con el precio viejo.
        return res(200, { ...(await aplicar(db, await pd(`/subscriptions/${encodeURIComponent(tx.subscription_id)}`))), precio });
      }
    }
  } else if (!/^subscription\./.test(tipo)) return res(200, { ignorado: tipo });

  const sub = obj.id && await buscar(`/subscriptions/${encodeURIComponent(obj.id)}`);
  if (!sub) return res(200, { ignorado: "no_existe" });
  const b = negocioDe(sub);
  if (!b) return res(200, { ignorado: "sin_negocio" });
  // Una suscripción nueva se guarda en el negocio; las otras solo actualizan su estado.
  if (/^(transaction\.|subscription\.(created|activated))/.test(tipo) && sub.status !== "canceled")
    await db("/rest/v1/rpc/mp_attach", { method: "POST", body: { p_business: b, p_preapproval: sub.id, p_price: precioDe(sub) } });
  return res(200, await aplicar(db, sub));
}

// Revisa la firma del aviso (cabecera Paddle-Signature: "ts=...;h1=...") con PADDLE_WEBHOOK_SECRET.
export async function firmaValida(raw, cabecera, secreto, ahora = Date.now()) {
  if (!secreto) return true;
  const partes = String(cabecera || "").split(";").map(p => p.trim().split("="));
  const ts = Number((partes.find(p => p[0] === "ts") || [])[1]);
  const firmas = partes.filter(p => p[0] === "h1").map(p => p[1]);
  if (!ts || !firmas.length || Math.abs(ahora / 1000 - ts) > 600) return false;
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secreto), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${ts}:${raw}`)));
  return firmas.includes([...mac].map(x => x.toString(16).padStart(2, "0")).join(""));
}
