import { PADDLE_CLIENT_TOKEN } from "../app/js/config.js";
const q = new URLSearchParams(location.search);
const txn = q.get("txn") || q.get("_ptxn"), email = q.get("email") || "";
const vuelta = /^(pago|suscripcion)=ok$/.test(q.get("vuelta") || "") ? q.get("vuelta") : "pago=ok";
const $ = id => document.getElementById(id);
const falla = t => { $("pTit").textContent = "No se pudo abrir el pago"; $("pTxt").textContent = t };

if (!txn || !/^txn_[a-z0-9]+$/i.test(txn)) falla("Falta el pago. Volvé a Kovo y tocá de nuevo el botón de pagar.");
else if (!window.Paddle || !PADDLE_CLIENT_TOKEN) falla("El pago desde España todavía no está activo. Escribinos y lo resolvemos.");
else {
  if (/^test_/.test(PADDLE_CLIENT_TOKEN)) Paddle.Environment.set("sandbox");
  Paddle.Initialize({
    token: PADDLE_CLIENT_TOKEN,
    checkout: { settings: { locale: "es", successUrl: location.origin + "/app/?" + vuelta } },
    eventCallback: e => { if (e && e.name === "checkout.closed") { $("pTit").textContent = "Pago cerrado"; $("pTxt").textContent = "Si no terminaste, volvé a Kovo y probá de nuevo." } },
  });
  Paddle.Checkout.open({ transactionId: txn, ...(email ? { customer: { email } } : {}) });
}
