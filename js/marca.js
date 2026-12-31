// Apariencia propia de cada negocio: color principal, fondo claro u oscuro, y logo.
// La usan la caja (js/app.js) y la página pública de turnos (sitio/turno/turno.js).

export const COLORES = ["#1b1f3b", "#2563eb", "#0f766e", "#16a34a", "#ca8a04", "#ea580c", "#dc2626", "#db2777", "#7c3aed", "#57534e"];

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const aHex = c => "#" + c.map(x => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("");
const mezcla = (a, b, t) => { const x = hex(a), y = hex(b); return aHex(x.map((v, i) => v * t + y[i] * (1 - t))) };
const lum = h => { const [r, g, b] = hex(h).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4 }); return .2126 * r + .7152 * g + .0722 * b };
const contraste = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05) };
// Acerca el color a "hacia" hasta que se lea bien sobre "fondo".
const legible = (c, fondo, hacia) => { let t = 1; while (contraste(mezcla(c, hacia, t), fondo) < 3.2 && t > 0) t -= .05; return mezcla(c, hacia, t) };
const tinta = c => contraste(c, "#ffffff") >= contraste(c, "#1b1f3b") ? "#ffffff" : "#1b1f3b";
export const colorValido = c => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);

function vars(c, oscuro) {
  if (oscuro) {
    const ac = legible(c, "#1b1f3b", "#ffffff");
    return `--ac:${ac};--ac-ink:${tinta(ac)};--ac2:${mezcla(ac, "#1b1f3b", .2)};--ac3:${mezcla(ac, "#1b1f3b", .35)};--bg:${mezcla(c, "#11132a", .07)}`;
  }
  const ac = legible(c, "#ffffff", "#000000");
  return `--ac:${ac};--ac-ink:${tinta(ac)};--ac2:${mezcla(ac, "#ffffff", .12)};--ac3:${mezcla(ac, "#ffffff", .28)};--bg:${mezcla(c, "#f3f4f8", .05)};--logo-bg:${ac}`;
}

// fondo: "auto" (como el celular), "claro" u "oscuro". Sin color, queda el de Kovo.
export function aplicarMarca(color, fondo) {
  const r = document.documentElement;
  if (fondo === "claro") r.dataset.theme = "light"; else if (fondo === "oscuro") r.dataset.theme = "dark"; else delete r.dataset.theme;
  let st = document.getElementById("marcaSt");
  if (!colorValido(color)) { if (st) st.remove(); return }
  if (!st) { st = document.createElement("style"); st.id = "marcaSt"; document.head.appendChild(st) }
  st.textContent = `:root{${vars(color, false)}}` +
    `@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){${vars(color, true)}}}` +
    `:root[data-theme="dark"]{${vars(color, true)}}`;
}

// Achica la imagen elegida a 256 px como máximo y la devuelve como texto (data URL) para guardarla en el negocio.
export async function prepararLogo(file) {
  if (!file || !/^image\//.test(file.type)) throw new Error("logo_no_imagen");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error("logo_no_imagen")); i.src = url });
    const k = Math.min(1, 256 / Math.max(img.naturalWidth, img.naturalHeight));
    const cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
    cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
    let d = cv.toDataURL("image/webp", .85);
    if (!d.startsWith("data:image/webp")) d = cv.toDataURL("image/png");
    if (d.length > 140000) throw new Error("logo_grande");
    return d;
  } finally { URL.revokeObjectURL(url) }
}
