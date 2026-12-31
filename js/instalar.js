// Instalar Kovo como app (celular, tablet o compu). En Android y en la compu el navegador lo instala con un toque;
// en iPhone y iPad Apple no lo permite, así que mostramos los pasos (Compartir → Agregar a inicio).

let pedido = null;
const instalada = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
const esApple = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const esSafariMac = () => /macintosh/i.test(navigator.userAgent) && /safari/i.test(navigator.userAgent) && !/chrome|chromium|edg/i.test(navigator.userAgent) && navigator.maxTouchPoints <= 1;

// Se puede ofrecer si el navegador avisó que se puede instalar, o si es Apple (con los pasos).
export const sePuedeInstalar = () => !instalada() && (!!pedido || esApple() || esSafariMac());

function pasos() {
  const ov = document.createElement("div"); ov.className = "ov"; ov.id = "instOv";
  const c = document.createElement("div"); c.className = "card";
  const mac = esSafariMac();
  c.innerHTML = `<h2 class="card-title">Instalar Kovo</h2>
    <ol class="inst-pasos">${mac
      ? "<li>Arriba, en el menú, tocá <b>Archivo</b>.</li><li>Elegí <b>Agregar al Dock</b>.</li>"
      : "<li>Tocá el botón <b>Compartir</b> (el cuadrado con la flecha hacia arriba), abajo o arriba de la pantalla.</li><li>Elegí <b>Agregar a inicio</b>. Si no aparece, deslizá la lista hacia abajo.</li><li>Tocá <b>Agregar</b>.</li>"}</ol>
    <p class="mu">Queda el ícono de Kovo en tu ${mac ? "Dock" : "pantalla de inicio"} y se abre como una app.</p>`;
  const b = document.createElement("button"); b.type = "button"; b.className = "btn"; b.textContent = "Entendido"; b.onclick = () => ov.remove();
  c.appendChild(b); ov.appendChild(c); ov.onclick = e => { if (e.target === ov) ov.remove() };
  document.body.appendChild(ov);
}

export async function instalar() {
  if (pedido) {
    const p = pedido; pedido = null;
    p.prompt();
    const r = await p.userChoice.catch(() => null);
    pintar();
    return r && r.outcome === "accepted";
  }
  pasos(); return false;
}

// Muestra u oculta todo lo que tenga data-instalar.
export function pintar() {
  const si = sePuedeInstalar();
  document.querySelectorAll("[data-instalar]").forEach(el => { el.hidden = !si || (el.dataset.instalar === "aviso" && localStorage.getItem("instalarNo") === "1") });
}

export function iniciarInstalar() {
  addEventListener("beforeinstallprompt", e => { e.preventDefault(); pedido = e; pintar() });
  addEventListener("appinstalled", () => { pedido = null; pintar() });
  document.querySelectorAll("[data-instalar] .inst-si, button[data-instalar]").forEach(b => b.onclick = instalar);
  document.querySelectorAll("[data-instalar] .inst-no").forEach(b => b.onclick = () => { localStorage.setItem("instalarNo", "1"); pintar() });
  pintar();
  // Desde la página (appkovo.com/app/?instalar), abre la instalación apenas se pueda.
  if (/[?&]instalar\b/.test(location.search) && !instalada()) {
    if (esApple() || esSafariMac()) pasos();
    else setTimeout(() => { if (pedido) document.querySelector("[data-instalar] .inst-si, button[data-instalar]")?.focus() }, 800);
  }
}
