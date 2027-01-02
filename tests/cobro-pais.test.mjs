// Prueba el cobro por país: Uruguay con el Mercado Pago de Uruguay y España con Paddle, con servicios falsos.
// Uso: node tests/cobro-pais.test.mjs
import { crearSuscripcion, procesarAviso, procesarAvisoPaddle } from "../supabase/functions/_shared/mp.js";
import { firmaValida } from "../supabase/functions/_shared/paddle.js";

const fails = [];
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) fails.push(msg) };
const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "sb_secret_x", MP_ACCESS_TOKEN: "AR-TOKEN", MP_ACCESS_TOKEN_UY: "UY-TOKEN", PADDLE_API_KEY: "pdl_test", PADDLE_PRODUCT_ID: "pro_kovo" };
const B = "11111111-2222-3333-4444-555555555555";

function falso({ pais = "UY", cobro = null, precio = 600, trial = Date.now() + 5 * 864e5, sub = {}, tx = {}, intro = false, preId = "sub-1", turnos = true, excede = null, status = "authorized" } = {}) {
  const calls = [];
  const biz = { id: B, name: "Pelu Flor", trial_ends_at: new Date(trial).toISOString(), mp_preapproval_id: preId, mp_status: status, pais, cobro_pais: cobro, intro_price: intro, turnos };
  const fetch = async (url, opts = {}) => {
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ url, method: opts.method || "GET", body, headers: opts.headers });
    const ok = j => ({ ok: true, status: 200, text: async () => JSON.stringify(j) });
    if (url.endsWith("/auth/v1/user")) return ok({ id: "u1", email: "flor@uy.com" });
    if (url.endsWith("/rpc/my_role")) return ok("owner");
    if (url.includes("/rest/v1/businesses?")) return ok([biz]);
    if (url.endsWith("/rpc/subscription_price")) return ok(precio);
    if (/\/rpc\/(mp_attach|mp_apply|mp_pay_month|mp_set_price)$/.test(url)) return ok(true);
    if (url.endsWith("/rpc/precio_normal")) return ok(125);
    if (url.endsWith("/rpc/nivel_excede")) return ok(excede);
    if (url.endsWith("/rpc/nivel_precio")) return ok(body.p_primero ? 55 : body.p_pais === "ES" ? 69 : 2290);
    if (url.endsWith("/rpc/nivel_aplicar")) return ok(null);
    if (url === "https://api.mercadopago.com/preapproval") return ok({ id: "pre-uy", init_point: "https://mp.uy/pre-uy" });
    if (url === "https://api.mercadopago.com/checkout/preferences") return ok({ id: "pref-uy", init_point: "https://mp.uy/pref" });
    if (url.includes("api.mercadopago.com/preapproval/")) return ok({ id: "pre-uy", status: "authorized", external_reference: B, next_payment_date: "2027-01-20T10:00:00.000-03:00", summarized: { charged_quantity: 0 } });
    const data = j => ok({ data: j });
    if (url === "https://api.paddle.com/transactions") return data({ id: "txn_1", status: "ready" });
    if (url.includes("api.paddle.com/transactions/")) return data({ id: "txn_1", status: "completed", subscription_id: "sub_1", custom_data: { business_id: B }, details: { totals: { total: "1500" } }, ...tx });
    if (url.includes("api.paddle.com/subscriptions/") && url.endsWith("/cancel")) return data({ id: "sub_1", status: "canceled" });
    if (url.includes("api.paddle.com/subscriptions/")) return data({ id: "sub_1", status: "active", custom_data: { business_id: B }, current_billing_period: { ends_at: "2027-02-01T00:00:00Z" }, items: [{ price: { unit_price: { amount: "1500", currency_code: "EUR" } } }], ...sub });
    throw new Error("no esperado " + url);
  };
  return { fetch, calls };
}
const llamado = (calls, fin) => calls.find(c => c.url.endsWith(fin));
const pide = (f, action) => crearSuscripcion({ env, fetch: f.fetch, authHeader: "Bearer x", body: { business_id: B, action } });

