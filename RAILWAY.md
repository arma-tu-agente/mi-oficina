# Un piso en Railway · paso a paso

Un piso es una oficina de equipo: su proyecto, su disco y su dirección. No comparte nada con los otros pisos.

```mermaid
flowchart LR
    P["Tú y tu equipo<br/>navegador, su clave"] -->|HTTPS| R["Borde de Railway"]
    A["Tu agente, en tu computador<br/>solo sale, con su credencial"] -->|HTTPS| R
    R --> O["El piso<br/>servidor.mjs"]
    O -->|"una frase · red interna, otra clave"| W["El oído<br/>voz-servicio"]
    O --> V[("Volumen<br/>/datos/oficina")]
    O -.->|"respaldo cifrado"| F["Fuera de Railway"]
```

## Qué está probado y qué no
- **Probado en un Mac** (`pruebas/nube.test.mjs`, `respaldo.test.mjs` y `llamada-equipo.test.mjs`): el arranque en modo nube, las claves, el agente por HTTPS a través de un borde de mentira, el apagado, el respaldo de ida y vuelta, y la llamada con el oído aparte (con whisper de verdad y con un proveedor de mentira).
- **Sin probar:** Railway de verdad y la imagen de Docker (el computador donde se hizo no tiene Docker). Tampoco dejar de ser root en un contenedor real (se probó con un sistema de mentira), ni un proveedor de transcripción real, ni la llamada en un teléfono de verdad.
- Lo de Railway sale de su documentación, leída el 29-dic-2026.

## Quién hace qué
| Tú, con tus manos | Tu agente |
|---|---|
| Cuenta, plan, tope de gasto y doble verificación | Hace el código del piso y corre las pruebas |
| Crear el proyecto y el volumen | Deja listos los valores que no son secretos |
| Pegar y sellar las variables secretas | Nunca ve el código ni la clave del respaldo |
| Los registros del dominio | Corre `comprueba.mjs` desde afuera |
| Tu clave y tu código de recuperación | Se conecta con el código que le das |
| Decir «sí» antes de meter datos reales | Baja y revisa el respaldo |

## Levantar un piso

**1 · Cuenta (tú).** En Railway: plan pagado (Hobby USD 5 al mes, Pro USD 20, con ese uso incluido), doble verificación prendida y un tope de gasto. Ojo: al llegar al tope duro, Railway apaga los servicios.

**2 · Los dos secretos (tú, en tu terminal).** Guárdalos en tu gestor de claves. No van a un chat ni a un repo.

```bash
node nube.mjs codigo piso-1.oficina.tuempresa.cl   # el código de quien lidera y tu enlace
node respaldo.mjs clave                            # la clave del respaldo
```

**3 · Proyecto (tú).** Un proyecto nuevo con un servicio vacío. Adentro va solo el piso y, si tiene llamada, su oído. Conéctale un volumen montado en `/datos`.

**4 · Variables (tú).** Las que dicen **sellada** van selladas: después de sellarlas no se pueden volver a leer.

| Variable | Valor |
|---|---|
| `OFICINA_PUBLICO` | `piso-1.oficina.tuempresa.cl`, sin `https://` |
| `OFICINA_NOMBRE` | El nombre del piso |
| `OFICINA_LIDER` | Tu nombre |
| `RAILWAY_RUN_UID` | `0` (el volumen llega con dueño root; la oficina deja de ser root antes de atender) |
| `RAILWAY_DEPLOYMENT_DRAINING_SECONDS` | `10` (sin esto, Railway corta en seco al actualizar) |
| `OFICINA_CLIENTE` | `1` si es de un cliente: todos necesitan el segundo paso. Sin ella se exige igual desde que hay dos personas; con `0`, es opcional |
| `OFICINA_CODIGO_LIDER` | El código del paso 2 · **sellada** |
| `OFICINA_RESPALDO_CLAVE` | La clave del paso 2 · **sellada** |

`PORT` y las del volumen las pone Railway. `OFICINA_NUBE` y `OFICINA_DATOS` ya vienen en el Dockerfile.

**5 · Ajustes del servicio (tú).** Healthcheck: `/salud`. Restart policy: `Always`. Serverless: apagado. Respaldos del volumen: diario. Van en el panel: `railway.json` deja de leerse el 1-ene-2027.

**6 · Dominio (tú).** Agrégalo en el servicio y crea en tu DNS los **dos** registros que te muestra (CNAME y TXT). En Cloudflare, con la nube **gris**: con la naranja, todos parecerían venir de la misma dirección y compartirían el tope de intentos. Usa números en la dirección, no nombres de clientes: los certificados quedan en un registro público.

**7 · Subir el código (tu agente, con tu sí).** Desde esta carpeta: `railway up`. No sube lo que está en `.gitignore`. Para agregar audios y videos al chat, define `CON_AUDIO=1` antes (instala ffmpeg).

