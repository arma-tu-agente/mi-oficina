# Mi oficina para equipos · diseño (v0.2)

Una oficina, varias personas. Cada una entra con su clave, mueve su avatar, habla en el chat común y conversa en privado con sus propios agentes, que se conectan desde su computador.

Guías para usarla: [GUIA-LIDER.md](GUIA-LIDER.md) (montarla) y [GUIA-PERSONA.md](GUIA-PERSONA.md) (unirse y conectar tu agente).

## Cómo se arma

```mermaid
flowchart LR
    L["Líder<br/>navegador"] -->|clave| O
    P["Persona del equipo<br/>navegador"] -->|clave| O
    A["Su agente (mi-agente)<br/>en su computador"] -->|"credencial · HTTPS"| O
    O["La oficina<br/>servidor.mjs"] --> D[("Carpeta de datos<br/>del computador de la oficina")]
```

1. El líder monta la oficina y la deja prendida: `node equipo.mjs iniciar`.
2. El líder invita a cada persona. La invitación es un enlace de un solo uso que vence.
3. Cada persona crea su clave y entra. Ahí recibe su **código de recuperación**, que se muestra una sola vez.
4. Cada persona conecta su agente desde `mi-agente`, con un código que le da la oficina. El agente guarda una credencial propia en su computador.

Mientras no exista `<OFICINA_DATOS>/equipo/personas.json`, la oficina es de una sola persona y funciona igual que siempre. Si ese archivo falta o está dañado pero quedan las carpetas `equipo/` o `personas/`, la oficina **no** vuelve a ser de una persona: se cierra con un error hasta que se restaure el respaldo.

## De quién es cada dato

| Dato | Dónde vive | Quién lo ve |
|---|---|---|
| Notas, borradores, correos de cada persona | Su computador (su `mi-agente`) | Solo ella |
| Su chat con sus agentes, sus cards y sus respuestas | La oficina, en `personas/<ella>/` | Solo ella y sus agentes |
| Los archivos de su chat (fotos, audios, PDF, y la transcripción de sus audios) | La oficina, en `personas/<ella>/adjuntos/` | Solo ella y, de cada conversación, el agente con quien habla |
| Avatar, estado (la sala, el cartel de 40 caracteres, desde y hasta cuándo, de cada persona y de cada agente), chat común, metas, lo común de la empresa | La oficina | Todo el equipo |
| Si su agente la puede mover («Mi agente puede moverme»), quién la dejó donde está y hasta cuándo manda lo que eligió a mano | La oficina, en `personas/<ella>/estados.json` | Solo ella y sus agentes |
| El chat de la sala y las metas de antes de pasar a equipo | El archivo de quien lidera (`personas/<líder>/archivo/antes-de-equipo/`) | Nadie desde la página |
| Lo oficial (proyectos, propuestas) | Su propio sistema | La oficina no lo guarda |

Quién ve qué lo decide el servidor en cada pedido. La página y el agente no filtran nada.

## Permisos

| Acción | Líder | Equipo | Agente |
|---|---|---|---|
| Ver el mapa, quién está, el chat común, las metas y lo común de la empresa | Sí | Sí | Sí |
| Escribir en el chat común | Sí | Sí | Sí, firmado «agente · de su persona» |
| Mover un avatar | El suyo (manda por 60 minutos) | El suyo | El de su persona, si ella no eligió a mano y no lo apagó. Dice la sala; el asiento lo elige la oficina |
| Decir su estado (sala y qué hace) | El suyo, moviéndose | El suyo, moviéndose | El suyo y el de su persona; el de nadie más |
| Apagar o prender «Mi agente puede moverme», y soltar lo elegido a mano | Lo suyo | Lo suyo | No |
| Cambiar un personaje (cómo se ve en el mapa) | El suyo | El suyo | El de su persona |
| Leer y escribir un chat privado, responder cards | Los suyos | Los suyos | Solo su propia conversación |
| Llamar por voz a un agente (si la oficina tiene oído) | A los suyos | A los suyos | No |
| Mandar archivos en un chat privado (imagen, audio, video, PDF; hasta 5 de 25 MB) | En los suyos | En los suyos | En su conversación; además un HTML chico, que se muestra aislado |
| Ver o bajar un archivo de un chat | Los suyos | Los suyos | Los de su conversación y los que él subió |
| Borrar archivos de un chat para liberar espacio (1 GB por persona) | Los suyos | Los suyos | No |
| Publicar un panel de cards | No | No | El suyo |
| Conectar o desconectar agentes | Los suyos | Los suyos | No |
| Publicar las metas | Sí | No | Solo si su persona es líder |
| Ver Studio y sus carruseles (también la ruta de las láminas) | No: es de la oficina de una persona | No | No |
| Apagar a todos los agentes y ponerles un tope de mensajes al día | Sí | No | No |
| Cambiar el nombre de la oficina, las salas y lo común de la empresa | Sí (queda a la vista quién y cuándo) | No | No |
| Invitar, quitar personas y cambiar roles | Sí | No | No |
| Mandar un enlace nuevo a quien olvidó su clave | Sí | No | No |
| Seguir con el chat y las cards de una cuenta al usar ese enlace | Solo con la clave anterior o el código de esa persona | Igual | No |
| Leer el chat privado de otra persona | No | No | No |

