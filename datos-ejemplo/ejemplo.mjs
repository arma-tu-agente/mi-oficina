// Los datos de ejemplo («Pastelería Ficticia», un negocio inventado). Se arman solos cuando no configuras tus carpetas:
//   plantilla-fuentes → fuentes   lo que leen las pantallas; se rehace cada día, con las fechas corridas a hoy ({{HOY}}, {{HOY-1}}, {{HOY+2}}…)
//   plantilla-oficina → oficina   lo de la oficina (agentes y metas); solo se copia lo que falta, nunca se pisa
// Las dos carpetas de salida están en .gitignore.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const dia = (zona, mas = 0) => new Intl.DateTimeFormat('en-CA', { timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + mas * 864e5));
const cambia = (t, zona) => t.replace(/\{\{HOY(?:([+-])(\d+))?\}\}/g, (_, s, n) => dia(zona, n ? (s === '-' ? -1 : 1) * Number(n) : 0));
function copia(de, a, zona, pisa) {
  fs.mkdirSync(a, { recursive: true });
  for (const e of fs.readdirSync(de, { withFileTypes: true })) {
    const o = path.join(de, e.name), d = path.join(a, cambia(e.name, zona));
    if (e.isDirectory()) copia(o, d, zona, pisa);
    else if (/\.(?:png|jpe?g)$/i.test(e.name)) { if (pisa || !fs.existsSync(d)) fs.copyFileSync(o, d); }
    else if (pisa || !fs.existsSync(d)) fs.writeFileSync(d, cambia(fs.readFileSync(o, 'utf8'), zona));
  }
}
export function preparaEjemplo({ fuentes, oficina, zona = 'America/Santiago' }) {
  const aqui = path.dirname(fileURLToPath(import.meta.url)), hoy = dia(zona);
  try {
    if (fuentes) { const marca = path.join(fuentes, '.dia'); let ya = ''; try { ya = fs.readFileSync(marca, 'utf8'); } catch {}
      if (ya !== hoy) { fs.rmSync(fuentes, { recursive: true, force: true }); copia(path.join(aqui, 'plantilla-fuentes'), fuentes, zona, true); fs.writeFileSync(marca, hoy); } }
    if (oficina) copia(path.join(aqui, 'plantilla-oficina'), oficina, zona, false);
  } catch (e) { console.error('datos de ejemplo sin armar:', e.message); }
}