**8 · Entrar (tú).** Abre tu enlace del paso 2, crea tu clave (12 letras o más; sirven tres o cuatro palabras que no tengan que ver contigo) y guarda tu código de recuperación. Activa el **segundo paso** en «Tu cuenta». El enlace dura 24 horas desde que el piso parte. **Después borra `OFICINA_CODIGO_LIDER`.**

**9 · Comprobar (tu agente).** Desde otro computador. Si algo sale `MAL`, pon `OFICINA_MANTENCION=1` y no metas datos. Cierra con cualquier valor que no sea vacío ni `0`.

```bash
node comprueba.mjs https://piso-1.oficina.tuempresa.cl --freno
```

`--freno` inventa una dirección distinta en cada intento: así se ve si Railway de verdad pisa esa cabecera. Es lo primero que hay que mirar, porque su documentación no lo dice. Después **entra desde otra red** (el teléfono sin wifi): tiene que dejarte. Si `comprueba.mjs` dice que no llega `X-Real-IP`, no invites a nadie: todos comparten el mismo tope.

**10 · Conectar al agente.** Pide el código en la pestaña Agente y, en la carpeta del agente:

```bash
node conexion.mjs conectar mi-agente "Mi agente" --oficina https://piso-1.oficina.tuempresa.cl --codigo XXXXX-XXXXX
node conexion.mjs esperar
```

El agente siempre llama hacia afuera. No abre ningún puerto en tu computador.

¿Que el agente también quede siempre despierto? Va en otro servicio, uno por persona, con su propio token: [AGENTE-EN-SERVIDOR.md](AGENTE-EN-SERVIDOR.md).

## La llamada
La persona habla con **su agente**, no con un recepcionista. Su teléfono manda una frase, el oído la pasa a texto, el texto le llega al agente por el chat y la respuesta la dice el teléfono.

### Qué oído conviene
Con 30 minutos de llamada al día (15 horas al mes). Precios oficiales del 29-dic-2026.

| | A. Whisper propio, siempre prendido | B. El mismo, solo en la llamada | **C. Transcripción por minuto** |
|---|---|---|---|
| **Costo al mes** | Unos USD 16 | Entre USD 1 y 2 | **USD 2,7** con OpenAI mini · USD 0,6 a 0,8 con Groq. Más USD 0,25 del intermediario |
| **Demora por frase** | «small»: 3 a 5 s (supuesto) | Igual que A. Con «base», 1 a 2 s (supuesto) | 0,5 a 1,5 s (supuesto) |
| **Partir en frío** | No aplica | 3,5 s medidos en un Mac; en Railway, más | Nada |
| **A dónde va el audio** | Se queda en Railway | Se queda en Railway | Sale al proveedor, en EE. UU. |
| **Memoria** | 1,5 GB, todo el día | 1,5 GB en la llamada y 10 minutos más; después, 25 MB | 25 MB |

**Lo medido hoy**
| Dónde | Frase de 3 s | Frase de 14 s | Memoria |
|---|---|---|---|
| Oficina del Mac, con tarjeta gráfica (62 frases reales) | | **0,9 s** de mediana (15 s de audio); 1,5 s en las lentas | |
| Mismo Mac, solo procesador, «small», 4 hilos | 1,7 s | 2,3 s | 2,2 GB |
| Mismo Mac, solo procesador, «base», 4 hilos | 0,4 s | 0,6 s | 0,8 GB |

