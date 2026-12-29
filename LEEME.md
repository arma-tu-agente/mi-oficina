# Mi oficina

El detalle de todo. Para partir por primera vez, ve al [README](README.md).

Una oficina en pixel art para trabajar con tus agentes de IA. Un sitio local, en tu computador, que junta en una sola pantalla lo que hacen tus agentes, lo que espera tu respuesta y tu día. Tiene cinco pestañas: **Hoy, Oficina, Operaciones, Studio y Agente**. Y sirve para un equipo: ver [«Para un equipo»](#para-un-equipo-opcional).

- **Hoy:** tu calendario del día y de la semana, lo que espera tu sí, los interesados, las metas y un acceso rápido para grabar o subir.
- **Oficina:** un mapa con salas y tu avatar; el estado de cada sala (Disponible, No disponible, Grabando, Fuera, Descansando…) y un chat común con tus agentes. En Focus, Patio y Quincho tu avatar se sienta; en Focus puedes decir hasta qué hora. Se tocan la cafetera, la parrilla y la pizarra.
- **Operaciones:** qué hizo cada agente hoy, qué le toca después y los números.
- **Studio:** el tablero de piezas (reels, ideas, guiones) y lo que te falta grabar.
- **Agente:** la conversación con cada agente y su panel de cards. Le mandas fotos, audios, videos y PDF, y él te responde con archivos o con una vista con botones. En el computador, la manija entre el panel y el chat cambia el ancho (doble clic vuelve al de siempre); con clic derecho en la ficha de un agente, o dejándola apretada en el teléfono, le pones un color.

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
| `OFICINA_CUOTA_MB` | en una oficina de equipo, el espacio de cada persona para los archivos de su chat, en megas | 1024 (1 GB) |
| `OFICINA_PUBLICO` | el nombre por el que llega desde internet, si la expones (`oficina.tuempresa.cl`, sin `https://`) | vacío: solo este computador |
| `OFICINA_TUNEL` | qué hay delante: `cloudflare` u `otro` (Tailscale, Caddy, nginx). Un nombre `.ts.net` ya cuenta como `otro` | `cloudflare` |
| `OFICINA_DOMINIO_UI` | el dominio donde viven las pantallas propias de tus agentes | vacío: no se aceptan |
| `OFICINA_CANAL_YT` | la dirección de tu canal de YouTube, para la meta de suscriptores | vacío |
| `OFICINA_CHECKLIST` | tu checklist: un texto o un programa `.py` que lo imprime | `<fuentes>/checklist.txt` |

Tu zona horaria y el nombre de cada uno de tus calendarios van en `config/bloques.json`: copia `config/bloques.ejemplo.json` y ajústalo. Ese archivo queda fuera de git. (Conserva su nombre, pero los bloques del ritmo ya no existen: si el tuyo todavía los trae, se ignoran.)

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
| Las fichas de cada card del turno | `cards-del-turno.json` (opcional; otra ruta con `OFICINA_CARDS`) |
| Para grabar | `para-grabar.json` |
| Publicaciones | `publicaciones.json` y la última `resultados/semana-*.md` |
| Tendencias | `ideas/tendencias-AAAA-MM-DD.md` |
| Tu calendario | `agenda/eventos.json` |

Los nombres de los agentes del ejemplo (Productor, Revisor, Conector, Radar, Contador, Archivero) se cambian en `datos.mjs` (`AGENTES`) y sus retratos en `public/arte/`.

## La agenda

Un calendario del día y de la semana dentro de Hoy: solo tus eventos, a todo el ancho, con la línea de «ahora», y abajo las notas del día. Arriba dice qué tienes ahora (o hasta qué hora estás libre) y qué sigue. Lo cancelado no se muestra ni cuenta, y un evento sin título dice «Ocupado».

La oficina **no se conecta a ningún calendario** ni guarda claves: tu agente lee tus calendarios y escribe `agenda/eventos.json`. Dos formas, que se pueden juntar:

```json
{ "eventos": [ { "titulo": "Reunión de avance", "inicio": "2027-01-04T10:00:00-03:00", "fin": "2027-01-04T10:45:00-03:00",
                 "origen": "cliente", "invitados": [ { "nombre": "Ana" } ], "enlace": "https://…" } ],
  "semana":  { "1": [ ["10:00", "10:45", "Reunión de avance", "cliente", ["Ana"]] ] } }
```

Un evento puede traer además `"video"` (el enlace de la videollamada), `"descripcion"`, `"lugar"`, `"cancelada": true` o `"rechazada": true`. Uno cancelado sale del calendario: por `"cancelada": true` o porque su título parte con «Cancelado:», «[Cancelada]» o «Cancelled:». Uno rechazado sigue a la vista, pero no avisa.

`origen` es una de las claves de `origenes` en tu `config/bloques.json` (le da el color). `semana` es una semana tipo por día (0 = domingo). Las notas del día se guardan en una base SQLite dentro de `OFICINA_DATOS` (usa `node:sqlite`, que viene sin opciones extra desde Node 22.13; al partir avisa una vez que es experimental).

Si en el calendario hay una reunión ahora, tu avatar va solo a la sala Focus («En reunión hasta las 17:30») y al terminar se va solo, salvo que lo hayas movido a mano en la última hora o que tu agente haya dicho otra cosa. Ver «Estados», más abajo.

### Aviso de reuniones

Dos minutos antes de cada reunión aparece «¡Reunión en 2 minutos!» en cualquier pantalla, con cuenta regresiva y «Entrar» si trae videollamada. Se va solo 2 minutos después de empezar.

- **Qué avisa** (`avisos.mjs`): eventos con invitados o con videollamada. **Qué no:** lo de todo el día o de 12 horas o más, lo que anotaste solo para ti, títulos como «Almuerzo» o «Deep work», y lo rechazado o cancelado.
- **Enlace:** solo https de Meet, Zoom, Teams o Webex, y solo si apunta a una reunión.
- **En la página** (`public/avisos.js`): la campana de la barra muestra la próxima, silencia el sonido y pide el permiso para avisar en otra ventana. No suena durante una llamada ni mientras se graba.
- **Modo Grabar:** avisa, pero dice solo «Reunión» y la hora, sin enlace.
- **En una oficina de equipo está apagado:** la agenda es de una sola persona.

## Decidir y conversar

- **Decidir:** en cada tarjeta, «Dale», «Cambiar» y «Después» agregan una línea a `decisiones.jsonl` en `OFICINA_DATOS` (`cuando, id, que, decision, comentario`). «Después» vuelve a las 3 horas. Tu agente lee ese archivo. En el panel de la pestaña Agente hay además «Más info»: le pide al agente que te cuente más en el chat, y la tarjeta sigue pendiente.
- **Metas:** de 1 a 4, arriba en Hoy, Oficina y Agente, con una sola fecha para todas, la del sprint. Las publica tu agente (ver `CONECTAR-UN-AGENTE.md`, «Metas»).
- **Chat:** una conversación por agente, en `mensajes.jsonl` (modo 600, solo se agregan líneas): `{id, cuando, de: 'dueno'|'agente', firma, texto}` y `{id, visto}`. El agente la lee y la responde con `chat.mjs` (ver `CONECTAR-UN-AGENTE.md`). «Enviado» es guardado en tu computador; «Visto», que el agente ya lo leyó.
- **Archivos en el chat:** con el clip, pegando, arrastrando o grabando un audio. Imágenes, audios, videos y PDF, hasta 5 por mensaje y 25 MB cada uno, en `adjuntos/` dentro de `OFICINA_DATOS` (modo 600). Se guardan sin metadatos (ubicación, aparato). Qué es cada archivo se decide por su contenido. Los audios se transcriben en este computador si está instalado el oído de la llamada. Para audio y video hace falta `ffmpeg`; HEIC y las miniaturas, solo en macOS. Un audio o un video se prepara de a uno: no puede pasar de 2 horas ni de 50 MB ya preparado, y tiene 30 segundos para quedar listo (uno muy largo que haya que convertir se rechaza: mándalo en partes). Una imagen con miles de trozos no entra. Tu agente puede responder con archivos y con un HTML chico, que se muestra aislado y solo dentro del chat: su dirección, abierta en una pestaña, responde 403 (ver `CONECTAR-UN-AGENTE.md`, «Archivos»).
- **Grabar video:** se elige «Vertical» u «Horizontal» antes de grabar (sin elegir: vertical en el teléfono, horizontal en el computador). El archivo sale de 1080×1920 o 1920×1080, recortando el centro de la cámara sin estirar. En el computador, si hay más de una cámara o micrófono, se eligen en Ajustes. Todo queda guardado en ese aparato (`oficina.camara` en localStorage) y vale también para el lector con cámara de Studio.
- **Un «sí» en el chat** se guarda como cualquier mensaje: no publica, envía ni gasta nada por sí solo.
- **Varias decisiones:** `node chat.mjs decisiones --agente <id> < decisiones.json`, todas en una card con botones y comentarios (`decisiones.mjs`; ejemplo en CONECTAR-UN-AGENTE.md). El agente manda solo los textos: el HTML lo arma la oficina.
- **El turno:** «Empezar el turno» (pestaña Agente) recorre las cards pendientes de a una en un modal grande (`public/turno.js`), con un comentario opcional en cada una; lo que quedó a medias se guarda en ese aparato 12 horas. En el teléfono es un mazo (`public/mazo.js`): derecha Dale, izquierda Después, y cada respuesta sale a los 5 segundos, con «Deshacer» mientras tanto (antes, si pasan otras dos o si sales del turno). **Pruebas:** `node --test pruebas/mazo.test.mjs`. Cada card puede decir su formato, qué haces tú, cuándo sale y qué pasa con el Dale (`cards-info.mjs`; para el panel que se arma solo, lo escrito en `cards-del-turno.json` manda sobre lo deducido). **Pruebas:** `node --test pruebas/fichas.test.mjs`.
- **Agente en el teléfono** (`public/celular.js`, `celular.css`): metas en una línea, una fila (turno, agente, llamar) y la conversación; aviso, tema, Grabar, orden y colores van tras «⋯» en la lista de agentes. **Pruebas:** `node --test pruebas/celular.test.mjs`.

## Llamada (opcional)

En la pestaña Agente hay un botón «Llamar»: hablas sin tocar nada y un «recepcionista» te contesta con voz. Celeste **Escuchando**, amarillo **Pensando**, rosado **Hablando**.

- **Quién contesta:** «Tu agente» (la sesión principal: lo que dices le llega por el chat y su respuesta suena apenas la escribe) o el «Ayudante rápido» (el recepcionista). También puedes llamar a cualquier otro agente anotado, desde su ficha.
- **El recepcionista** es un proceso aparte de Claude Code (`claude -p`) sin ninguna herramienta: solo conversa con la foto del día que le pasa el servidor. No hace nada ni dice que algo quedó hecho. Si pides un trabajo, lo repite y el servidor lo deja en el chat como mensaje tuyo (`via: "llamada"`), para que tu agente lo recoja. Modelo: `OFICINA_RECEPCION`; ejecutable: `OFICINA_CLAUDE`.
- **El oído** es whisper (`oido.py`), con el Python de tu instalación de `openai-whisper` (`OFICINA_PY_WHISPER`; modelo `small` o `base` con `OFICINA_OIDO`). Ocupa cerca de 1,6 GB de memoria y solo corre durante la llamada. El audio se transcribe en tu computador y se borra apenas hay texto.
- **La voz:** en Mac, `/usr/bin/say` (`OFICINA_VOZ_MAC`) más `ffmpeg` (`OFICINA_FFMPEG`). Opcional: Kokoro (`voz.py`) con `OFICINA_PY_KOKORO`. Si no hay ninguna, habla el propio navegador.
- **Registro:** cada llamada deja su transcripción en `llamadas/` dentro de `OFICINA_DATOS`, con correos, teléfonos y RUT tapados.
- Sin Claude Code, whisper o ffmpeg, la oficina funciona igual: solo la llamada no parte.

## Tu personaje

Tu avatar del mapa se cambia por partes: audífonos, polera, pantalón, pelo, peinado, barba, lentes, piel y tatuajes. Pídeselo a tu agente con tus palabras («ponme una polera verde») o corre `node chat.mjs personaje --ver` para ver las opciones. Se ve en unos segundos, sin recargar, y queda en `personaje.json` dentro de `OFICINA_DATOS`. En una oficina de equipo, además, cada persona cambia el suyo en «Tu cuenta», y nadie cambia el de otra. El detalle está en `CONECTAR-UN-AGENTE.md`, «Personaliza su personaje».

## Para un equipo (opcional)

Con `node equipo.mjs iniciar "Nombre" --lider "Tu nombre"` la oficina pasa a ser de varias personas. Mientras no lo corras, nada cambia.

- **Personas y permisos:** quien lidera invita con un enlace de un solo uso (72 horas), y cada persona crea su clave. Hay dos roles, líder y equipo. Quitar el acceso corta al tiro la página de esa persona y a su agente.
- **Agentes por internet:** cada agente se conecta desde el computador de su persona, por la dirección de la oficina y con una credencial propia (`conexion.mjs`, que va copiado en mi-agente). Fuera de `127.0.0.1`, solo por HTTPS.
- **Chats privados:** el chat de cada persona con sus agentes, sus archivos, sus cards y sus respuestas los ven solo ella y sus agentes. Quien lidera tampoco, desde la oficina. Quien administra el computador sí puede abrir los archivos: se guardan sin cifrar.
- **En vivo:** los avatares de todos se mueven en el mapa, un asiento lo ocupa una sola persona y el chat común muestra quién está en línea.
- **Estados:** cada persona y cada agente aparece en su sala, con lo que hace y desde qué hora. El agente de cada persona cambia el suyo y el de su persona, nunca el de otra. Acá no hay calendario: «En reunión» lo pone su agente.
- **Archivos:** cada persona tiene 1 GB para los archivos de su chat (`OFICINA_CUOTA_MB`) y lo libera ella misma en «Tu cuenta». Las conversiones de audio y video van por turnos, una de cada persona.
- **Lo que no está:** Hoy, Operaciones, Studio y el aviso de reuniones leen archivos de una sola persona, así que en una oficina de equipo no aparecen.

Guías, de 10 minutos cada una: [GUIA-LIDER.md](GUIA-LIDER.md) y [GUIA-PERSONA.md](GUIA-PERSONA.md). Diseño, tabla de permisos y modelo de amenazas: [EQUIPO.md](EQUIPO.md).

## Estados: dónde está cada uno
En la pestaña Oficina se ve en qué sala está cada uno, qué hace y desde qué hora. Quién manda, en orden:

1. **Tú, a mano.** Lo que eliges en la página vale 60 minutos (o hasta la hora que pusiste en Focus), o hasta que lo cambies.
2. **Tu agente.** `node chat.mjs estado --agente <id> --persona --sala reunion --hasta 17:30`. Vence a esa hora, o a los 60 minutos.
3. **Automático**, sin que ningún agente gaste nada: reunión en el calendario → Reunión, «En reunión hasta las 17:30»; gym, entrenamiento, pádel o tenis → Gym, «En el gym»; piscina → Piscina, «En la piscina» (sin la hora); grabando → Studio; 30 minutos sin tocar la oficina → Patio; si no, Lobby.

- **Los agentes** dicen el suyo con el mismo comando, sin `--persona`: sala y texto de 40 caracteres. Sin estado: escuchando → Lobby; recién dejó de escuchar → Focus, «Trabajando»; después, su escritorio.
- **Todo vence solo.** El tope de un estado son 12 horas. Si el calendario deja de leerse en plena reunión, el cartel dura hasta la hora que tenía y no más.
- **Privacidad:** del calendario sale solo la hora en que termina la reunión; el título y los invitados no llegan al cartel ni se guardan. El texto de un agente no acepta correos, teléfonos ni RUT. No nombrar clientes es una regla para el agente (está en su guía), no un bloqueo.
- **La llave:** tocando tu estado (arriba del mapa) ves quién te dejó así y hasta cuándo, puedes soltar lo que elegiste a mano y apagar «Mi agente puede moverme».
- **En una oficina de equipo** cada persona tiene lo suyo (`personas/<id>/estados.json`); lo automático es solo el rato sin tocar la oficina, porque ahí no se lee un calendario ni se graba. Un agente cambia su estado y el de su persona, y nada más: lo decide el servidor.
- **Archivos** (carpeta de datos, modo 600): `avatar.json`, `estados.json` (lo que dijeron los agentes y la llave) y `senales.json` (cuándo tocaste la oficina). Código: `estados.mjs`. Pruebas: `pruebas/estados.test.mjs` y `pruebas/estados-equipo.test.mjs`.
- **Qué evento es deporte** (`actividadDe`, en `enlinea.mjs`): lo dice el título. Si trae videollamada, o dice reunión, llamada, call, meeting o demo, es una reunión. Si se topan, manda la reunión.

## Piscina, Reunión y Gym en el mapa
Tres salas más, además de las siete de siempre: el mapa mide 33 × 20 casillas y el dibujo sigue del mismo tamaño. Ninguna sala se achicó.
- **Datos:** `iso-mapa.js`. `SUELOS` son los pedazos de piso; `mas`, otro pedazo de la misma sala (la entrada del Lobby); `solo`, no repite el nombre en el estado; `orden`, fuerza qué mueble va encima; `libre`, la pieza que no se dibuja mientras alguien la usa.
- **Lugares:** piscina `sol-1`, `sol-2`, `nado-1`, `nado-2`, `flotador`; reunión `reunion-1` a `3`; gym `sentadilla`, `mancuernas`, `banca`. Las tres sillas de adelante en Reunión son solo dibujo: el avatar no tiene pose de espaldas.
- **El agua** (`pintaAgua`) se mueve a 6 cuadros por segundo y repinta solo la piscina. Se detiene fuera de Oficina, con la pestaña tapada y con «menos movimiento».
- **Agentes:** cada sala tiene cuatro lugares para ellos (`LUGARES`). En Reunión, su texto y el de su persona son siempre «En reunión»: esa sala nunca cuenta qué reunión es ni con quién.
- **Pruebas:** `node --test pruebas/salas.test.mjs` (`CAPTURAS=/carpeta` deja las capturas).

## Pruebas

```bash
node --test pruebas/*.test.mjs
```

Prenden oficinas de verdad en puertos libres, con datos en carpetas temporales (`PRUEBAS_TMP` dice dónde), y las apagan al terminar. No tocan tus datos ni tu oficina prendida. Las de audio y video se saltan si falta `ffmpeg`.

## En internet (opcional)

Por defecto la oficina solo se abre desde tu computador. Para verla desde el teléfono, o para que entre tu equipo, ponle delante un túnel con HTTPS y su nombre en `OFICINA_PUBLICO`. El paso a paso, con costos, qué queda expuesto y cómo cerrarlo, está en [TUNEL.md](TUNEL.md). Desde esa dirección pide clave:

- La clave la creas tú con un enlace de un solo uso que dura 24 horas: `node candado.mjs enlace`. Se guarda solo su huella (scrypt), en `OFICINA_CANDADO`. Para cambiarla, un enlace nuevo; al usarlo se cierran las demás sesiones.
- Freno: 5 intentos por dirección y 30 en total cada 15 minutos. La sesión dura 30 días.
- Sin clave creada, el dominio público no muestra nada. En `127.0.0.1` no pide clave.
- Para comprobarlo desde afuera, en otro computador: `node comprueba.mjs https://tu-direccion`.
- Si delante no hay Cloudflare sino otro proxy, pon `OFICINA_TUNEL=otro` (con Tailscale no hace falta: la oficina reconoce los nombres `.ts.net`).

## Conectar tus agentes

Ver `CONECTAR-UN-AGENTE.md`: cómo un agente se anota, escucha, responde, publica su panel y sus metas y mantiene al día su estado y el tuyo.

## Archivos

| Archivo | Qué hace |
|---|---|
| `servidor.mjs` | el servidor HTTP (solo Node) |
| `ajustes.mjs` | la configuración (variables de entorno) |
| `datos.mjs` | lee las fuentes y arma el estado de las pantallas |
| `agenda.mjs`, `avisos.mjs` | el calendario, las notas y el aviso de reuniones |
| `adjuntos.mjs`, `adjuntos-rutas.mjs`, `snippet.mjs` | los archivos del chat y el HTML aislado que manda un agente |
| `mensajes.mjs`, `chat.mjs` | el chat con tus agentes y su línea de comandos |
| `paneles.mjs`, `metas.mjs` | los paneles de cada agente y las metas |
| `enlinea.mjs`, `enlinea-cli.mjs` | el avatar y el chat de la sala |
| `estados.mjs` | los estados: en qué sala está cada uno, qué hace y quién manda |
| `equipo.mjs`, `equipo-rutas.mjs`, `vivo.mjs` | la oficina de equipo: personas, permisos, rutas y lo que pasa en vivo |
| `public/equipo-mapa.js`, `public/equipo-sitios.js` | el mapa del equipo y dónde se para cada agente para no tapar a nadie |
| `conexion.mjs` | el cliente con que un agente se conecta por la dirección (va copiado en mi-agente) |
| `piezas.mjs`, `subidas.mjs` | las piezas de Studio y lo que subes |
| `llamada.mjs`, `oido.py`, `voz.py` | la llamada por voz |
| `candado.mjs` | la clave para entrar desde internet |
| `comprueba.mjs` | mira tu dirección pública desde afuera y dice si algo se ve sin clave (`TUNEL.md`) |
| `pruebas/` | las pruebas automáticas, incluidas las de seguridad |
| `public/` | la página: HTML, CSS, JavaScript, fuentes y dibujos |
| `datos-ejemplo/` | las plantillas de los datos de ejemplo y quien los arma |