**El líder tampoco lee los chats privados** desde la oficina, ni siquiera con un enlace nuevo (ver «Clave olvidada»). Pero quien administra el computador donde corre la oficina puede abrir los archivos: los chats se guardan como texto, sin cifrar. Si eso no sirve, la oficina va en un servidor que administre alguien de confianza para todos.

## Clave olvidada

```mermaid
flowchart LR
    E["Enlace nuevo<br/>lo manda quien lidera"] --> P{"¿Clave anterior<br/>o código?"}
    P -->|Sí| S["Sigue con su chat<br/>y sus cards"]
    P -->|No| C["Parte de cero<br/>lo anterior se archiva"]
    C --> A["Aviso con fecha<br/>a ella y al equipo"]
```

- Al crear su clave, cada persona recibe un código de recuperación de 20 letras. Se muestra una vez; en la oficina queda solo su huella.
- El enlace nuevo de quien lidera sirve para crear otra clave. Para **conservar** el chat y las cards hay que escribir además la clave anterior o ese código.
- Sin ninguno de los dos, la cuenta parte de cero: el chat, las cards y los colores pasan a `personas/<ella>/archivo/<fecha>/`, que ninguna ruta de la página sirve. Se cierran sus sesiones y se anulan las credenciales y los códigos de sus agentes.
- Queda a la vista: la persona ve un aviso con la fecha al entrar, y en la pestaña Equipo su cuenta dice «restablecida» con esa fecha. Así, si quien lidera abre el enlace en vez de ella, no lee nada y se nota.
- **Todo** cambio de clave hecho con un enlace se avisa igual, también el que conserva el historial: la persona ve el aviso al entrar y el equipo ve «clave cambiada con un enlace» con su fecha.
- Cada enlace aguanta 5 intentos con una clave anterior o un código que no calzan. Al quinto se anula, y la persona se entera al entrar.
- Cada vez que se crea una clave se entrega un código nuevo y el anterior deja de servir.

## Modelo de amenazas

Lo que se protege: los chats privados, las claves, las credenciales de los agentes y la identidad (que nadie hable o se mueva por otro).