**Recomendación: C, con `gpt-4o-mini-transcribe` de OpenAI.**
- La página de planes de Railway no ofrece tarjetas gráficas. Sin una, el mismo whisper demora más del doble que hoy, incluso en un Mac rápido: **A y B con «small» se sentirían peor.**
- OpenAI dice que en esa ruta [no entrena con el audio ni lo guarda](https://developers.openai.com/api/docs/guides/your-data). Groq cuesta menos, pero puede [guardar hasta 30 días por fallas o abuso](https://console.groq.com/docs/your-data) si no se activa su opción de no guardar.
- **B con «base» es la salida para un cliente que no quiera mandar su voz a un tercero.** Escribe peor los nombres y el ruido: hay que oírlo con sus frases.
- Cambiar de una a otra es una variable. **La demora real se mide en Railway antes de prometerla.**

**Cómo salió el costo.** Memoria USD 10 por GB al mes y procesador USD 20 por núcleo ([Railway](https://docs.railway.com/pricing/plans)). A: 1,5 GB todo el mes. B: 15 horas de llamada y 10 de espera para apagarse. Procesador, 3.600 frases de 10 a 30 segundos de núcleo (supuesto). C: 900 minutos a USD 0,003 ([OpenAI](https://developers.openai.com/api/docs/pricing)) o 15 horas a USD 0,04 ([Groq](https://console.groq.com/docs/speech-to-text)), que cobra mínimo 10 segundos por frase. Es el techo: supone que la persona habla todo el rato. La memoria de A y B sale de la [tabla de faster-whisper](https://github.com/SYSTRAN/faster-whisper), igual que la demora: 13 minutos de audio en 1 minuto 42, con 8 hilos.

**Por qué no el modo «dormir» de Railway para B.** Tras 5 a 10 minutos sin tráfico apaga el contenedor, y el [primer pedido puede fallar](https://docs.railway.com/deployments/serverless). El servicio ya apaga solo el modelo y queda en 25 MB (USD 0,25 al mes). La oficina igual insiste si el oído viene despertando.

### La voz que contesta
| Opción | Costo | Estado |
|---|---|---|
| **La voz del teléfono** (recomendada para partir) | 0, y sin espera | Lista. La oficina manda el texto y el teléfono lo dice. Cambia según el aparato |
| Voz del Mac (`say`, Paulina) | 0 | Es la de la oficina de una persona. **Solo existe en macOS:** en Railway no hay |
| Kokoro, en el oído | Más memoria | No está hecho ni medido |
| Voz por minuto (OpenAI `tts-1`, USD 15 por millón de letras) | Unos USD 7 al mes con 15 minutos de respuesta al día (supuesto) | No está hecho |

En el Mac, armar la voz demora cerca de 1 segundo antes de sonar. Con la del teléfono esa espera no existe, y compensa parte de lo que agregue la red.

### Levantar el oído
1. **Tú:** crea otro servicio en el mismo proyecto, llamado `oido`, con la carpeta `voz-servicio/`. **Sin dominio público** y sin volumen. Healthcheck: `/salud`.
2. **Tú:** haz una clave con `node respaldo.mjs clave` y ponla, sellada, en los dos lados: `VOZ_CLAVE` en el oído y `OFICINA_VOZ_CLAVE` en el piso.
3. En el oído, `PORT` = `8080` y además:

| Para | Variables del oído |
|---|---|
| **C**, OpenAI | `VOZ_MOTOR=api` · `VOZ_API_URL=https://api.openai.com/v1/audio/transcriptions` · `VOZ_API_MODELO=gpt-4o-mini-transcribe` · `VOZ_API_CLAVE` (**sellada**, de un proyecto con tope de gasto) |
| **C**, Groq | Igual, con `https://api.groq.com/openai/v1/audio/transcriptions` y `whisper-large-v3-turbo` |
| **B** | `CON_MODELO=1` · `VOZ_MOTOR=whisper` · `VOZ_MODELO=base` |

4. En el piso, `OFICINA_VOZ_URL` = `http://oido.railway.internal:8080`.
5. **El tope de voz por día** va en el piso: `OFICINA_VOZ_MIN_PERSONA` (60 minutos) y `OFICINA_VOZ_MIN_OFICINA` (120, entre todos). Con el precio de C son unos USD 11 al mes como máximo. Al llegar, se dice claro y se sigue por escrito. Van solo números: con otra cosa, el piso no parte. Igual pon un tope en la cuenta del proveedor.
6. `VOZ_PISTA`: una frase con los nombres propios que más usas. Ayuda a escribirlos bien. Con C también viaja al proveedor.
7. **Prueba** de 2 minutos desde tu teléfono: llama, interrumpe a tu agente y apaga el oído. Tiene que decir «La voz no contesta» y dejarte escribir.

**Ojo con el tope de 15 minutos de Railway:** corta la conexión, no la llamada. La página vuelve sola y pide desde donde iba.

## Respaldo
```bash
# bajar uno cifrado, sin dejarlo en el servidor
railway ssh -- node respaldo.mjs crear --salida - > piso-1.respaldo
# comprobar que se abre (la clave, en un archivo tuyo con permiso 600)
OFICINA_RESPALDO_CLAVE_ARCHIVO=~/clave-piso-1 node respaldo.mjs revisar piso-1.respaldo
```

**Restaurar en un servicio:**
1. Pon `OFICINA_MANTENCION=1`. Nadie entra mientras tanto.
2. Si ya hay una oficina en el volumen, muévela: `railway ssh -- mv /datos/oficina /datos/oficina-anterior`.
3. `railway volume files upload ./piso-1.respaldo /piso-1.respaldo`
4. `railway ssh -- node respaldo.mjs restaurar /datos/piso-1.respaldo --en /datos/oficina`
5. Quita `OFICINA_MANTENCION`. Todos entran con su clave de siempre.

- Un respaldo viejo **trae de vuelta** a las personas y agentes que quitaste después. Revisa la lista al restaurar.
- No copia enlaces a otras carpetas (avisa cuáles).
- Si se borra el volumen, se borran sus respaldos de Railway. Por eso, la copia de afuera.
- Falta comprobar que `railway ssh` vea las variables del servicio.

## Cómo se protege solo
- Sin cuentas ni código, **no parte**. Tampoco sin volumen, sin nombre público o con variables de prueba.
- Atiende solo a `OFICINA_PUBLICO` y por HTTPS. Nadie cuenta como «este computador».
- `/salud` responde `bien` o `mal`, nada más.
- Si se pierden las cuentas con la oficina andando, se cierra (503).
- Sin oído configurado, el botón de llamar no aparece. Un audio mandado al chat, con `CON_AUDIO`, le llega al agente sin transcribir.

## Poner al día las imágenes
Las dos imágenes base van fijas por su huella (`@sha256`). No se actualizan solas: revísalas una vez al mes y cuando salga un parche de seguridad de Node o Python. Las librerías de faster-whisper (opción B) van con su versión, pero las que ellas traen no están fijas.

## Los 12 puntos
«Cumple aquí»: probado en un Mac con datos de ejemplo. Nada de esto se probó todavía en Railway.

| # | Punto | Hoy | Falta |
|---|---|---|---|
| 1 | Una clave por persona, chats privados | **Cumple aquí.** Claves de 12 o más, sin las comunes; segundo paso, obligatorio para un cliente | |
| 2 | Sin clave no se ve nada | **Cumple aquí:** todas las rutas del código, por 5 métodos | `comprueba.mjs` en Railway |
| 3 | Quitar a alguien lo corta al tiro | **Cumple aquí** | |
| 4 | Tope de intentos | **Cumple aquí**, con `X-Real-IP`; avisa a la persona a los 5 intentos ajenos. 10 códigos malos con la clave buena cierran la cuenta a los aparatos desconocidos | Ver que Railway pise esa cabecera: `--freno` y dos redes |
| 5 | Cada piso encerrado | Por diseño: un proyecto por piso | Probarlo entre dos pisos |
| 6 | Claves selladas y repo limpio | **A medias:** sin secretos en el código ni en los registros | Sellarlas; un revisor automático del repo |
| 7 | El modelo no ve la clave del correo | No aplica: el piso no toca correos | Antes de conectar un correo |
| 8 | Solo borradores | No aplica | Antes de conectar un correo |
| 9 | Registro de lo que hizo | **A medias:** entradas, claves malas, segundo paso, agentes conectados y permisos. Guarda los últimos 5 a 10 MB, y los intentos fallidos aparte | Lo que hace el agente en su tarea |
| 10 | Un respaldo que sirve | **Cumple aquí**, de ida y vuelta | Restaurar en Railway; que salga solo cada noche |
| 11 | Doble verificación en las cuentas | No | La prendes tú, en Railway, GitHub, DNS y el proveedor de voz |
| 12 | Topes y botón de apagado | **A medias:** `OFICINA_MANTENCION` cierra con cualquier valor; topes de voz por día y de espacio; quien lidera apaga a los agentes y les pone tope de mensajes desde Equipo | Tope de gasto en Railway y en el proveedor; tope de la API del agente |

**La regla:** sin los 12 en verde y una revisión independiente, no entra un cliente.

## Para quien revise la seguridad
- **Variable del código.** Si el volumen se pierde y `OFICINA_CODIGO_LIDER` sigue puesta, ese código vuelve a servir en una oficina vacía. Por eso se borra.
- **Vecinos.** Otro servicio del mismo proyecto podría llegar por la red privada e inventar `X-Real-IP`. Quedan los frenos por cuenta. El oído es ese vecino: por eso no tiene dominio, corre sin root y no conoce ninguna clave de la oficina salvo la suya.
- **El oído** no escribe audio ni texto en disco ni en sus registros. Con `VOZ_MOTOR=api`, el audio sale hacia el proveedor.
- **Quien administra Railway lee todo.** Los chats se guardan como texto, y quien tenga la clave SSH entra al contenedor.
- **El segundo paso** (`claves.mjs`) guarda su secreto en `equipo/segundo.json`, sin cifrar: quien lea el volumen o abra un respaldo lo tiene. La oficina de una persona (`candado.mjs`) no lo tiene.
- **Perder el teléfono:** se entra con un enlace nuevo y el código de recuperación. Si quien lo pierde es la única persona que lidera: `railway ssh -- node equipo.mjs sin-segundo <usuario>`.
- Dónde mirar: `nube.mjs`, `privilegios.mjs`, `respaldo.mjs`, el principio del servidor en `servidor.mjs`, `ipDe` en `candado.mjs`, `claves.mjs`, `espacio.mjs`, `gasto-voz.mjs`, `llamada-equipo.mjs`, `voz-remota.mjs` y `voz-servicio/servicio.py`.
