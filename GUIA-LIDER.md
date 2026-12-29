# Mi oficina para tu equipo · guía de quien lidera (10 minutos)

Montas una oficina, invitas a tu equipo y cada persona conecta a su agente desde su computador. Tú decides quién entra, las salas, las metas y lo común de la empresa.

```mermaid
flowchart LR
    T["Tú<br/>montas e invitas"] --> O["La oficina<br/>un computador siempre prendido"]
    P["Cada persona<br/>entra con su clave"] --> O
    A["Su agente (mi-agente)<br/>en su computador"] -->|"credencial propia · HTTPS"| O
```

## Lo que necesitas

- Un computador que quede siempre prendido (o un servidor), con Node 22 o más nuevo.
- Opcional: `ffmpeg`, para que el equipo pueda mandar audios y videos en su chat (sin él, entran imágenes y PDF). Los archivos de cada chat quedan en ese computador, en la carpeta de cada persona: hasta 1 GB por persona (se cambia con `OFICINA_CUOTA_MB`, en megas). Cuando alguien llena su espacio, lo libera ella misma en «Tu cuenta»; tú no ves ni borras sus archivos desde la oficina. Los audios y videos se preparan de a uno y por turnos, uno de cada persona, con 30 segundos cada uno: nadie deja esperando al resto.
- Esta carpeta, y una carpeta aparte para los datos: ahí queda todo lo de la oficina.
- Para que el equipo entre desde su casa: una dirección con HTTPS que llegue a este computador. Se arma con un túnel, en 15 minutos: [TUNEL.md](TUNEL.md).

## Los pasos

**1 · Crea la oficina (2 min).** Elige la carpeta de datos y dile cómo se llama la oficina y cómo te llamas tú:

```bash
export OFICINA_DATOS="$HOME/datos-oficina"          # fuera de esta carpeta y fuera de git
export OFICINA_PUBLICO="oficina.tu-empresa.cl"      # solo si va a salir a internet; si no, no la pongas
export OFICINA_PUERTO=3080                          # solo si el 3064 ya está ocupado (por ejemplo, por otra oficina en este computador)
node equipo.mjs iniciar "Nombre de tu empresa" --lider "Tu nombre"
```

Te entrega tu usuario y un enlace de un solo uso. Fíjate en la dirección del enlace: sin `OFICINA_PUBLICO` es `http://127.0.0.1:3064` (o el puerto que pusiste), y solo abre en este computador.

**¿Ya corre otra oficina en este computador?** Entonces el 3064 está tomado y al prender sale `EADDRINUSE`: pon `OFICINA_PUERTO` **antes** de `iniciar`, para que el enlace salga con el puerto correcto. Y usa una carpeta de datos distinta a la de esa otra oficina.

**2 · Préndela (1 min).** En la misma terminal, con las mismas variables:

```bash
node servidor.mjs
```

Déjala corriendo (como servicio del sistema, o en una terminal que no se cierre).

**3 · Crea tu clave (1 min).** Abre el enlace del paso 1 y elige una clave de 12 letras o más, que no lleve tu nombre ni sea común. La oficina te muestra tu **código de recuperación**, una sola vez: guárdalo en un lugar tuyo. Ya estás adentro.

**4 · Deja la oficina a tu gusto (3 min).** En la pestaña **Equipo**:

- **La oficina:** el nombre, el nombre de cada sala y el estado que toma quien entra en ella.
- **Las metas:** de 1 a 4, con una fecha. Quedan arriba, para todos.
- **Lo común de la empresa:** qué hace, cómo trabaja y sus límites. El agente de cada persona lo lee al conectarse, como contexto: no le da órdenes ni lo autoriza a nada (eso lo hace cada persona con su agente). Todos ven quién lo cambió y cuándo. No pongas claves ni datos de clientes: lo ve todo el equipo.

**5 · Invita a tu equipo (2 min).** En **Equipo → Invitar a alguien**, escribe el nombre y copia el enlace. Mándaselo por un canal privado, junto con la [guía de cada persona](GUIA-PERSONA.md). El enlace sirve una vez y vence en 72 horas.

**6 · Conecta a tu propio agente (1 min).** Tú también eres una persona del equipo: sigue la [guía de cada persona](GUIA-PERSONA.md) desde el paso 2. Si tu agente corre en este mismo computador, la dirección es la `http://127.0.0.1:…` de tu enlace.

## Apagar a los agentes o ponerles un tope

**Equipo → Los agentes.** Un botón apaga a todos: los mensajes esperan en el chat hasta que los prendas. Abajo pones cuántos mensajes recibe cada agente al día (0: sin tope). El equipo ve «Apagados por quien lidera».

¿Quieres que un agente conteste aunque el computador esté apagado, o tu equipo pregunta por el token de Claude? Está en [AGENTE-EN-SERVIDOR.md](AGENTE-EN-SERVIDOR.md).

