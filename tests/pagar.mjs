// Prueba la página de pago de Paddle (España): abre el checkout con el pago que creó Kovo, o explica por qué no puede.
// Uso: node tests/pagar.mjs
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml" };
const server = createServer(async (req, res) => {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname).replace(/\/$/, "/index.html");
  const p = u.startsWith("/app/") ? join(root, u.slice(5)) : u.startsWith("/icons/") ? join(root, u) : join(root, "sitio", u);
  try { res.writeHead(200, { "content-type": types[extname(p)] || "application/octet-stream" }); res.end(await readFile(p)) }
  catch { res.writeHead(404); res.end() }
}).listen(0);
const base = `http://localhost:${server.address().port}/`;
const fails = [];
const check = (ok, msg) => { console.log((ok ? "ok   " : "FAIL ") + msg); if (!ok) fails.push(msg) };
// Paddle.js falso: anota lo que le pide la página.
const paddleFalso = `window.__pd = {}; window.Paddle = { Environment: { set: e => __pd.env = e }, Initialize: o => __pd.init = o, Checkout: { open: o => __pd.open = o } };`;
const browser = await chromium.launch();
const nueva = async token => {
  const p = await browser.newPage();
  await p.route(/cdn\.paddle\.com/, r => r.fulfill({ contentType: "text/javascript", body: paddleFalso }));
  if (token) await p.route(/\/app\/js\/config\.js/, async r => r.fulfill({ contentType: "text/javascript", body: (await readFile(join(root, "js/config.js"), "utf8")).replace('PADDLE_CLIENT_TOKEN = ""', `PADDLE_CLIENT_TOKEN = "${token}"`) }));
  return p;
};
let p = await nueva("");
await p.goto(base + "pagar/?txn=txn_01abc&email=flor%40es.com");
await p.waitForFunction(() => document.getElementById("pTit").textContent !== "Abriendo el pago…");
check((await p.textContent("#pTxt")).includes("todavía no está activo"), "sin el token de Paddle, avisa que el pago desde España no está activo");
p = await nueva("test_abc");
await p.goto(base + "pagar/?txn=txn_01abc&email=flor%40es.com&vuelta=suscripcion%3Dok");
await p.waitForFunction(() => window.__pd && window.__pd.open);
const pd = await p.evaluate(() => window.__pd);
check(pd.open.transactionId === "txn_01abc" && pd.open.customer.email === "flor@es.com", "abre el checkout de Paddle con el pago y el email");
check(pd.env === "sandbox" && pd.init.token === "test_abc" && pd.init.checkout.settings.successUrl.endsWith("/app/?suscripcion=ok"), "con un token de prueba usa el entorno de prueba y vuelve a la caja");
p = await nueva("live_abc");
await p.goto(base + "pagar/");
await p.waitForFunction(() => document.getElementById("pTit").textContent !== "Abriendo el pago…");
check((await p.textContent("#pTit")).includes("No se pudo") && !(await p.evaluate(() => window.__pd.open)), "sin un pago en el link no abre nada");
await browser.close(); server.close();
if (fails.length) { console.log(`\n${fails.length} fallaron`); process.exit(1) }
console.log("\nTodo bien");