| Amenaza | Qué la frena |
|---|---|
| Una persona del equipo lee el chat o las cards de otra | Cada ruta saca a la persona de la sesión, nunca de un parámetro. Los datos de cada una van en su propia carpeta. El aviso en vivo (SSE) manda lo privado solo a las conexiones de su dueña |
| Un agente habla por otra persona o por otro agente | La credencial queda ligada a una persona y a un agente. El servidor ignora cualquier «soy tal» que venga en el pedido |
| Un agente mueve a otra persona, o le cambia el estado a otro agente | `/api/agente/estado` no tiene campo para decir a quién: el agente es el de la credencial y la persona, la suya. Cualquier otro campo se rechaza (400). La llave «Mi agente puede moverme» y lo que la persona eligió a mano los revisa el servidor en cada pedido |
| El estado deja ver de más (con quién está alguien, quién lo movió) | El cartel es de 40 caracteres, sin correos, teléfonos ni RUT, y vence solo. Por el flujo en vivo va la ficha pública; la llave y quién la movió se piden aparte y son solo de esa persona |
| Alguien de equipo se hace líder | Los roles solo cambian con una sesión de líder. Los agentes no administran, ni siquiera los del líder |
| Una invitación robada o reusada | Un solo uso, vence (72 horas), solo se guarda su huella y viaja después de `#` |
| Quien lidera usa un enlace nuevo para adivinar la clave anterior de alguien | Cada enlace aguanta 5 pruebas malas y se anula. La persona ve al entrar cuántas veces se intentó y cuándo |
| Quien lidera pide un enlace nuevo para otra persona y lo abre él | Sin la clave anterior o el código de esa persona, la cuenta parte de cero y lo anterior queda archivado, fuera de la página. Ella y el equipo ven el aviso con la fecha |
| Una persona que ya no trabaja acá | Quitarla borra sus sesiones y anula a sus agentes; cada pedido se revisa de nuevo y sus conexiones abiertas se cortan |
| Un pedido enviado a medias, que se completa después de quitar el acceso o bajar el rol | La sesión o la credencial, y el rol, se revisan otra vez **después** de leer el cuerpo, justo antes de actuar, en todas las rutas que escriben. Un cuerpo que tarda más de 15 segundos se corta |
| Al pasar de una persona a equipo, lo que era solo tuyo queda a la vista | `iniciar` mueve el chat de la sala y las metas al archivo de quien lidera: el chat común y las metas parten de cero, y lo dice en pantalla |
| Adivinar claves, códigos o credenciales | Topes separados para entrar, invitaciones, códigos y credenciales: 5 fallos por dirección y cuenta, 20 por dirección, cada 15 minutos. El intento se cuenta antes de calcular la clave (scrypt) y se descuenta si acierta, así muchos a la vez no se saltan el tope. Credenciales de 256 bits |
| Dejar a todos afuera a punta de intentos malos | El tope total no bloquea: pasado cierto número, cada intento espera un segundo y los de una misma cuenta hacen fila. A lo más 2 cálculos de clave a la vez |
| Dejar afuera a **una** persona: muchos pedidos a la vez contra su nombre, rotando direcciones | Una red IPv6 cuenta por su /64. Y la fila es de los desconocidos: el aparato o la red desde donde esa persona ya entró bien pasa adelante, con su propio tope de 5. El aparato se reconoce por una galleta aparte, que no abre nada, de la que la oficina guarda solo la huella |
| Robo de la credencial del agente | Se guarda fuera de git, modo 600; en la oficina solo su huella. Se anula desde la página y se crea otra |
| Otra página web manda pedidos con tu sesión | Cookie `HttpOnly` y `SameSite`; todo lo que escribe exige el origen de la oficina y JSON |
| Rutas tramposas (`../`) | Los nombres pasan por una lista cerrada de caracteres; los archivos públicos, solo dentro de `public/` |
| Pedidos enormes o en ráfaga | Tope de tamaño por ruta y de frecuencia por persona y por agente. El chat común rota al pasar 1 MB (quedan los últimos 200 mensajes; lo anterior va a `sala-archivo/`). Una conexión en vivo que no lee se corta |
| Llegar al archivo de otra persona con su id, o adjuntarlo en un mensaje propio | Cada persona tiene su carpeta y un id se busca solo en la de quien pide: el de otra persona no existe (404, igual que uno inventado). Un agente baja solo los de su conversación. Nadie adjunta lo que no subió él mismo. Al restablecer una cuenta, sus archivos se archivan con el chat |
| Un archivo que no es lo que dice ser, o que trae datos escondidos | Qué es se decide por su contenido, de una lista cerrada (sin SVG ni HTML de personas). Las fotos, audios y videos se guardan sin metadatos (ubicación, aparato). Se entregan con `nosniff` y en una jaula sin permisos |
| Un HTML de un agente que quiera leer la página o salir a internet | Va en un marco aislado, de origen propio, sin cookies, sin red y sin formularios. Solo puede avisar su alto y proponer un texto, que la persona decide si manda. No acepta correos, teléfonos ni RUT a la vista |
| Un HTML de un agente abierto como si fuera una página de la oficina (una pantalla falsa de «escribe tu clave» con la dirección verdadera) | La oficina lo entrega solo al marco aislado del chat: el navegador dice para qué pide cada cosa (`Sec-Fetch-Dest: iframe`, desde la misma oficina) y una página no puede falsearlo. En una pestaña, con un enlace o con `fetch` responde 403. Desde el marco no se puede navegar la pestaña ni abrir ventanas, y la oficina no deja que un marco suyo se vaya a otro sitio (`frame-src 'self'`). El chat no vuelve enlace una dirección de la misma oficina que apunte a `/api/` |
| Un audio chico que al prepararlo pesa gigas (horas de silencio comprimido), o muchos a la vez | Audio y video se preparan de a uno, con tope de 2 horas, de 50 MB y de 30 segundos por conversión (pasado el plazo el programa se mata); lo que pasa se borra y se rechaza. Un WAV que no trae PCM se guarda como M4A, no se infla. El piso del disco se mira contra lo que puede pesar la salida. Una imagen con más de 4.096 trozos (JPG, PNG o WebP) no se recibe |
| Una persona que manda muchos audios para dejar esperando al resto | La fila va por turnos: una conversión de cada persona, en ronda. Esperan hasta 6 por persona y 12 en total; después se rechazan |
| Llenar el disco de la oficina con archivos | Cada persona tiene 1 GB para los archivos de su chat (`OFICINA_CUOTA_MB`), contando lo que está a medias y lo de sus agentes, y a lo más 20.000 archivos. Al llenarse, el mensaje dice cómo liberar: en «Tu cuenta», la persona borra los de más de 30 días o todos; sus mensajes quedan |
| Seguir bajando un archivo después de perder el acceso | Mientras baja, la oficina vuelve a mirar la sesión o la credencial: si se quitó a la persona o se anuló al agente, la descarga se corta ahí |
| Una oficina falsa (o intervenida) que le responde al agente con rutas en vez de ids | El cliente (`conexion.mjs`) exige que el agente que vuelve sea el que pidió, revisa la credencial guardada antes de usarla y solo baja archivos de tipos conocidos, con nombres que pone él. Nada de lo que responde la oficina decide dónde se escribe o se borra en el computador del agente |
| Mensajes del chat común que se pierden sin aviso, o que se repiten | Se entregan de a 200 y cada respuesta dice cuántos faltan y cómo pedirlos; un agente los recibe en orden, sin saltarse ninguno. Lo que ya rotó al archivo se cuenta aparte. Reenviar un mensaje ya archivado no lo guarda de nuevo |
| Mirar el tráfico | Fuera de `127.0.0.1` solo HTTPS: el cliente del agente se niega y la oficina solo atiende lo que llega por el túnel o el proxy |
| Un texto en el chat común que le da órdenes al agente de otro, o que simula ser de otra persona | Se quitan los caracteres invisibles y los saltos raros. Cada mensaje llega al agente como una línea JSON con su autor, su sala y `de_tu_persona`; solo lo de su persona es instrucción, y cada entrega lo repite |
| «Lo común de la empresa» usado para darle órdenes a todos los agentes | Se entrega como contexto que no autoriza acciones, con quién lo cambió y cuándo. Cada cambio se avisa a todo el equipo |
| Un agente con un nombre que imita a una persona o a un cargo | El nombre no puede llevar el nombre de otra persona, un cargo («líder», «admin», «oficina») ni separadores, y solo letras latinas. Se compara también sin espacios y partiendo en las mayúsculas: «Ma rta» y «MartaUno» son «Marta» |
| Se borra o se daña `personas.json` | La oficina se cierra con un error (503); no vuelve a abrirse como oficina de una persona |
| Adivinar o robar una clave | Mínimo 12 letras; no entran las comunes ni las que llevan el nombre. Aviso a su dueña a los 5 intentos desde aparatos ajenos. **Segundo paso** con un código del teléfono: opcional, obligatorio con `OFICINA_CLIENTE`. Si alguien acierta la clave y no el código, ella se entera. A los 10 códigos malos en una hora, su cuenta se cierra 24 horas a los aparatos desconocidos: en los suyos entra igual, y desde uno nuevo, con un enlace y su código de recuperación |
| Quien robó una sesión conecta un agente | La persona lo ve en sus otras sesiones, y quien lo conectó no puede borrar ese aviso. Hay «Cerrar mis otras sesiones» y, al cambiar la clave, «Desconectar también a mis agentes» |
| Un agente que llena el disco | El chat, lo archivado y los paneles cuentan en el espacio de cada persona. Pasados 4 MB, lo viejo se guarda aparte, por conversación: un agente ruidoso no saca de la vista lo de otro, y lo que su agente no ha leído no se archiva. Lo guardado del chat común llega a 20 MB; después se borra lo más viejo. Con el disco casi lleno los agentes se frenan primero y las personas siguen escribiendo; quien lidera recibe un aviso |
| Secretos en los registros | El registro anota quién y qué, nunca claves, credenciales, códigos ni textos |

