// El código del enlace viaja después de «#»: nunca llega a los registros del servidor. Se copia al formulario y se borra de la barra.
const t = location.hash.slice(1) || sessionStorage.getItem('alta') || ''; sessionStorage.setItem('alta', t); document.getElementById('t').value = t; history.replaceState(null, '', location.pathname);
