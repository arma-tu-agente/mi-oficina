// La invitación viaja después de «#»: nunca llega a los registros del servidor. Se copia al formulario, se borra de la barra y se saluda por el nombre.
const t = location.hash.slice(1) || sessionStorage.getItem('invitacion') || ''; sessionStorage.setItem('invitacion', t); document.getElementById('t').value = t; history.replaceState(null, '', location.pathname);
const saludo = document.getElementById('saludo'), quien = document.getElementById('quien');
if (t) fetch('/api/invitacion', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: t }) }).then(async (r) => {
  if (!r.ok) { if (!document.querySelector('.aviso')) quien.textContent = 'Este enlace ya se usó o venció. Pídele uno nuevo a quien lidera la oficina.'; return; }
  const d = await r.json(); saludo.textContent = `¡Hola, ${d.nombre}!`; quien.textContent = `Te invitaron a «${d.oficina}». Tu usuario es «${d.usuario}»: anótalo, lo vas a usar para entrar. Ahora crea tu clave.`; document.getElementById('usr').value = d.usuario;
  // ya tenía una clave: este es un enlace nuevo. Se le pide la anterior o su código de recuperación para seguir con lo suyo.
  if (d.tenia) { saludo.textContent = `Clave nueva para ${d.nombre}`; quien.textContent = `Quien lidera «${d.oficina}» te mandó un enlace nuevo. Tu usuario sigue siendo «${d.usuario}».`; document.getElementById('antes').hidden = false; }
}).catch(() => {});
else quien.textContent = 'Abre el enlace de tu invitación completo: le falta la parte que viene después de «#».';
