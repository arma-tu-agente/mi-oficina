// Qué partes de un texto del chat se vuelven enlace. Va aparte de chat.js, sin nada del navegador, para poder probarlo solo.
// Se enlaza un https:// válido y nada más. No se enlazan las direcciones de esta misma oficina que apuntan a /api/ (los archivos del chat, por ejemplo):
// un archivo se ve dentro del chat; abierto en una pestaña propia sería una página con la dirección de la oficina y el contenido de otro.
const deLaOficina = (x, anfitrion) => { if (!anfitrion || x.hostname.toLowerCase() !== String(anfitrion).toLowerCase().replace(/:\d+$/, '')) return false; let p = x.pathname; for (let i = 0; i < 3; i++) try { p = decodeURIComponent(p); } catch { return true; } return /(^|\/)api(\/|$)/i.test(p.replace(/\\/g, '/')); };
// partes('mira https://a.cl/x.', 'oficina.cl') → ['mira ', { href: 'https://a.cl/x' }, '.']
export function partes(t, anfitrion = '') {
  const out = []; let i = 0;
  for (const m of t.matchAll(/https:\/\/[^\s<>"'«»“”]+/g)) {
    let u = m[0].replace(/[.,;:!?…]+$/, ''); while (u.endsWith(')') && u.split(')').length > u.split('(').length) u = u.slice(0, -1).replace(/[.,;:!?…]+$/, '');
    let ok = false; try { const x = new URL(u); ok = x.protocol === 'https:' && x.hostname.includes('.') && !x.username && !x.password && !deLaOficina(x, anfitrion); } catch {}
    if (!ok) continue; out.push(t.slice(i, m.index), { href: u }); i = m.index + u.length;
  }
  return [...out, t.slice(i)];
}
