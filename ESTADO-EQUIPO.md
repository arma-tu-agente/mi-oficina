# Estado · oficina para equipos (rama `equipo`)

Archivo de trabajo: se borra al terminar. Dice qué está hecho y qué sigue, por si la sesión se corta.

## Hecho
- Diseño, permisos y modelo de amenazas: `EQUIPO.md`.

## Sigue
1. `equipo.mjs`: personas, invitaciones, sesiones, credenciales de agentes, registro y comandos del líder.
2. `vivo.mjs` y `equipo-rutas.mjs`: presencia, avatares, SSE y las rutas con lista cerrada.
3. `conexion.mjs`: el cliente del agente por internet; `chat.mjs` lo usa si hay credencial.
4. Pruebas de seguridad (`pruebas/`).
5. Pantallas: `public/equipo.html`, `equipo.js`, `equipo-mapa.js`, `equipo.css`.
6. Guías: `GUIA-LIDER.md` y `GUIA-PERSONA.md`. Cambio mínimo en `mi-agente` (scratchpad).
7. Prueba de punta a punta en el puerto 3085 con la Pastelería Ficticia y capturas.

## Decisiones tomadas
- Modo equipo = existe `<OFICINA_DATOS>/equipo/personas.json`. Sin eso, todo sigue como hoy.
- En modo equipo las pantallas personales (Hoy, Operaciones, Studio, llamada, subidas, agenda) quedan apagadas: leen archivos de una sola persona.
- En modo equipo nadie entra sin identificarse, tampoco desde el mismo computador.
