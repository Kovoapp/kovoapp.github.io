// Recibe los avisos de Stripe (negocios de España): pago hecho, suscripción creada, renovada o cancelada.
// Se publica sin verificación de JWT porque la llama Stripe; revisa la firma con STRIPE_WEBHOOK_SECRET.
import { procesarAvisoStripe } from "../_shared/mp.js";
import { firmaValida } from "../_shared/stripe.js";

Deno.serve(async (req) => {
  try {
    const env = Deno.env.toObject(), raw = await req.text();
    if (!await firmaValida(raw, req.headers.get("Stripe-Signature"), env.STRIPE_WEBHOOK_SECRET)) return Response.json({ error: "firma" }, { status: 400 });
    const out = await procesarAvisoStripe({ env, fetch, body: JSON.parse(raw || "{}") });
    console.log(JSON.stringify(out.body));
    return Response.json(out.body, { status: out.status });
  } catch (e) {
    // Un error hace que Stripe vuelva a intentar más tarde.
    console.error(e);
    return Response.json({ error: String(e && e.message || e) }, { status: 500 });
  }
});
