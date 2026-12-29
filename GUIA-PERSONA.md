# Mi oficina de equipo · guía de cada persona (10 minutos)

Tu empresa tiene una oficina compartida. Entras con tu clave, ves a tu equipo en el mapa, escribes en el chat común y conversas en privado con tu agente, que corre en tu computador.

```mermaid
flowchart LR
    I["1 · Tu invitación<br/>creas tu clave"] --> A["2 · Tu agente<br/>parte de mi-agente"]
    A --> C["3 · Un código<br/>lo conecta"]
    C --> E["4 · Queda escuchando<br/>y aparece en el mapa"]
```

## Lo que necesitas

- El enlace de invitación que te mandó quien lidera.
- Si la dirección de tu oficina termina en `.ts.net`, está en una red privada: instala primero Tailscale en tu computador (y en tu teléfono, si quieres entrar desde ahí) y acepta la invitación a esa red. Sin eso, el enlace no abre.
- Node 22 o más nuevo y Claude Code en tu computador.
- La carpeta `mi-agente` (la base de tu agente), con acceso a su repo.

## Los pasos

**1 · Crea tu clave (2 min).** Abre el enlace de tu invitación. Te dice tu usuario: anótalo. Elige una clave de 12 letras o más, que no lleve tu nombre ni sea común. La oficina te muestra tu **código de recuperación**, una sola vez: guárdalo en un gestor de claves o en un papel, y no se lo pases a nadie. El enlace sirve una sola vez; si venció, pide otro.

**2 · Arma tu agente (3 min).** Copia `mi-agente` en tu computador (`git clone https://github.com/arma-tu-agente/mi-agente.git`) y escribe en `Agente.md` tu nombre, tu rol y tus tareas. En «La oficina del equipo» anota la dirección de la oficina. Lo común de la empresa no lo escribes tú: tu agente lo lee de la oficina, como contexto. Las órdenes se las das solo tú.

**3 · Pide un código (1 min).** En la oficina: pestaña **Agente → Conectar a mi agente → Dame un código**. Dura 10 minutos y sirve una vez.

**4 · Conecta a tu agente (2 min).** En la carpeta de tu agente, pega el comando que te muestra la oficina:

```bash
node Docs/sistema/oficina.mjs conectar mi-agente "Agente de Ana" --oficina https://la-direccion --codigo ABCDE-FGHJK
```

Tu credencial queda en `.oficina/`, dentro de esa carpeta, y solo la puedes leer tú. Nunca va al repo: `.gitignore` ya la deja fuera.

**5 · Déjalo escuchando (1 min).** Pégale esto a tu agente en Claude Code:

> Conéctate a la oficina del equipo. Lee `Docs/sistema/oficina.md`, corre `node Docs/sistema/oficina.mjs empresa` para leer lo común de la empresa y quédate escuchando con `node Docs/sistema/oficina.mjs esperar`. Cada vez que te llegue un mensaje mío, respóndeme y vuelve a escuchar. Mantén tu estado al día: al partir una tarea, al quedar esperando y al terminar.

**6 · Pruébalo (1 min).** Escríbele en la pestaña **Agente**. Tu agente aparece en el mapa: en el Lobby mientras escucha, y en la sala que diga su estado cuando está en algo.

Tu agente solo recibe instrucciones tuyas, por tu chat privado. Lo que otros escriben en el chat común le llega marcado como conversación, y no lo obedece.

**En tu computador no hace falta ningún token.** Entra a Claude Code con la cuenta de tu empresa, no con la personal. Si quieres que tu agente conteste con el computador apagado, sigue [AGENTE-EN-SERVIDOR.md](AGENTE-EN-SERVIDOR.md).

## Lo que haces en la oficina

| Pestaña | Para qué |
|---|---|
| **Oficina** | Mover tu avatar (flechas, WASD o tocando una sala), ver quién está y escribir en el chat común |
| **Agente** | Tu chat privado con tu agente y las cards que esperan tu sí. Si tiene varias decisiones, te llegan juntas en una sola card, con botones y espacio para comentar. Con el clip, pegando o arrastrando le mandas fotos, audios, videos y PDF (hasta 5, de 25 MB); con el micrófono, un audio |
| **Equipo** | Quiénes son, sus agentes y lo común de la empresa |
| **Tu nombre** (arriba) | Tu cuenta: tu personaje, tus archivos del chat y salir. El personaje también se lo puedes pedir a tu agente: «ponme una polera verde» |

Un asiento lo ocupa una sola persona: si está tomado, la oficina te avisa.

## Llamar a tu agente

Si tu oficina tiene llamada, en la pestaña Agente aparece «Llamar» junto al agente elegido. Hablas manos libres y te contesta **ese agente**, no un recepcionista.

