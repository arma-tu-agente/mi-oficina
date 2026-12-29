<img src="docs/marca/banner.png" width="100%" alt="Mi oficina: tu equipo de agentes, en un solo lugar">

# Construye la oficina virtual para tu equipo y tus agentes

**Una oficina en pixel art para ver y hablar con tus agentes de IA, para quien tiene un negocio y no programa.**

Es parte de Arma tu Agente. ¡Préndela y saluda a tu equipo! La oficina es sin costo; tu agente corre en Claude Code, con cuenta pagada.

<p align="center">
  <a href="#pártela-en-5-minutos"><img src="docs/marca/boton-partir.png" width="270" alt="Partir en 5 minutos"></a>
  <a href="#conecta-tu-agente"><img src="docs/marca/boton-conectar.png" width="270" alt="Conectar mi agente"></a>
</p>

![El mapa de la oficina, con sus salas, los agentes y el chat](docs/captura.png)

## Así se usa

<img src="docs/marca/como-se-usa.png" width="100%" alt="1, préndela. 2, conecta a tus agentes. 3, conversa.">

## Qué puedes hacer

- **Hoy:** ver tu calendario, tus metas y lo que espera tu sí. Dos minutos antes de cada reunión, la oficina te avisa.
- **Oficina:** ver dónde está cada uno y qué hace, mover tu avatar por las salas (disponible, en focus, grabando), y escribirle a todo el equipo. Tu agente mantiene tu estado al día: «En reunión hasta las 17:30». Tu personaje se cambia por partes: pídeselo a tu agente («ponme una polera verde»).
- **Operaciones:** ver qué hizo cada agente y qué le toca después.
- **Studio:** ordenar tus videos, carruseles, ideas y guiones, revisar un carrusel lámina por lámina, y grabarte con el guion en pantalla, por partes.
- **Llamar:** hablar por voz con tu agente, sin escribir. Necesita dos programas más: [cómo se activa](LEEME.md#llamada-opcional).
- **Agente:** conversar con cada agente, mandarle fotos, audios, videos y PDF, y responder sus cards con «Dale», «Cambiar», «Más info», «Después» o «Descartar».
- **En equipo:** la misma oficina para varias personas, cada una con su clave, su avatar y su chat privado con su agente.

La oficina muestra y anota. No publica, no envía y no gasta nada por sí sola.

## Pártela en 5 minutos

Necesitas un Mac, [Node](https://nodejs.org) 22.13 o más nuevo y Git. No hay nada más que instalar.

En la Terminal:

```bash
git clone https://github.com/arma-tu-agente/mi-oficina.git
cd mi-oficina
OFICINA_DUENO="Tu nombre" node servidor.mjs
```

Abre <http://127.0.0.1:3064>. Vas a ver una pastelería inventada: son datos de ejemplo, para que mires todo sin miedo. Deja esa ventana de la Terminal abierta; para apagar la oficina, `Control + C`.

Para poner tu información: [Configurar](LEEME.md#configurar) y [Las fuentes](LEEME.md#las-fuentes).

## Conecta tu agente

Con la oficina prendida, abre tu agente en Claude Code, en este mismo computador, y pégale esto (cambia la ruta por la tuya):

> Conéctate a mi oficina. Está en `../mi-oficina`. Lee su `CONECTAR-UN-AGENTE.md`, anótate como `mi-agente` y quédate escuchando. Cada vez que te llegue un mensaje, respóndeme y vuelve a escuchar. Mantén tu estado al día: al partir una tarea, al quedar esperando y al terminar.

Por debajo usa tres comandos, desde la carpeta de la oficina:

```bash
node chat.mjs conectar mi-agente "Mi agente" "De qué se ocupa"
node chat.mjs esperar --agente mi-agente
echo "Hola, ya estoy acá" | node chat.mjs responder --agente mi-agente
```

El segundo se queda esperando hasta que le escribas. En la pestaña **Agente**, elige su ficha y salúdalo. El detalle (cards, metas y avatar) está en [CONECTAR-UN-AGENTE.md](CONECTAR-UN-AGENTE.md).

**¿Son varios?** Una misma oficina sirve para un equipo: cada persona entra con su clave, mueve su avatar y conversa en privado con su agente, que se conecta desde su computador. Quien lidera sigue [GUIA-LIDER.md](GUIA-LIDER.md); cada persona, [GUIA-PERSONA.md](GUIA-PERSONA.md). Son 10 minutos cada una.

**¿En tu computador o en un servidor?** En tu computador, Claude Code usa tu propia cuenta y no pide ningún token: es el camino si tu agente usa tu correo, tu calendario o tus sistemas. Para que conteste siempre hay un camino en un servidor, todavía **experimental**. Los dos están en [AGENTE-EN-SERVIDOR.md](AGENTE-EN-SERVIDOR.md).

## Cómo se une con los otros dos

```mermaid
flowchart LR
    T["Tú"] <--> P["La pantalla<br/>mi-oficina"]
    P <--> D[("Carpeta de datos<br/>en tu computador")]
    D <-->|"chat.mjs"| A["mi-agente<br/>tu agente, en Claude Code"]
```

- [**mi-agente**](https://github.com/arma-tu-agente/mi-agente): el agente. Lo que sabe, lo que hace y lo que nunca hace sin tu sí.
- [**agent-ui**](https://github.com/arma-tu-agente/agent-ui): la pantalla chica: solo el chat, las cards y las metas.
- **mi-oficina** (este repo): esa misma pantalla, más tu día, el mapa, Operaciones y Studio.

Parte con mi-agente y **una** pantalla. Las dos usan los mismos comandos y guardan los datos de la misma forma, así que puedes cambiarte después: parte la otra con la misma carpeta en `OFICINA_DATOS`.


## Dónde quedan tus datos

- **En tu computador.** El chat, las decisiones y las metas quedan en `datos-ejemplo/oficina`, que no se sube a GitHub. Para usar tu propia carpeta, define `OFICINA_DATOS` ([cómo](LEEME.md#configurar)).
- **La oficina no manda nada afuera** y solo se abre desde tu computador, salvo que tú la [publiques en internet](LEEME.md#en-internet-opcional), con clave.
- **Lo que sí sale:** tu agente corre en Claude Code: lo que lee para trabajar, incluidos tus mensajes, lo procesa Claude en internet, con tu cuenta. En la [llamada](LEEME.md#llamada-opcional), el audio se transcribe en tu computador y lo que dijiste le llega a tu agente como texto.

## Si algo falla

<details>
<summary>¿Algo no parte? Mira acá</summary>

- **Sale `EADDRINUSE`:** ya hay algo en ese puerto, quizás la misma oficina (u otra que ya tenías). Ciérralo o usa otro: `OFICINA_PUERTO=3080 node servidor.mjs`, y abre <http://127.0.0.1:3080>.
- **Sale un error al partir, o las notas del día no se leen:** tu Node es antiguo. Mira la versión con `node --version` y actualízalo.
- **«Llamar» no parte:** falta `whisper` o `ffmpeg` ([la tabla](LEEME.md#llamada-opcional)), o tu agente no está escuchando.
- **No puedes mandar audios ni videos:** falta `ffmpeg` en el computador de la oficina. Las imágenes y los PDF entran igual.
- **Tu agente no aparece en la pestaña Agente:** si partiste la oficina con `OFICINA_DATOS`, tu agente tiene que usar esa misma variable en sus comandos.
- **Tu agente aparece, pero no contesta:** corre `node chat.mjs agentes`. Si no dice «escuchando», pídele que vuelva a escuchar: la espera termina con cada mensaje y hay que lanzarla de nuevo.

El aviso `ExperimentalWarning: SQLite` es normal. Todo lo demás está en [LEEME.md](LEEME.md).

</details>

## Licencia

**Úsala en lo tuyo, también en tu empresa.** Puedes cambiarla y compartirla con esta misma licencia. Lo que no puedes es venderla ni ofrecer con ella un producto o servicio que compita con este o con los de Villelabs.

Es la [PolyForm Shield 1.0.0](LICENSE.md): este resumen ayuda a leerla, pero manda el texto completo. © 2026 Álvaro Villena, Villelabs. Las letras Nunito y Silkscreen van con su propia licencia, SIL Open Font License 1.1.

## Sigue armando tu agente

<p align="center">
  <a href="https://github.com/arma-tu-agente/skills"><img src="docs/marca/ver-skills.png" width="49%" alt="Skills: menos pega repetida"></a>
  <a href="https://github.com/arma-tu-agente/mi-agente"><img src="docs/marca/ver-mi-agente.png" width="49%" alt="Mi-Agente: sabe cómo trabajas"></a>
  <a href="https://github.com/arma-tu-agente/agent-ui"><img src="docs/marca/ver-agent-ui.png" width="49%" alt="Agent UI: conversa con él"></a>
  <a href="https://github.com/arma-tu-agente/marketing-skills-arma-tu-agente"><img src="docs/marca/ver-marketing.png" width="49%" alt="Marketing: qué arreglar primero"></a>
</p>

<p align="center">
  <a href="https://villelab.com/arma-tu-agente/productos/"><img src="docs/marca/boton-productos.png" width="270" alt="Ver todo lo que hay"></a>
  <a href="https://armatuagente.cl"><img src="docs/marca/boton-curso.png" width="270" alt="Ir a armatuagente.cl"></a>
</p>
