// Prueba el cobro por país: Uruguay con el Mercado Pago de Uruguay y España con Stripe, con servicios falsos.
// Uso: node tests/cobro-pais.test.mjs
import { crearSuscripcion, procesarAviso, procesarAvisoStripe } from "../supabase/functions/_shared/mp.js";
import { firmaValida } from "../supabase/functions/_shared/stripe.js";

const fails = [];
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) fails.push(msg) };
const env = { SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "anon", SUPABASE_SERVICE_ROLE_KEY: "sb_secret_x", MP_ACCESS_TOKEN: "AR-TOKEN", MP_ACCESS_TOKEN_UY: "UY-TOKEN", STRIPE_SECRET_KEY: "sk_test_1" };
const B = "11111111-2222-3333-4444-555555555555";

function falso({ pais = "UY", cobro = null, precio = 600, trial = Date.now() + 5 * 864e5, sub = {}, sesion = {} } = {}) {
  const calls = [];
  const biz = { id: B, name: "Pelu Flor", trial_ends_at: new Date(trial).toISOString(), mp_preapproval_id: "sub-1", mp_status: "authorized", pais, cobro_pais: cobro };
  const fetch = async (url, opts = {}) => {
    const form = opts.headers && /form-urlencoded/.test(opts.headers["Content-Type"] || "");
    const body = opts.body ? (form ? Object.fromEntries(new URLSearchParams(opts.body)) : JSON.parse(opts.body)) : null;
    calls.push({ url, method: opts.method || "GET", body, headers: opts.headers });
    const ok = j => ({ ok: true, status: 200, text: async () => JSON.stringify(j) });
    if (url.endsWith("/auth/v1/user")) return ok({ id: "u1", email: "flor@uy.com" });
    if (url.endsWith("/rpc/my_role")) return ok("owner");
    if (url.includes("/rest/v1/businesses?")) return ok([biz]);
    if (url.endsWith("/rpc/subscription_price")) return ok(precio);
    if (/\/rpc\/(mp_attach|mp_apply|mp_pay_month)$/.test(url)) return ok(true);
    if (url === "https://api.mercadopago.com/preapproval") return ok({ id: "pre-uy", init_point: "https://mp.uy/pre-uy" });
    if (url === "https://api.mercadopago.com/checkout/preferences") return ok({ id: "pref-uy", init_point: "https://mp.uy/pref" });
    if (url.includes("api.mercadopago.com/preapproval/")) return ok({ id: "pre-uy", status: "authorized", external_reference: B, next_payment_date: "2027-01-20T10:00:00.000-03:00", summarized: { charged_quantity: 0 } });
    if (url === "https://api.stripe.com/v1/checkout/sessions") return ok({ id: "cs_1", url: "https://checkout.stripe.com/cs_1" });
    if (url.includes("api.stripe.com/v1/checkout/sessions/")) return ok({ id: "cs_1", mode: "subscription", subscription: "sub_1", payment_status: "paid", amount_total: 1500, metadata: { business_id: B }, ...sesion });
    if (url.includes("api.stripe.com/v1/subscriptions/") && opts.method === "DELETE") return ok({ id: "sub_1", status: "canceled" });
    if (url.includes("api.stripe.com/v1/subscriptions/")) return ok({ id: "sub_1", status: "active", metadata: { business_id: B }, items: { data: [{ current_period_end: 1800000000, price: { unit_amount: 1500 } }] }, ...sub });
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
{ // España: Stripe en euros
  const f = falso({ pais: "ES", precio: 15 });
  const out = await pide(f, "suscribir");
  const s = llamado(f.calls, "/v1/checkout/sessions");
  check(out.status === 200 && out.body.init_point === "https://checkout.stripe.com/cs_1", "España se suscribe con Stripe");
  check(s.body.mode === "subscription" && s.body["line_items[0][price_data][currency]"] === "eur" && s.body["line_items[0][price_data][unit_amount]"] === "1500" && s.body["line_items[0][price_data][recurring][interval]"] === "month", "15 € por mes");
  check(s.body["subscription_data[metadata][business_id]"] === B && Number(s.body["subscription_data[trial_end]"]) > Date.now() / 1000, "con el negocio, y el primer cobro cuando termina la prueba");
  const f2 = falso({ pais: "ES", precio: 15, trial: Date.now() + 864e5 });
  await pide(f2, "suscribir");
  check(!llamado(f2.calls, "/v1/checkout/sessions").body["subscription_data[trial_end]"], "si falta menos de 2 días de prueba, cobra enseguida");
  const f3 = falso({ pais: "ES", precio: 15 });
  await pide(f3, "pagar_mes");
  check(llamado(f3.calls, "/v1/checkout/sessions").body.mode === "payment", "pagar un mes es un pago único de Stripe");
  const f4 = falso({ pais: "ES", cobro: "ES" });
  const c = await pide(f4, "cancelar");
  check(c.body.status === "cancelled" && f4.calls.some(x => x.method === "DELETE"), "cancelar da de baja la suscripción en Stripe");
  check(llamado(f4.calls, "/rpc/mp_apply").body.p_status === "cancelled", "y lo anota en el negocio");
}
{ // Avisos de Stripe
  let f = falso({ pais: "ES" });
  let out = await procesarAvisoStripe({ env, fetch: f.fetch, body: { type: "checkout.session.completed", data: { object: { id: "cs_1" } } } });
  check(llamado(f.calls, "/rpc/mp_attach").body.p_preapproval === "sub_1" && llamado(f.calls, "/rpc/mp_attach").body.p_price === 15, "al terminar el pago guarda la suscripción y el precio");
  const ap = llamado(f.calls, "/rpc/mp_apply").body;
  check(out.body.status === "authorized" && ap.p_next === new Date(1800000000e3).toISOString(), "y la marca activa hasta el fin del período");
  f = falso({ pais: "ES", sesion: { mode: "payment", subscription: null } });
  out = await procesarAvisoStripe({ env, fetch: f.fetch, body: { type: "checkout.session.completed", data: { object: { id: "cs_1" } } } });
  check(llamado(f.calls, "/rpc/mp_pay_month").body.p_amount === 15 && out.body.mes, "un mes pagado suma 30 días");
  f = falso({ pais: "ES", sub: { status: "past_due" } });
  out = await procesarAvisoStripe({ env, fetch: f.fetch, body: { type: "invoice.payment_failed", data: { object: { subscription: "sub_1" } } } });
  check(out.body.status === "paused", "si no pudo cobrar la cuota, queda pausada");
  f = falso({ pais: "ES" });
  out = await procesarAvisoStripe({ env, fetch: f.fetch, body: { type: "customer.created", data: { object: {} } } });
  check(out.body.ignorado === "customer.created" && !llamado(f.calls, "/rpc/mp_apply"), "los avisos que no importan se ignoran");
}
{ // Firma de Stripe
  const sec = "whsec_prueba", raw = '{"type":"x"}', t = Math.floor(Date.now() / 1000);
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(sec), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const hex = [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(`${t}.${raw}`)))].map(x => x.toString(16).padStart(2, "0")).join("");
  check(await firmaValida(raw, `t=${t},v1=${hex}`, sec), "acepta un aviso firmado por Stripe");
  check(!await firmaValida(raw + " ", `t=${t},v1=${hex}`, sec) && !await firmaValida(raw, `t=${t - 3600},v1=${hex}`, sec), "rechaza uno cambiado o viejo");
}
if (fails.length) { console.log(`\n${fails.length} fallaron`); process.exit(1) }
console.log("\nTodo bien");