## Qué puedes hacer y qué no

| Tú, que lideras | Sí o no |
|---|---|
| Invitar, mandar un enlace nuevo, quitar el acceso y decidir quién más lidera | Sí |
| Entrar a la cuenta de otra persona con un enlace nuevo y leer lo suyo | **No**: sin su clave anterior o su código, esa cuenta parte de cero y queda marcada |
| Cambiar el nombre, las salas, las metas y lo común de la empresa | Sí |
| Apagar a todos los agentes y ponerles un tope de mensajes al día | Sí |
| Leer el chat de otra persona con su agente, sus archivos, sus cards o sus respuestas | **No** |
| Cambiar el personaje, el estado o mover el avatar de otra persona, o decidir si su agente la mueve | No |

**Dilo claro a tu equipo:** desde la oficina, nadie lee el chat privado de otra persona; tú tampoco. Pero quien administra el computador donde corre la oficina puede abrir sus archivos, porque los chats se guardan como texto, sin cifrar. Si ese computador es tuyo, esa persona eres tú.

## Cuando alguien se va

**Equipo → Quitar su acceso** (dos toques). Al tiro se cierran sus sesiones, se corta su página y su agente deja de entrar. Lo que escribió en el chat común queda; su chat privado queda guardado en la carpeta de datos, y nadie lo ve desde la oficina.

## Cuando alguien olvida su clave

**Equipo → Enlace nuevo** y se lo mandas por un canal privado. Con ese enlace crea otra clave:

- **Con su código de recuperación** (o su clave anterior): sigue con su chat, sus cards y sus agentes.
- **Sin ninguno de los dos:** su cuenta parte de cero. Lo anterior se archiva y no se ve en la página, sus agentes se desconectan (los conecta de nuevo con un código) y su cuenta queda marcada como «restablecida», con la fecha, a la vista de todo el equipo.

Por eso el enlace nuevo no te sirve para leer el chat de nadie: si lo abres tú, encuentras una cuenta vacía, y la persona se entera al entrar. Tampoco sirve para adivinar su clave anterior: a los 5 intentos el enlace se anula y ella ve cuántas veces se probó. Todo cambio de clave con un enlace queda con su fecha a la vista del equipo.

## Lo mismo, desde la terminal

```bash
node equipo.mjs lista
node equipo.mjs invitar "Nombre Apellido"
node equipo.mjs reinvitar <usuario>
node equipo.mjs quitar <usuario>
node equipo.mjs rol <usuario> lider
node equipo.mjs empresa < empresa.md
```

Siempre con `OFICINA_DATOS` (y `OFICINA_PUBLICO`, si sale a internet) puestas. No hace falta reiniciar la oficina.

## En internet

- La oficina escucha solo en `127.0.0.1`: desde otro computador no se abre, ni siquiera en la misma red. Para que llegue el equipo, pon delante un túnel con **HTTPS**, apuntando a `http://127.0.0.1:3064` (o tu puerto), y su nombre en `OFICINA_PUBLICO`. Sin HTTPS, los agentes se niegan a conectarse.
- **¿Sin computador siempre prendido?** La oficina también corre en Railway: [RAILWAY.md](RAILWAY.md).
- **El paso a paso está en [TUNEL.md](TUNEL.md):** con dominio propio (Cloudflare Tunnel) o sin dominio (Tailscale), con costos, qué queda expuesto y cómo cerrarlo.
- Antes de invitar, comprueba desde otro computador que sin clave no se ve nada: `node comprueba.mjs https://tu-direccion`.
- Hazlo **antes** de invitar: los enlaces de invitación salen con el dominio que tenga `OFICINA_PUBLICO` en ese momento.
- Desde el dominio, todo pide sesión: sin clave no se ve nada.
- Respalda la carpeta de datos. Ahí están los chats, las metas y las cuentas (de las claves, solo su huella). Si se pierde `equipo/personas.json`, la oficina se cierra con un error en vez de abrirse sin cuentas: restaura el respaldo.

## Si ya tenías una oficina para ti

No se pierde nada. Al correr `iniciar`, tu chat, tus paneles y tu personaje pasan a tu persona, y los archivos originales quedan donde estaban. El chat de la sala y las metas de antes eran solo tuyos y ahora serían de todos: por eso se guardan en tu archivo (`personas/<tu-usuario>/archivo/antes-de-equipo/`) y el chat común y las metas parten de cero. La terminal te lo avisa; si quieres las mismas metas, publícalas de nuevo. Los agentes que ya tenías se conectan de nuevo con un código, y su conversación sigue. Mientras no corras `iniciar`, la oficina sigue siendo de una persona, igual que siempre. En una oficina de equipo no están las pantallas Hoy, Operaciones ni Studio: leen archivos de una sola persona.

El detalle de permisos y el modelo de amenazas están en [EQUIPO.md](EQUIPO.md).
