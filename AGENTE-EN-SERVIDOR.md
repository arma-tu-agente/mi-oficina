# Conectar a tu agente · en tu computador o en un servidor

> **El camino B es experimental: no probado en Railway ni en Linux. Solo con datos de ejemplo hasta correr `agente-permisos` dentro del contenedor** ([cómo](#5--antes-de-meter-datos-reales)).

Hay dos caminos. **Parte por el A.** No pide ningún token y tu agente puede hacer todo lo que ya hace en tu computador. **Si necesitas correo, calendario, Drive o los sistemas de tu empresa, tu camino es el A:** en el B el agente no los tiene.

| | A · En tu computador | B · En un servidor |
|---|---|---|
| **Cuándo contesta** | Con tu computador prendido y Claude Code abierto | Siempre |
| **Token** | No hace falta | Uno, tuyo, que dura un año |
| **Qué puede hacer** | Lo mismo que hoy, incluidos tus conectores | Leer y escribir en su carpeta. Nada más |
| **Costo aparte** | Ninguno | El del servidor |
| **Listo en** | 10 minutos | Cerca de una hora la primera vez |

```mermaid
flowchart LR
    P["Tú<br/>en el chat de la oficina"] --> O["La oficina"]
    O -->|"A"| M["Tu agente<br/>en tu computador"]
    O -->|"B"| S["Tu agente<br/>en su propio servicio"]
    S -->|"tu token"| C["Claude"]
```

## Camino A · en tu computador

1. Instala Claude Code y entra con **la cuenta de tu empresa** (la que tiene tu asiento del plan Team), no con la personal. Para revisarlo, escribe `/status` en Claude Code.
2. Sigue la [guía de cada persona](GUIA-PERSONA.md) desde el paso 2: carpeta del agente, código y «déjalo escuchando».
3. Escríbele en la pestaña **Agente**. Si contesta, terminaste.

Si cierras Claude Code o el computador se duerme, tus mensajes esperan en el chat.

## Camino B · en un servidor, siempre despierto

Es un servicio aparte de la oficina, **uno por persona**. Tiene su propio disco y su propio token.

**Ojo antes de partir:** está probado en un Mac, no en un servidor (al final dice qué). Parte con una sola persona y con datos de ejemplo.

### 1 · Saca tu token (tú, en tu computador)

1. Abre la terminal y revisa con `claude` y `/status` que estás en la cuenta de tu empresa.
2. Corre:

```bash
claude setup-token
```

3. Se abre el navegador. Fíjate en que salga la cuenta de la empresa y aprueba.
4. El token aparece en la terminal, una sola vez. Cópialo **directo a tu gestor de claves**, con la fecha de hoy y la de vencimiento (un año).

No lo mandes por chat ni por correo, y no se lo pases a tu agente. Nadie más lo pega por ti: ni quien lidera.

### 2 · Prepara la carpeta (tu agente, en tu computador)

Desde la carpeta de la oficina:

```bash
node agente-servidor/empaca.mjs ../mi-agente ../mi-agente-servidor
```

Copia tu agente sin git, sin lo que git ignora, sin credenciales y sin la carpeta `.claude`. Después abre `../mi-agente-servidor/carpeta` y mira: **todo lo que está ahí sube**.

- **Si reconoce una llave**, dice en qué archivo y línea, y no arma nada. Reconoce las formas más comunes, no todas.
- **Lo que no pudo leer por dentro** (planillas, documentos, archivos de más de 20 MB) sale en una lista. Ábrelos tú.
- **Si tus guías nombran un skill o un subagente**, te avisa, porque viven en `.claude` y no suben. Agrega `--copia-tareas` al final y los lleva como texto a `Docs/tareas`, sin permisos, hooks ni programas.

### 3 · Crea el servicio (tú)

1. En Railway, un servicio vacío, **sin dominio público**. Lo más seguro es que cada persona lo tenga en un proyecto al que solo entra ella: quien administra el proyecto puede llegar a su token.
2. Conéctale un volumen montado en `/datos`. No es el de la oficina: es otro.
3. Restart policy: `Always`. Pon también un tope de gasto en la cuenta.
4. Agrega estas variables:

| Variable | Valor |
|---|---|
| `AGENTE_PERSONA` | Tu usuario en la oficina (sale en «Tu cuenta»). El agente solo trabaja para ese usuario |
| `AGENTE_NOMBRE` | El nombre de tu agente, por ejemplo `Agente de Ana` |
| `OFICINA_URL` | La dirección de la oficina, con `https://` |
| `RAILWAY_RUN_UID` | `0` (el disco llega con dueño root; el servicio deja de ser root antes de hacer nada) |
| `CLAUDE_CODE_OAUTH_TOKEN` | Tu token. Lo pegas tú, en una sola línea · **sellada** |

**No pongas `ANTHROPIC_API_KEY`:** le gana al token y se cobra aparte. Si está, el servicio no parte y lo dice.

### 4 · Súbelo y conéctalo

1. Con tu sí, tu agente corre `railway up` desde `../mi-agente-servidor`. En los registros tiene que salir «Listo para conectarme».
2. En la oficina: **Agente → Conectar → Dame un código**. Dura 10 minutos.
3. Ponlo en la variable `OFICINA_CODIGO` y vuelve a publicar. En los registros sale «Escuchando en la oficina».
4. Borra `OFICINA_CODIGO` y escríbele a tu agente.

### 5 · Antes de meter datos reales

Hay que comprobar, **dentro del contenedor**, que Claude Code de verdad respeta los límites. La prueba usa un token inventado y un modelo de mentira: no gasta.

```bash
railway ssh -- su -s /bin/sh node -c "cd /app && PRUEBA_CLAUDE_REAL=1 node --test pruebas/agente-permisos.test.mjs"
```

Tiene que terminar con `pass 1` y `fail 0`. Si falla, o si dice `skipped 1`, detén el servicio y no metas nada tuyo. Este comando tampoco se ha probado en Railway: si no abre, cuéntaselo a tu agente antes de seguir.

### Lo de todos los días

- **Darle una regla nueva:** escríbele `Nueva instrucción: …`. Queda en su `Agente.md`. El agente no puede cambiar ese archivo por su cuenta. Si no cabe (el tope son 100 KB) o trae una clave, te dice que no la anotó.
- **Cambiar su carpeta completa:** la copia del paso 2 se usa solo la primera vez. Después manda la del servidor, y lo que cambies en tu computador no llega solo.
- **Un `CLAUDE.md` o tus skills no se cargan solos.** Lo importante va en `Agente.md`.
- **Cada día parte una conversación nueva.** Lo que tenga que recordar, pídele que lo escriba en su carpeta.

### Topes y botón de apagado

| Qué | Dónde | Quién |
|---|---|---|
| **Apagar a todos los agentes** | Oficina → **Equipo → Los agentes** | Quien lidera, con un botón |
| **Mensajes al día por agente** | El mismo lugar | Quien lidera |
| **Cortar solo al tuyo** | Agente → Conectar → **Cortar su acceso** | Tú |
| Vueltas por mensaje (25), minutos por mensaje (10), trabajos al día (60) | `AGENTE_VUELTAS`, `AGENTE_MINUTOS`, `AGENTE_MENSAJES_DIA` | Quien administra el servicio |
| Dejarlo quieto | `AGENTE_APAGADO=1` | Quien administra el servicio |

Al apagarlos, los mensajes esperan en el chat. El del servidor corta en segundos lo que esté haciendo; el que corre en un computador deja de recibir, pero termina lo que ya empezó.

El tope cuenta mensajes, no plata ni tokens. El uso sale del cupo de tu asiento, el mismo que ocupas en tu computador.

### Renovar o anular el token

- **Renovar:** dura un año. Corre `claude setup-token` de nuevo, reemplaza la variable y publica. Si vence antes, tu agente te avisa en el chat y guarda tu mensaje.
- **Si crees que alguien lo vio:** borra la variable y detén el servicio al tiro. Eso lo saca del servidor, pero **no anula el token**. La documentación habla de tokens anulados y no explica cómo anular uno de `setup-token`: búscalo en los ajustes de tu cuenta de Claude y, si no está, pídeselo a quien administra tu plan o a soporte de Anthropic.
- **Si alguien se va de la empresa:** quítale el acceso en la oficina, borra su servicio con su disco y quítale el asiento.

## Qué puede usar el agente del servidor

La lista completa está en un solo archivo: [`agente-servidor/herramientas.json`](agente-servidor/herramientas.json).

- **Puede:** leer, buscar, crear y corregir archivos dentro de su carpeta.
- **No puede:** correr comandos, abrir internet, usar conectores ni crear otros agentes. Tampoco leer fuera de su carpeta ni cambiar su `Agente.md`.

Ese archivo solo puede achicar la lista. Si alguien le agrega otra herramienta, el servicio no parte.

Ninguna llave de otro sistema viene en la imagen ni en la plantilla. El servicio busca llaves que no espera: en sus variables, al partir, y en la carpeta, antes de cada trabajo. Si encuentra una te avisa en el chat, sin mostrarla. El archivo sale de la carpeta y queda aparte en el disco, donde el agente no llega. Reconoce las formas más comunes, no todas.

## Si alguien entra: qué alcanza

| | Con la clave de **una persona** | Con **la oficina tomada** | Con un **archivo o correo con trampa** |
|---|---|---|---|
| **Leer** | Su chat, y todo lo que hay en la carpeta de su agente (se lo pide). No los de otras personas | Los chats de todos y, pidiéndoselo a cada agente, sus carpetas | El agente ya lee su carpeta. No tiene por dónde mandarla afuera |
| **Cambiar** | Los archivos de esa carpeta, y sus instrucciones con `Nueva instrucción:` | Lo mismo, en todas las carpetas | Puede engañarlo para que te conteste mal o cambie un archivo de su carpeta. No sus instrucciones |
| **Correr comandos** | No | En el contenedor de la oficina, sí. En el del agente, no | No |
| **Ver el token de Claude** | No | No | No |
| **Quitar la pausa y el tope de la oficina** | No, salvo que sea quien lidera | **Sí.** Siguen los topes del servicio, que no dependen de la oficina | No |
| **Gastar tu cupo** | Sí, hasta tus topes | Sí, hasta los topes del servicio | Sí, hasta las vueltas y los minutos de ese mensaje |
| **Qué lo frena** | El segundo paso y «Cortar su acceso» | Detener los servicios de los agentes en Railway, no desde la oficina | Leer con ojo lo que te conteste |

**Lo que no se puede evitar:**

- **Quien administra el proyecto en Railway puede llegar al token.** Sellarlo lo esconde en la pantalla, pero quien publica código nuevo en ese servicio puede leerlo.
- **El agente y su servicio corren con el mismo usuario.** Lo único que separa al agente del token son los permisos de Claude Code: por eso el paso 5 no es opcional.
- **El token vive en la memoria del servicio** mientras corre. Queda fuera de lo que el agente puede leer, de los registros, de los errores y del disco. Una falla de Claude Code o del sistema podría saltarse eso.
- **Un enlace en una respuesta puede ser una trampa.** El agente no abre internet, pero tú sí: no toques un enlace raro que venga de un documento.
- **Los archivos y las conversaciones quedan sin cifrar** en el disco del servicio y en sus respaldos.
- Lo que el agente lee viaja a Anthropic, igual que en tu computador.

## Qué se pierde en el servidor

- **Los conectores de claude.ai** (correo, calendario, Drive) y **Remote Control**: el token no los permite.
- Comandos, internet, tus skills y tus programas: los quitamos a propósito.
- Mandarte archivos: contesta con texto. Lo que crea queda en su carpeta.

## Cuándo NO usar tu token

- **Un agente que usan varias personas.** El token es de una persona y su asiento.
- **Un agente para clientes, o dentro de un producto.** Va con una clave de API y un tope de gasto. Este servicio no lo hace: solo acepta el token.
- **Guardar el token de otra persona por ella.** Cada una saca y pega el suyo.

## Qué dice Anthropic, y qué no dice

Leído el 29-dic-2026. Las citas van en inglés, tal cual.

**Lo que dice:**

> For CI pipelines, scripts, or other environments where interactive browser login isn't available, generate a one-year OAuth token with `claude setup-token`

> This token authenticates with your Claude subscription and requires a Pro, Max, Ultra, Team, or Enterprise plan. It can't establish Remote Control sessions or fetch claude.ai connectors.

[code.claude.com/docs/en/authentication](https://code.claude.com/docs/en/authentication#generate-a-long-lived-token)

> OAuth authentication is intended exclusively for purchasers of Claude Free, Pro, Max, Ultra, Team, and Enterprise subscription plans and is designed to support ordinary use of Claude Code and other native Anthropic applications.

> developers may not collect, store, or intermediate Claude.ai credentials or session tokens

> Nor does it prevent an end user from signing in to the unmodified Claude Code binary with their own Claude subscription, including where a platform hosts Claude Code

[code.claude.com/docs/en/legal-and-compliance](https://code.claude.com/docs/en/legal-and-compliance)

**Lo que no dice:** ninguna frase habla de este caso, un agente despierto todo el día en un servidor que contesta los mensajes de su dueña. Tampoco dice si eso cuenta como «ordinary use». Que el token funciona con un plan Team en un ambiente sin navegador, sí lo dice. **Antes de sumar al equipo, revisen las condiciones de su plan** y, si queda la duda, pregúntenle a ventas de Anthropic.

## Qué está probado

- **Con un Claude de mentira** (`pruebas/agente-servidor.test.mjs`): escuchar, contestar, retomar tras una caída, rechazar a otra persona, topes, apagado, token vencido, aviso de llaves, las dos primeras columnas de la tabla y cada hallazgo de la revisión de seguridad.
- **Una revisión de seguridad aparte** (29-dic-2026) no logró sacar el token, salir de la carpeta ni usar otra herramienta. Encontró 4 problemas medios y 4 bajos, ya arreglados. Los arreglos no han pasado por una segunda revisión.
- **Con Claude Code 2.1.358 de verdad y un modelo de mentira** (`pruebas/agente-permisos.test.mjs`): la tercera columna. El «modelo» pidió comandos, internet, la credencial, un atajo hacia afuera y cambiar sus instrucciones; Claude Code le negó todo. Se corrió en un Mac, no en Linux.
- **Sin probar:** un token real, la imagen de Docker, Railway, y cuánta memoria y cupo gasta. Anthropic pide 4 GB de RAM para Claude Code: revisa que tu plan los dé.

Para subir la versión de Claude Code: cámbiala en `agente-servidor/Dockerfile` y corre antes `PRUEBA_CLAUDE_REAL=1 node --test pruebas/agente-permisos.test.mjs` con esa versión instalada.