{ // Uruguay: Mercado Pago de Uruguay, en pesos uruguayos
  const f = falso();
  const out = await pide(f, "suscribir");
  const p = llamado(f.calls, "/preapproval");
  check(out.status === 200 && out.body.init_point === "https://mp.uy/pre-uy", "Uruguay se suscribe con Mercado Pago");
  check(p.headers.Authorization === "Bearer UY-TOKEN", "usando la cuenta de Uruguay");
  check(p.body.auto_recurring.currency_id === "UYU" && p.body.auto_recurring.transaction_amount === 600, "y cobra 600 pesos uruguayos por mes");
  const f2 = falso();
  await pide(f2, "pagar_mes");
  const pref = llamado(f2.calls, "/checkout/preferences").body;
  check(pref.items[0].currency_id === "UYU" && pref.notification_url.endsWith("/mp-webhook?pais=UY"), "pagar un mes también va en pesos uruguayos, y el aviso vuelve marcado como Uruguay");
}
{ // Sin la cuenta de Uruguay cargada, avisa en vez de cobrar en pesos argentinos
  const f = falso();
  const out = await crearSuscripcion({ env: { ...env, MP_ACCESS_TOKEN_UY: "" }, fetch: f.fetch, authHeader: "Bearer x", body: { business_id: B, action: "suscribir" } });
  check(out.status === 500 && out.body.error === "falta_mp_uruguay" && !llamado(f.calls, "/preapproval"), "sin la clave de Uruguay no cobra con la cuenta argentina");
}
{ // Un negocio que se suscribió en Argentina y después pasó a Uruguay cancela en la cuenta argentina
  const f = falso({ pais: "UY", cobro: "AR" });
  await pide(f, "cancelar");
  check(f.calls.filter(c => c.url.includes("mercadopago")).every(c => c.headers.Authorization === "Bearer AR-TOKEN"), "cancelar va a la cuenta donde se hizo la suscripción");
}
{ // Aviso de Uruguay
  const f = falso();
  const out = await procesarAviso({ env, fetch: f.fetch, url: "https://x/functions/v1/mp-webhook?pais=UY&type=preapproval&data.id=pre-uy", body: {} });
  check(out.body.ok && f.calls.find(c => c.url.includes("mercadopago")).headers.Authorization === "Bearer UY-TOKEN", "el aviso de Uruguay se revisa con la cuenta de Uruguay");
}
{ // España: Paddle en euros
  const f = falso({ pais: "ES", precio: 15 });
  const out = await pide(f, "suscribir");
  const t = llamado(f.calls, "/transactions");
  const it = t.body.items[0].price;
  check(out.status === 200 && out.body.init_point.startsWith("https://appkovo.com/pagar/?txn=txn_1") && out.body.init_point.includes("email=flor%40uy.com"), "España se suscribe con Paddle desde la página de pago de appkovo.com");
  check(t.headers.Authorization === "Bearer pdl_test" && it.product_id === "pro_kovo", "con la clave y el producto de Paddle");
  check(it.unit_price.amount === "1500" && it.unit_price.currency_code === "EUR" && it.billing_cycle.interval === "month", "15 € por mes");
  check(t.body.custom_data.business_id === B && it.trial_period && it.trial_period.interval === "day" && it.trial_period.frequency >= 4, "con el negocio, y el primer cobro cuando termina la prueba");
  const f2 = falso({ pais: "ES", precio: 15, trial: Date.now() - 864e5 });
  await pide(f2, "suscribir");
  check(!llamado(f2.calls, "/transactions").body.items[0].price.trial_period, "con la prueba vencida cobra enseguida");
  const f3 = falso({ pais: "ES", precio: 15 });
  const m = await pide(f3, "pagar_mes");
  check(!llamado(f3.calls, "/transactions").body.items[0].price.billing_cycle && m.body.init_point.includes("vuelta=pago%3Dok"), "pagar un mes es un pago único de Paddle");
  const f4 = falso({ pais: "ES", cobro: "ES" });
  const c = await pide(f4, "cancelar");
  check(c.body.status === "cancelled" && llamado(f4.calls, "/cancel").body.effective_from === "immediately", "cancelar da de baja la suscripción en Paddle");
  check(llamado(f4.calls, "/rpc/mp_apply").body.p_status === "cancelled", "y lo anota en el negocio");
  const f5 = falso({ pais: "ES" });
  const sinClave = await crearSuscripcion({ env: { ...env, PADDLE_API_KEY: "" }, fetch: f5.fetch, authHeader: "Bearer x", body: { business_id: B, action: "suscribir" } });
  check(sinClave.status === 500 && sinClave.body.error === "falta_paddle", "sin la clave de Paddle avisa en vez de cobrar");
}
{ // Avisos de Paddle
  let f = falso({ pais: "ES" });
  let out = await procesarAvisoPaddle({ env, fetch: f.fetch, body: { event_type: "transaction.completed", data: { id: "txn_1" } } });
  check(llamado(f.calls, "/rpc/mp_attach").body.p_preapproval === "sub_1" && llamado(f.calls, "/rpc/mp_attach").body.p_price === 15, "al terminar el pago guarda la suscripción y el precio");
  check(out.body.status === "authorized" && llamado(f.calls, "/rpc/mp_apply").body.p_next === "2027-02-01T00:00:00Z", "y la marca activa hasta el fin del período");
  f = falso({ pais: "ES", tx: { subscription_id: null } });
  out = await procesarAvisoPaddle({ env, fetch: f.fetch, body: { event_type: "transaction.completed", data: { id: "txn_1" } } });
  check(llamado(f.calls, "/rpc/mp_pay_month").body.p_amount === 15 && llamado(f.calls, "/rpc/mp_pay_month").body.p_payment === "paddle-txn_1" && out.body.mes, "un mes pagado suma 30 días");
  f = falso({ pais: "ES", sub: { status: "past_due" } });
  out = await procesarAvisoPaddle({ env, fetch: f.fetch, body: { event_type: "subscription.past_due", data: { id: "sub_1" } } });
  check(out.body.status === "paused" && !llamado(f.calls, "/rpc/mp_attach"), "si no pudo cobrar la cuota, queda pausada");
  f = falso({ pais: "ES", sub: { status: "canceled" } });
  out = await procesarAvisoPaddle({ env, fetch: f.fetch, body: { event_type: "subscription.canceled", data: { id: "sub_1" } } });
  check(out.body.status === "cancelled", "una cancelación desde Paddle queda anotada");
  f = falso({ pais: "ES" });
  out = await procesarAvisoPaddle({ env, fetch: f.fetch, body: { event_type: "customer.created", data: {} } });
  check(out.body.ignorado === "customer.created" && !llamado(f.calls, "/rpc/mp_apply"), "los avisos que no importan se ignoran");
}
{ // Peluquería en España: primer mes 100 € y después 125 €
  let f = falso({ pais: "ES", intro: true, preId: "sub_1", tx: { details: { totals: { total: "10000" } } } });
  let out = await procesarAvisoPaddle({ env, fetch: f.fetch, body: { event_type: "transaction.completed", data: { id: "txn_1" } } });
  const patch = f.calls.find(c => c.method === "PATCH");
  check(patch && patch.url.endsWith("/subscriptions/sub_1") && patch.body.items[0].price.unit_price.amount === "12500" && patch.body.proration_billing_mode === "do_not_bill", "cobrado el primer mes, la suscripción de Paddle pasa a 125 € sin cobrar nada extra");
  check(llamado(f.calls, "/rpc/mp_set_price").body.p_price === 125 && out.body.precio === 125, "y lo anota en el negocio");
  f = falso({ pais: "ES", intro: true, preId: "sub_1", tx: { details: { totals: { total: "0" } } } });
  await procesarAvisoPaddle({ env, fetch: f.fetch, body: { event_type: "transaction.completed", data: { id: "txn_1" } } });
  check(!f.calls.some(c => c.method === "PATCH"), "el aviso de la prueba gratis (sin cobro) no cambia el precio");
  f = falso({ pais: "ES", intro: false, preId: "sub_1" });
  await procesarAvisoPaddle({ env, fetch: f.fetch, body: { event_type: "transaction.completed", data: { id: "txn_1" } } });
  check(!f.calls.some(c => c.method === "PATCH"), "a quien ya paga el precio normal no le cambia nada");
}
{ // Firma de Paddle
  const sec = "pdl_ntfset_prueba", raw = '{"event_type":"x"}', t = Math.floor(Date.now() / 1000);
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(sec), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const hex = [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${t}:${raw}`)))].map(x => x.toString(16).padStart(2, "0")).join("");
  check(await firmaValida(raw, `ts=${t};h1=${hex}`, sec), "acepta un aviso firmado por Paddle");
  check(!await firmaValida(raw + " ", `ts=${t};h1=${hex}`, sec) && !await firmaValida(raw, `ts=${t - 3600};h1=${hex}`, sec), "rechaza uno cambiado o viejo");
}
{ // Cambiar de plan con la suscripción activa en Uruguay: cambia el monto en Mercado Pago, en pesos uruguayos
  const f = falso({ cobro: "UY" });
  const out = await crearSuscripcion({ env, fetch: f.fetch, authHeader: "Bearer x", body: { business_id: B, action: "cambiar_plan", nivel: "profesional" } });
  const put = f.calls.find(c => c.method === "PUT" && c.url.includes("/preapproval/"));
  const ap = llamado(f.calls, "/rpc/nivel_aplicar");
  check(out.status === 200 && put && put.body.auto_recurring.transaction_amount === 2290 && put.body.auto_recurring.currency_id === "UYU" && put.headers.Authorization === "Bearer UY-TOKEN", "cambiar de plan en Uruguay pasa la suscripción a $U 2.290");
  check(ap && ap.body.p_nivel === "profesional" && ap.body.p_price === 2290 && ap.body.p_intro === false, "y lo guarda en el negocio");
}
{ // Si todavía no pagó el primer mes, sigue con el descuento; en España cambia el precio en Paddle sin cobrar ahora
  const f = falso({ pais: "ES", cobro: "ES", intro: true });
  const out = await crearSuscripcion({ env, fetch: f.fetch, authHeader: "Bearer x", body: { business_id: B, action: "cambiar_plan", nivel: "profesional" } });
  const patch = f.calls.find(c => c.method === "PATCH" && c.url.endsWith("/subscriptions/sub-1"));
  check(out.status === 200 && patch && patch.body.items[0].price.unit_price.amount === "5500" && patch.body.proration_billing_mode === "do_not_bill", "en España cambia a 55 € (primer mes) en Paddle, sin cobrar ahora");
  check(llamado(f.calls, "/rpc/nivel_aplicar").body.p_intro === true, "y sigue marcado el descuento del primer mes");
}
{ // No deja bajar a un plan si tiene más profesionales de los que permite, ni cambiar sin suscripción
  const f = falso({ cobro: "UY", excede: "profesionales" });
  const out = await crearSuscripcion({ env, fetch: f.fetch, authHeader: "Bearer x", body: { business_id: B, action: "cambiar_plan", nivel: "esencial" } });
  check(out.status === 409 && out.body.error === "excede_profesionales" && !f.calls.some(c => c.method === "PUT"), "no baja a Esencial si tiene más profesionales");
  const f2 = falso({ cobro: "UY", status: "pending" });
  const o2 = await crearSuscripcion({ env, fetch: f2.fetch, authHeader: "Bearer x", body: { business_id: B, action: "cambiar_plan", nivel: "premium" } });
  check(o2.status === 400 && o2.body.error === "sin_suscripcion", "sin suscripción activa, el plan se elige desde la app");
  const f3 = falso({ cobro: "UY", turnos: false });
  const o3 = await crearSuscripcion({ env, fetch: f3.fetch, authHeader: "Bearer x", body: { business_id: B, action: "cambiar_plan", nivel: "premium" } });
  check(o3.status === 400 && o3.body.error === "solo_peluqueria", "los comercios no tienen planes");
}
if (fails.length) { console.log(`\n${fails.length} fallaron`); process.exit(1) }
console.log("\nTodo bien");