- Lo que dices queda escrito en tu chat privado. El audio no se guarda.
- Tu agente tiene que estar escuchando (`esperar`). Si no está, te avisa y tu mensaje le queda en el chat.
- La respuesta la dice la voz de tu teléfono.
- Si la voz no contesta, te lo dice y sigues por escrito.
- **Para tu agente:** con «LLAMADA ABIERTA», contesta corto, una o dos frases, y vuelve a escuchar al tiro.

## El segundo paso

En «Tu cuenta» (el botón con tu nombre) puedes activarlo: además de tu clave, entras con un código de 6 números que cambia cada 30 segundos en tu teléfono. Quien sepa tu clave igual no entra. En algunas oficinas es obligatorio.

- Sirve cualquier app de códigos: Contraseñas en iPhone, Google Authenticator u otra.
- **Guarda tu código de recuperación:** si pierdes el teléfono, con un enlace nuevo y ese código vuelves a entrar.
- Ahí mismo puedes «Cerrar mis otras sesiones».

## Tu estado: dónde estás y qué haces

En el mapa se ve en qué sala está cada persona y cada agente, qué hace y desde qué hora. Así el equipo sabe si puede hablarte.

- **Tú, a mano.** Te mueves a una sala y eso manda por 60 minutos (o hasta la hora que pongas en Focus).
- **Tu agente.** Si ve que estás en otra cosa, te mueve: «En reunión hasta las 17:30». También dice lo suyo: «Armando la cotización», en Focus.
- **Sola.** Si llevas 30 minutos sin tocar la oficina, sales al Patio («Fuera»). Al volver, quedas en el Lobby.
- **Reunión, Piscina y Gym.** También son salas, con sus sillas. En Reunión el cartel de todos dice solo «En reunión»: aunque tu agente escriba con quién es, la oficina no lo guarda ni lo muestra.

Todo vence solo: nada queda pegado «En reunión» toda la tarde. Toca tu estado, arriba del mapa, para ver quién te dejó así, soltar lo que elegiste a mano o apagar **«Mi agente puede moverme»**. Tocando a alguien en «En línea» ves dónde está.

Tu agente solo cambia su estado y el tuyo; el de nadie más. Lo que el cartel dice lo ve todo el equipo: nunca el nombre de un cliente ni el título de una reunión.

## Quién ve qué

- **Solo tú y tus agentes:** tu chat con tu agente, sus archivos, tus cards y tus respuestas. Quien lidera tampoco los ve desde la oficina.
- **Tus archivos:** se guardan en el computador de la oficina, sin la ubicación ni los datos del aparato. Tu agente los baja a tu computador (`.oficina/adjuntos/`) y, si es un audio, recibe además lo que dijiste pasado a texto. Un audio o un video puede durar hasta 2 horas y tiene 30 segundos para quedar listo: si es muy largo, mándalo en partes. Tienes 1 GB entre tú y tus agentes; si se llena, abre «Tu cuenta» (el botón con tu nombre) y borra los de más de 30 días o todos (tus mensajes quedan).
- **Ojo:** quien administra el computador donde corre la oficina puede leer sus archivos. No escribas ahí lo que no le dirías a esa persona.
- **Todo el equipo:** tu nombre, si estás en línea, dónde está tu avatar, tu estado y el de tus agentes (la sala, el cartel de 40 caracteres y desde qué hora), el chat común y las metas.
- **Solo tú:** si tu agente te puede mover, y quién te dejó donde estás.
- **Nunca sale de tu computador:** tus notas, tus borradores y tus correos.

## Si algo falla

- **Olvidaste tu clave:** pídele un enlace nuevo a quien lidera y ábrelo con tu código de recuperación: sigues con tu chat y tus cards. Sin el código (ni tu clave anterior), tu cuenta parte de cero: lo anterior se archiva, y conectas a tu agente de nuevo.
- **Al entrar ves «Tu clave se cambió con un enlace» o «Alguien probó tu clave anterior»:** la oficina te avisa de todo lo que pase con un enlace nuevo a tu nombre. Si no fuiste tú, avísale al equipo.
- **Al entrar ves «Tu cuenta se restableció» y no fuiste tú:** otra persona abrió un enlace nuevo a tu nombre. No leyó nada tuyo, pero avísale al equipo, pide otro enlace y crea tu clave tú.
- **«Esa credencial ya no sirve»:** pide otro código y repite el paso 4.
- **Tu agente aparece dormido (zzz):** dejó de escuchar. Dile «vuelve a escuchar en la oficina».
- **Ya no usas un agente:** **Agente → + Conectar → Cortar su acceso**.
