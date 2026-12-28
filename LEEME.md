# Mi oficina

El detalle de todo. Para partir por primera vez, ve al [README](README.md).

Una oficina en pixel art para trabajar con tus agentes de IA. Un sitio local, en tu computador, que junta en una sola pantalla lo que hacen tus agentes, lo que espera tu respuesta y tu día. Tiene cinco pestañas: **Hoy, Oficina, Operaciones, Studio y Agente**.

- **Hoy:** tu calendario del día y de la semana, lo que espera tu sí, los interesados, las metas y un acceso rápido para grabar o subir.
- **Oficina:** un mapa con salas y tu avatar; el estado de cada sala (Disponible, No disponible, Grabando, Fuera, Descansando…) y un chat común con tus agentes. En Focus, Patio y Quincho tu avatar se sienta; en Focus puedes decir hasta qué hora. Se tocan la cafetera, la parrilla y la pizarra.
- **Operaciones:** qué hizo cada agente hoy, qué le toca después y los números.
- **Studio:** el tablero de piezas (reels, ideas, guiones) y lo que te falta grabar.
- **Agente:** la conversación con cada agente y su panel de preguntas. En el computador, la manija entre el panel y el chat cambia el ancho (doble clic vuelve al de siempre); con clic derecho en la ficha de un agente, o dejándola apretada en el teléfono, le pones un color.

La oficina **solo muestra y anota**: no publica, no envía y no gasta nada por sí sola. Lo que decides en ella queda escrito en archivos que tus agentes leen y ejecutan con sus propias reglas de aprobación.

## Instalar y correr

Necesitas **Node 22.13** o más nuevo. No hay dependencias que instalar.

```bash
git clone <este repositorio> mi-oficina && cd mi-oficina
OFICINA_DUENO="Tu nombre" node servidor.mjs
```

Abre http://127.0.0.1:3064. La primera vez muestra los **datos de ejemplo** de una pastelería inventada, armados en `datos-ejemplo/` con las fechas corridas a hoy. Para dejarla corriendo: `nohup node servidor.mjs > oficina.log 2>&1 &`.

- `?grabar=1` muestra datos inventados y tapa nombres, cuentas y montos: sirve para grabar la pantalla o mostrarla.
- `?noche=1` o `?noche=0` fija la hora del dibujo; sin eso cambia sola en la tarde y en la mañana.

## Configurar

Todo se configura con variables de entorno (ver `ajustes.mjs`):

| Variable | Qué es | Por defecto |
|---|---|---|
| `OFICINA_DUENO` | tu nombre, como te saluda la oficina | «Tu nombre» |
| `OFICINA_PUERTO` (o `PORT`) | el puerto local | 3064 |
| `OFICINA_FUENTES` | la carpeta que leen las pantallas (ver «Las fuentes») | `datos-ejemplo/fuentes` |
| `OFICINA_DATOS` | donde la oficina guarda lo suyo: chat, decisiones, metas, paneles, llamadas | `datos-ejemplo/oficina` |
| `OFICINA_TRABAJOS` | las piezas en producción, una subcarpeta con `ficha.json` por pieza | `<fuentes>/trabajos` |
| `OFICINA_EVENTOS` | el archivo de reuniones | `<fuentes>/agenda/eventos.json` |
| `OFICINA_ZONA` | tu zona horaria | la de `config/bloques.json` |
| `OFICINA_PUBLICO` | el dominio por el que llega desde internet, si la expones | vacío: solo este computador |
| `OFICINA_DOMINIO_UI` | el dominio donde viven las pantallas propias de tus agentes | vacío: no se aceptan |
| `OFICINA_CANAL_YT` | la dirección de tu canal de YouTube, para la meta de suscriptores | vacío |
| `OFICINA_CHECKLIST` | tu checklist: un texto o un programa `.py` que lo imprime | `<fuentes>/checklist.txt` |

El ritmo de tu día (bloques, focos y nombres de tus calendarios) va en `config/bloques.json`: copia `config/bloques.ejemplo.json` y ajústalo. Ese archivo queda fuera de git.

Con `OFICINA_FUENTES` y `OFICINA_DATOS` puestos, la oficina deja de usar los datos de ejemplo.

## Las fuentes

Las pantallas leen archivos que dejan tus agentes. La oficina **nunca los escribe**. Si una fuente no se puede leer, la pantalla dice «sin leer» y sigue. Los correos, teléfonos y RUT se borran en el servidor antes de mostrarse. La forma exacta de cada archivo está en `datos-ejemplo/plantilla-fuentes/`.