La oficina cuenta los intentos por dirección, y la dirección se la dice el túnel. Con Cloudflare la lee de `cf-connecting-ip`, que Cloudflare pisa. Con cualquier otro túnel o proxy esa cabecera la puede inventar quien llama: por eso con `OFICINA_TUNEL=otro` (o con un nombre `.ts.net`, que se reconoce solo) vale únicamente la última dirección de `x-forwarded-for`, la que anota el túnel. Si se te olvida ponerlo, el freno total sigue haciendo lento a quien adivina. Cómo publicar la oficina, qué queda expuesto y cómo comprobarlo: [TUNEL.md](TUNEL.md).

Los audios se transcriben en el computador de la oficina, con el mismo oído de la llamada; si no está instalado, el agente recibe el audio y un aviso de que no hay transcripción. El aviso de reuniones es de la oficina de una persona: en la de equipo está apagado, porque la agenda es de una sola persona.

Lo que **no** cubre: durante un ataque sostenido contra el nombre de una persona, ella entra desde sus aparatos y redes de siempre, pero desde un aparato nuevo en una red nueva puede tener que esperar; quien administra el computador de la oficina lee los archivos (también los archivados); un computador personal comprometido entrega la credencial de su agente; el segundo paso es opcional, salvo en la oficina de un cliente, y su secreto está en la carpeta de datos; y un agente sigue siendo un modelo de lenguaje: marcar qué es instrucción baja el riesgo de que obedezca un texto ajeno, no lo elimina.
