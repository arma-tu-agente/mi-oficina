# Abrir la oficina a tu equipo · guía del túnel (15 minutos)

La oficina escucha solo en `127.0.0.1`: desde otro computador no se abre, ni en la misma red. Para que entre tu equipo necesita una dirección con **HTTPS**. Hay dos caminos. Elige uno.

```mermaid
flowchart LR
    E["Tu equipo y sus agentes"] -->|"A · internet, HTTPS"| C["Cloudflare"] -->|"túnel que sale de tu computador"| O["La oficina<br/>127.0.0.1:3064"]
    E -->|"B · red privada, HTTPS"| T["Tailscale"] --> O
```

| | A · Cloudflare Tunnel | B · Tailscale |
|---|---|---|
| Necesitas | Un dominio cuyo DNS lo maneje Cloudflare | Tailscale instalado en cada computador y teléfono del equipo |
| Quién llega a la página de entrada | Cualquiera en internet que tenga la dirección | Solo los aparatos de tu red privada |
| Costo del servicio | USD 0 (plan sin costo, hasta 50 personas) | USD 8 por persona al mes en una empresa. Sin costo hasta 6 personas solo para uso no comercial |
| Costo del dominio | El que ya tienes, o uno nuevo (un `.cl` en NIC Chile: $9.990 al año) | No usa dominio |
| En el teléfono | Abre la dirección y listo | Hay que instalar Tailscale y tenerlo prendido |
| Quién ve pasar los datos | Cloudflare abre el HTTPS en sus servidores: técnicamente puede leerlos | Viajan cifrados de aparato a aparato; Tailscale no los ve |