| En pantalla | Archivo (dentro de `OFICINA_FUENTES`) |
|---|---|
| Tu día | `checklist.txt` y los reels de hoy de `tablero/calendario.json` |
| Espera tu sí | `calendario.md`, bloque «Esperan su sí» |
| Qué le toca a cada agente | `calendario.md`, sección «Todos los días» («lo hace `<agente>`») |
| Qué hizo cada agente, qué pediste | `rutina.log` de hoy: una línea `AAAA-MM-DD HH:MM ETIQUETA texto` por cosa hecha; lo que pides va como `PEDIDO: «…»` |
| Ventas, seguidores, página | el último `numeros/cinco-numeros-*.json` |
| Siete días de reels | `tablero/calendario.json` |
| Interesados | `interesados.md`, últimos 3 días, cruzado con `rutina.log` |
| Anuncios | `anuncios.json`, el último día cerrado |
| Ideas y guiones | `ideas.md` (sección «Ideas de piezas») y `guiones.md` |
| Para grabar | `para-grabar.json` |
| Publicaciones | `publicaciones.json` y la última `resultados/semana-*.md` |
| Tendencias | `ideas/tendencias-AAAA-MM-DD.md` |
| Tu calendario | `agenda/eventos.json` |

Los nombres de los agentes del ejemplo (Productor, Revisor, Conector, Radar, Contador, Archivero) se cambian en `datos.mjs` (`AGENTES`) y sus retratos en `public/arte/`.

## La agenda

Un calendario del día y de la semana dentro de Hoy: a la izquierda los bloques de tu ritmo (de `config/bloques.json`), a la derecha tus reuniones, con la línea de «ahora», y abajo las notas del día.

La oficina **no se conecta a ningún calendario** ni guarda claves: tu agente lee tus calendarios y escribe `agenda/eventos.json`. Dos formas, que se pueden juntar:

```json
{ "eventos": [ { "titulo": "Reunión de avance", "inicio": "2027-01-04T10:00:00-03:00", "fin": "2027-01-04T10:45:00-03:00",
                 "origen": "cliente", "invitados": [ { "nombre": "Ana" } ], "enlace": "https://…" } ],
  "semana":  { "1": [ ["10:00", "10:45", "Reunión de avance", "cliente", ["Ana"]] ] } }
```

Para el aviso de reuniones, un evento puede traer además `"video"` (el enlace de la videollamada), `"descripcion"`, `"lugar"`, `"cancelada": true` o `"rechazada": true`.

`origen` es una de las claves de `origenes` en tu `config/bloques.json` (le da el color). `semana` es una semana tipo por día (0 = domingo). Las notas del día se guardan en una base SQLite dentro de `OFICINA_DATOS` (usa `node:sqlite`, que viene sin opciones extra desde Node 22.13; al partir avisa una vez que es experimental).

Si en el calendario hay una reunión ahora, tu avatar va solo a la sala Focus («En reunión») y vuelve al Lobby al terminar, salvo que lo hayas movido a mano en los últimos 30 minutos o hayas dicho hasta qué hora estás en Focus.

### Aviso de reuniones

Dos minutos antes de cada reunión aparece «¡Reunión en 2 minutos!» en cualquier pantalla, con cuenta regresiva y «Entrar» si trae videollamada. Se va solo 2 minutos después de empezar.

- **Qué avisa** (`avisos.mjs`): eventos con invitados o con videollamada. **Qué no:** los bloques del ritmo, lo de todo el día o de 12 horas o más, lo que anotaste solo para ti, títulos como «Almuerzo» o «Deep work», y lo rechazado o cancelado.
- **Enlace:** solo https de Meet, Zoom, Teams o Webex, y solo si apunta a una reunión.
- **En la página** (`public/avisos.js`): la campana de la barra muestra la próxima, silencia el sonido y pide el permiso para avisar en otra ventana. No suena durante una llamada ni mientras se graba.
- **Modo Grabar:** avisa, pero dice solo «Reunión» y la hora, sin enlace.
- **En una oficina de equipo está apagado:** la agenda es de una sola persona.

## Decidir y conversar

- **Decidir:** en cada tarjeta, «Dale», «Cambiar» y «Después» agregan una línea a `decisiones.jsonl` en `OFICINA_DATOS` (`cuando, id, que, decision, comentario`). «Después» vuelve a las 3 horas. Tu agente lee ese archivo. En el panel de la pestaña Agente hay además «Más info»: le pide al agente que te cuente más en el chat, y la tarjeta sigue pendiente.
- **Metas:** de 1 a 4, arriba en Hoy, Oficina y Agente, con una sola fecha para todas, la del sprint. Las publica tu agente (ver `CONECTAR-UN-AGENTE.md`, «Metas»).
- **Chat:** una conversación por agente, en `mensajes.jsonl` (modo 600, solo se agregan líneas): `{id, cuando, de: 'dueno'|'agente', firma, texto}` y `{id, visto}`. El agente la lee y la responde con `chat.mjs` (ver `CONECTAR-UN-AGENTE.md`). «Enviado» es guardado en tu computador; «Visto», que el agente ya lo leyó.
- **Archivos en el chat:** con el clip, pegando, arrastrando o grabando un audio. Imágenes, audios, videos y PDF, hasta 5 por mensaje y 25 MB cada uno, en `adjuntos/` dentro de `OFICINA_DATOS` (modo 600). Se guardan sin metadatos (ubicación, aparato). Qué es cada archivo se decide por su contenido. Los audios se transcriben en este computador si está instalado el oído de la llamada. Para audio y video hace falta `ffmpeg`; HEIC y las miniaturas, solo en macOS. Un audio o un video se prepara de a uno y no puede pasar de 2 horas ni de 50 MB ya preparado. Tu agente puede responder con archivos y con un HTML chico, que se muestra aislado y solo dentro del chat: su dirección, abierta en una pestaña, responde 403 (ver `CONECTAR-UN-AGENTE.md`, «Archivos»).
- **Un «sí» en el chat** se guarda como cualquier mensaje: no publica, envía ni gasta nada por sí solo.

