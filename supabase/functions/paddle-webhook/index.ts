// Recibe los avisos de Paddle (negocios de España): pago hecho, suscripción creada, renovada o cancelada.
// Se publica sin verificación de JWT porque la llama Paddle; revisa la firma con PADDLE_WEBHOOK_SECRET.
import { procesarAvisoPaddle } from "../_shared/mp.js";
import { firmaValida } from "../_shared/paddle.js";

Deno.serve(async (req) => {
  try {
    const env = Deno.env.toObject(), raw = await req.text();
    if (!await firmaValida(raw, req.headers.get("Paddle-Signature"), env.PADDLE_WEBHOOK_SECRET)) return Response.json({ error: "firma" }, { status: 400 });
    const out = await procesarAvisoPaddle({ env, fetch, body: JSON.parse(raw || "{}") });
    console.log(JSON.stringify(out.body));
    return Response.json(out.body, { status: out.status });
  } catch (e) {
    // Un error hace que Paddle vuelva a intentar más tarde.
    console.error(e);
    return Response.json({ error: String(e && e.message || e) }, { status: 500 });
  }
});