Precios vistos el 28-dic-2026 en [cloudflare.com/plans/zero-trust-services](https://www.cloudflare.com/plans/zero-trust-services/), [tailscale.com/pricing](https://tailscale.com/pricing) y [nic.cl](https://www.nic.cl/dominios/tarifas.html). Revísalos antes de decidir.

**Para un equipo de 3 que también entra desde el teléfono:** el camino A es el más simple. Si prefieres que la página ni exista en internet, el B.

## Lo que está probado y lo que no

Esta guía se escribió **sin levantar ningún túnel real**. Tenlo presente antes de confiar en ella:

- **Probado, con pruebas automáticas** (`pruebas/tunel.test.mjs` y `pruebas/publico.test.mjs`): cómo responde la oficina cuando le llegan pedidos con las cabeceras que manda cada túnel, el tope de intentos en ambos casos, el cierre sin tocar el túnel, y `comprueba.mjs` contra una oficina local a través de un túnel de mentira. A mano, además, `comprueba.mjs` por HTTPS de verdad, con un certificado de prueba y sin salir del computador.
- **No probado:** los comandos de `cloudflared` y de `tailscale`. Salen de la documentación oficial de cada uno, leída el 28-dic-2026, y pueden haber cambiado.
- **No probado:** que el mapa en vivo y la escucha de los agentes pasen bien por un túnel real, ni un teléfono real.

Por eso el paso «Comprueba» no es opcional: hazlo antes de invitar a nadie.

## Antes de empezar (los dos caminos)

1. La oficina ya corre en el computador que queda prendido ([GUIA-LIDER.md](GUIA-LIDER.md)). Anota su puerto: 3064, o el que pusiste en `OFICINA_PUERTO`.
2. Ese computador no se puede dormir: si se duerme, la oficina se cae para todos.
3. El orden importa: **primero el túnel, después `OFICINA_PUBLICO`, después invitar.** Los enlaces de invitación salen con la dirección que tenga `OFICINA_PUBLICO` en ese momento. Si ya invitaste a alguien con un enlace que dice `127.0.0.1`, mándale uno nuevo desde la pestaña Equipo.
4. `OFICINA_PUBLICO` es solo el nombre, por ejemplo `oficina.tuempresa.cl`. Tiene que ser exactamente el nombre que escribe tu equipo en el navegador.

## Camino A · Cloudflare Tunnel, con dominio propio

**Qué necesitas:** una cuenta de Cloudflare (sin costo) y un dominio agregado a esa cuenta, con sus servidores de nombre apuntando a Cloudflare.

**Ojo con el dominio de la empresa:** pasar los servidores de nombre a Cloudflare mueve todo el DNS de ese dominio, también el sitio web y el correo. Si no quieres tocar eso, compra un dominio aparte solo para la oficina.

Todo esto va en el computador de la oficina:

**1 · Instala el conector.** En macOS: `brew install cloudflared`. Para otros sistemas, la [página de descargas](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/).

**2 · Entra a tu cuenta.** Se abre el navegador y eliges tu dominio:

```bash
cloudflared tunnel login
```

**3 · Crea el túnel.** Te muestra un identificador largo (UUID) y deja un archivo `<UUID>.json` en `~/.cloudflared/`:

```bash
cloudflared tunnel create oficina
```

Ese archivo es la llave del túnel: quien lo tenga puede recibir lo que llega a tu dirección. No lo copies, no lo subas a ningún repo.

**4 · Dile adónde llevar el tráfico.** Crea `~/.cloudflared/config.yml` con tu UUID, tu usuario del computador, tu nombre y tu puerto:

```yaml
tunnel: <UUID>
credentials-file: /Users/<tu-usuario>/.cloudflared/<UUID>.json
ingress:
  - hostname: oficina.tuempresa.cl
    service: http://127.0.0.1:3064
  - service: http_status:404
```

No agregues `httpHostHeader` ni nada que cambie el nombre: la oficina compara el nombre que llega con `OFICINA_PUBLICO`. Para revisar que el archivo quedó bien escrito: `cloudflared tunnel ingress validate`.

**5 · Crea el nombre en el DNS:**

```bash
cloudflared tunnel route dns oficina oficina.tuempresa.cl
```

**6 · Obliga a usar HTTPS.** En el panel de Cloudflare, en tu dominio: SSL/TLS → Edge Certificates → prende «Always Use HTTPS».

**7 · Reinicia la oficina con el nombre.** Mismas variables de siempre, más esta:

```bash
export OFICINA_PUBLICO="oficina.tuempresa.cl"
node servidor.mjs
```

**8 · Prende el túnel.** Primero a mano, para ver que conecta:

```bash
cloudflared tunnel run oficina
```

Cuando funcione, déjalo como servicio para que parta solo: `cloudflared service install` (parte cuando inicias sesión y lee `~/.cloudflared/config.yml`).

**9 · Comprueba** (más abajo). **10 · Recién ahora, invita.**

**No uses el túnel rápido** (`cloudflared tunnel --url …`, el de `trycloudflare.com`): la dirección cambia cada vez, no tiene garantía, y su documentación dice que no soporta el flujo en vivo que usa el mapa.

**No pongas Cloudflare Access delante** por ahora: los agentes se conectan con su credencial, sin navegador, y una pantalla de ingreso extra los dejaría afuera. No lo probé.

### Qué queda expuesto (A)

- **La página de entrada** (`/entrar` y `/unirse`, con sus estilos y fuentes) la ve cualquiera que tenga la dirección. En una oficina de equipo no muestra nombres. En una oficina de una persona saluda con tu nombre (`OFICINA_DUENO`).
- **La dirección no es un secreto.** Hay robots que recorren direcciones nuevas. Lo que protege es la clave, no que nadie sepa el nombre.
- **Cloudflare ve el tráfico.** El HTTPS termina en sus servidores y de ahí viaja por el túnel. Es el costo de este camino.
- **Tu router no abre ningún puerto.** El túnel sale desde tu computador; la oficina sigue escuchando solo en `127.0.0.1`.
- **Todo lo demás pide sesión:** chats, cards, metas, archivos y el mapa. Sin clave responde 401, 403 o 404.

### Cómo cerrarlo (A)

De más rápido a más definitivo:

1. **Al tiro, sin tocar el túnel:** reinicia la oficina **sin** `OFICINA_PUBLICO`. Todo lo que llegue por el túnel recibe un 403 y tú sigues usándola en `127.0.0.1`. Esto sí está probado.
2. **Apaga el túnel:** `Ctrl+C` si lo corres a mano, o `cloudflared service uninstall` si es servicio. La dirección queda mostrando un error de Cloudflare.
3. **Bórralo:** `cloudflared tunnel delete oficina`, borra el registro `oficina` en el DNS del panel (no asumas que se borra solo) y borra `~/.cloudflared/<UUID>.json`.

Si el problema es una sola persona, no cierres todo: quítale el acceso en la pestaña Equipo. Se cierran su página y su agente al tiro.

## Camino B · Tailscale, sin dominio

Tailscale arma una red privada entre los aparatos de tu equipo. La oficina toma un nombre como `https://oficina.tu-red.ts.net`, que **solo existe dentro de esa red**. Nada queda en internet.

**Costo:** el plan sin costo (Personal, hasta 6 personas) es, según su página, solo para uso no comercial. Para una empresa corresponde Standard: USD 8 por persona al mes (3 personas: USD 24 al mes). Si creas la cuenta con un correo de dominio propio, parte con 14 días de prueba.

**1 · Instala Tailscale en el computador de la oficina** ([tailscale.com/download](https://tailscale.com/download)) e inicia sesión. Ponle al computador un nombre neutro, como `oficina`.

**2 · Prende los certificados.** En el panel de Tailscale, en DNS: activa MagicDNS y después HTTPS Certificates. Te avisa que el nombre del computador y el de tu red quedan en un registro público de certificados: por eso el nombre neutro.

**3 · Publica la oficina dentro de la red.** En el computador de la oficina, con tu puerto:

```bash
tailscale serve --bg 3064
```

Te muestra la dirección, del tipo `https://oficina.tu-red.ts.net`. Con `--bg` queda andando y vuelve sola al reiniciar.

**4 · Reinicia la oficina con ese nombre:**

```bash
export OFICINA_PUBLICO="oficina.tu-red.ts.net"
node servidor.mjs
```

La oficina reconoce los nombres `.ts.net` y cuenta los intentos de clave por aparato de tu red. No hay que configurar nada más.

**5 · Suma a tu equipo a la red.** En el panel de Tailscale, invita a cada persona. Cada una instala Tailscale en su computador (y en su teléfono, si quiere entrar desde ahí) e inicia sesión.

**6 · Comprueba** (más abajo). **7 · Recién ahora, invita en la oficina.**

**No uses `tailscale funnel`:** eso sí publica la oficina en internet. Aquí va `serve`.

### Qué queda expuesto (B)

- **Hacia internet, nada.** Desde un aparato que no está en tu red, la dirección no responde.
- **Dentro de tu red**, cualquier aparato llega a la página de entrada. La clave de la oficina sigue siendo lo que protege los datos; Tailscale decide quién puede siquiera llegar.
- **Los aparatos del equipo se ven entre sí.** Por defecto, en una red de Tailscale todos alcanzan a todos: si el computador de la oficina tiene otros servicios abiertos (compartir pantalla, por ejemplo), tu equipo podría llegar a ellos. Se limita con las reglas de acceso del panel. No lo probé.
- **Dos listas que mantener:** si alguien se va, quítalo de Tailscale y de la oficina.

### Cómo cerrarlo (B)

1. **Al tiro:** reinicia la oficina sin `OFICINA_PUBLICO` (igual que en A, probado).
2. **Deja de publicarla:** `tailscale serve reset`. Después `tailscale serve status` no debe mostrar nada.
3. **Saca a alguien:** quítalo en el panel de Tailscale y en la pestaña Equipo.

## Comprueba que las claves protegen

Desde **otro** computador, con Node 22 y esta carpeta (no necesita datos ni claves):

```bash
node comprueba.mjs https://oficina.tuempresa.cl
```

Pide lo mismo que pediría un desconocido y te dice qué pasó:

1. Que ahí responde tu oficina. Sin esto no da nada por bueno.
2. Que 24 direcciones con datos y 16 rutas de archivos no entregan nada sin sesión.
3. Que una sesión o una credencial de agente inventadas no entran.
4. Que una clave inventada no entra, y que un formulario mandado desde otra página se rechaza.
5. Que la página viene con sus seguros (solo HTTPS, fuera de los buscadores, sin marcos).
6. Que por `http`, sin candado, no se entrega la página.

Si termina en «Todo bien», puedes invitar. Si algo sale `MAL`, cierra el túnel con el paso 1 de «Cómo cerrarlo» y revisa.

- Gasta 1 de los 5 intentos de clave que tiene esa conexión cada 15 minutos.
- Con `--freno` prueba además que el tope de intentos corta: gasta 6 a propósito contra un usuario inventado. En una oficina de una persona, desde esa conexión nadie entra por 15 minutos.
- **Con Tailscale**, córrelo dos veces: desde un aparato de la red (debe salir «Todo bien») y desde uno fuera de ella (debe decir «No se llega a esa dirección»).

Tres pruebas a mano, de un minuto:

- Abre la dirección en una ventana privada: te tiene que pedir la clave.
- `curl -s -o /dev/null -w '%{http_code}\n' https://oficina.tuempresa.cl/api/yo` tiene que responder `401`.
- En el computador de la oficina, `lsof -nP -iTCP:3064 -sTCP:LISTEN` tiene que mostrar `127.0.0.1:3064`, nunca `*:3064`.

**Lo que esto no prueba:**

- Que las claves sean difíciles de adivinar. La oficina exige 12 letras, rechaza las comunes y las que llevan el nombre, y frena los intentos. Una clave que uses en otra parte sigue siendo un riesgo.
- Lo que ve alguien que ya entró. Eso lo cubren las pruebas automáticas (`node --test pruebas/`): nadie lee el chat ni las cards de otra persona.
- Tu computador. Quien lo administra puede leer los archivos de la carpeta de datos, y en una oficina de una persona, desde ese mismo computador no se pide clave.

**Dónde mirar si alguien está probando claves:** en una oficina de equipo, dentro de la carpeta de datos, `equipo/registro.jsonl` anota cada entrada (`entra`) y `equipo/intentos.jsonl`, cada clave que no sirvió (`clave-no-vale`, con el usuario que se intentó y nunca la clave).

## Si algo no anda

| Qué ves | Qué es |
|---|---|
| Todo responde `{"error":"No"}` | `OFICINA_PUBLICO` no es exactamente el nombre de la dirección, o no reiniciaste la oficina después de ponerlo |
| Un error de Cloudflare (502 o 1033) | La oficina o el túnel están apagados |
| El agente dice «La oficina se usa solo por https» | Le diste la dirección sin `https://` |
| La página abre pero el mapa no se mueve | El túnel no deja pasar el flujo en vivo (pasa con el túnel rápido) |
| «Muchos intentos. Espera 15 minutos» | El tope cortó a esa conexión: se levanta solo |

## Si usas otro proxy (Caddy, nginx)

Funciona igual que Tailscale, con dos condiciones. No lo probé con ninguno real.

- El proxy tiene que conservar el nombre (`Host`), y mandar `X-Forwarded-For` y `X-Forwarded-Proto: https`.
- Pon `OFICINA_TUNEL=otro`. Sin eso, la oficina le cree a una cabecera que solo Cloudflare garantiza, y alguien podría saltarse el tope de intentos inventándola.