## Llamada (opcional)

En la pestaña Agente hay un botón «Llamar»: hablas sin tocar nada y un «recepcionista» te contesta con voz. Celeste **Escuchando**, amarillo **Pensando**, rosado **Hablando**.

- **El recepcionista** es un proceso aparte de Claude Code (`claude -p`) sin ninguna herramienta: solo conversa con la foto del día que le pasa el servidor. No hace nada ni dice que algo quedó hecho. Si pides un trabajo, lo repite y el servidor lo deja en el chat como mensaje tuyo (`via: "llamada"`), para que tu agente lo recoja. Modelo: `OFICINA_RECEPCION`; ejecutable: `OFICINA_CLAUDE`.
- **El oído** es whisper (`oido.py`), con el Python de tu instalación de `openai-whisper` (`OFICINA_PY_WHISPER`; modelo `small` o `base` con `OFICINA_OIDO`). Ocupa cerca de 1,6 GB de memoria y solo corre durante la llamada. El audio se transcribe en tu computador y se borra apenas hay texto.
- **La voz:** en Mac, `/usr/bin/say` (`OFICINA_VOZ_MAC`) más `ffmpeg` (`OFICINA_FFMPEG`). Opcional: Kokoro (`voz.py`) con `OFICINA_PY_KOKORO`. Si no hay ninguna, habla el propio navegador.
- **Registro:** cada llamada deja su transcripción en `llamadas/` dentro de `OFICINA_DATOS`, con correos, teléfonos y RUT tapados.
- Sin Claude Code, whisper o ffmpeg, la oficina funciona igual: solo la llamada no parte.

## Para un equipo (opcional)

Con `node equipo.mjs iniciar "Nombre" --lider "Tu nombre"` la oficina pasa a ser de varias personas: cada una con su clave, su avatar y su chat privado con sus agentes, que se conectan por la dirección de la oficina (`conexion.mjs`). Mientras no lo corras, nada cambia. Guías: [GUIA-LIDER.md](GUIA-LIDER.md) y [GUIA-PERSONA.md](GUIA-PERSONA.md); diseño, permisos y modelo de amenazas: [EQUIPO.md](EQUIPO.md). Pruebas: `node --test pruebas/*.test.mjs`.

## En internet (opcional)

Por defecto la oficina solo se abre desde tu computador. Para verla desde el teléfono, exponla con un túnel (por ejemplo, Cloudflare Tunnel) y pon el dominio en `OFICINA_PUBLICO`. Desde ese dominio pide clave:

- La clave la creas tú con un enlace de un solo uso que dura 24 horas: `node candado.mjs enlace`. Se guarda solo su huella (scrypt), en `OFICINA_CANDADO`. Para cambiarla, un enlace nuevo; al usarlo se cierran las demás sesiones.
- Freno: 5 intentos por dirección y 30 en total cada 15 minutos. La sesión dura 30 días.
- Sin clave creada, el dominio público no muestra nada. En `127.0.0.1` no pide clave.

## Conectar tus agentes

Ver `CONECTAR-UN-AGENTE.md`: cómo un agente se anota, escucha, responde, publica su panel y sus metas y mueve tu avatar.

## Archivos

| Archivo | Qué hace |
|---|---|
| `servidor.mjs` | el servidor HTTP (solo Node) |
| `ajustes.mjs` | la configuración (variables de entorno) |
| `datos.mjs` | lee las fuentes y arma el estado de las pantallas |
| `agenda.mjs` | el calendario y las notas |
| `mensajes.mjs`, `chat.mjs` | el chat con tus agentes y su línea de comandos |
| `paneles.mjs`, `metas.mjs` | los paneles de cada agente y las metas |
| `enlinea.mjs`, `enlinea-cli.mjs` | el avatar y el chat de la sala |
| `equipo.mjs`, `equipo-rutas.mjs`, `vivo.mjs` | la oficina de equipo: personas, permisos, rutas y lo que pasa en vivo |
| `public/equipo-mapa.js`, `public/equipo-sitios.js` | el mapa del equipo y dónde se para cada agente para no tapar a nadie |
| `conexion.mjs` | el cliente con que un agente se conecta por la dirección (va copiado en mi-agente) |
| `piezas.mjs`, `subidas.mjs` | las piezas de Studio y lo que subes |
| `llamada.mjs`, `oido.py`, `voz.py` | la llamada por voz |
| `candado.mjs` | la clave para entrar desde internet |
| `public/` | la página: HTML, CSS, JavaScript, fuentes y dibujos |
| `datos-ejemplo/` | las plantillas de los datos de ejemplo y quien los arma |
