# Estado · oficina para equipos (rama `equipo`)

Archivo de trabajo: se borra al terminar. Dice qué está hecho y qué sigue, por si la sesión se corta.

## Hecho
- Diseño, permisos y modelo de amenazas: `EQUIPO.md`.
- `equipo.mjs`: personas, invitaciones, sesiones, credenciales de agentes, registro y comandos del líder (`node equipo.mjs`).
- `vivo.mjs` (presencia, avatares, SSE, tope de frecuencia) y `equipo-rutas.mjs` (rutas con lista cerrada). `servidor.mjs` les entrega todo cuando existe `equipo/personas.json`.
- `conexion.mjs`: el cliente del agente por la dirección; `chat.mjs` lo usa si hay credencial (`.oficina/<id>.json`).
- `pruebas/seguridad.test.mjs`: 35 pruebas (34 pasan; falta `public/equipo.js`, que todavía no existe). Correr: `node --test pruebas/`.

## Sigue
1. Pruebas que faltan: oficina pública (cookie Secure, HSTS, solo HTTPS), tope de intentos, compatibilidad con una sola persona, y `esperar` con cortes de red.
2. Pantallas: `public/equipo.html`, `equipo.js`, `equipo-mapa.js`, `equipo.css`.
3. Guías: `GUIA-LIDER.md` y `GUIA-PERSONA.md`. Cambio mínimo en `mi-agente` (scratchpad `equipo/mi-agente`).
4. Prueba de punta a punta en el puerto 3085 con la Pastelería Ficticia y capturas.

## Decisiones tomadas
- Modo equipo = existe `<OFICINA_DATOS>/equipo/personas.json`. Sin eso, todo sigue como hoy.
- En modo equipo las pantallas personales (Hoy, Operaciones, Studio, llamada, subidas, agenda) quedan apagadas: leen archivos de una sola persona.
- En modo equipo nadie entra sin identificarse, tampoco desde el mismo computador.
