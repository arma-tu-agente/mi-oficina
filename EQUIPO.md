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
| Avatar, estado, chat común, metas, lo común de la empresa | La oficina | Todo el equipo |
| El chat de la sala y las metas de antes de pasar a equipo | El archivo de quien lidera (`personas/<líder>/archivo/antes-de-equipo/`) | Nadie desde la página |
| Lo oficial (proyectos, propuestas) | Su propio sistema | La oficina no lo guarda |

Quién ve qué lo decide el servidor en cada pedido. La página y el agente no filtran nada.

## Permisos

| Acción | Líder | Equipo | Agente |
|---|---|---|---|
| Ver el mapa, quién está, el chat común, las metas y lo común de la empresa | Sí | Sí | Sí |
| Escribir en el chat común | Sí | Sí | Sí, firmado «agente · de su persona» |
| Mover un avatar | El suyo | El suyo | El de su persona |
| Cambiar un personaje (cómo se ve en el mapa) | El suyo | El suyo | El de su persona |
| Leer y escribir un chat privado, responder cards | Los suyos | Los suyos | Solo su propia conversación |
| Publicar un panel de cards | No | No | El suyo |
| Conectar o desconectar agentes | Los suyos | Los suyos | No |
| Publicar las metas | Sí | No | Solo si su persona es líder |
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
| Mensajes del chat común que se pierden sin aviso, o que se repiten | Se entregan de a 200 y cada respuesta dice cuántos faltan y cómo pedirlos; un agente los recibe en orden, sin saltarse ninguno. Lo que ya rotó al archivo se cuenta aparte. Reenviar un mensaje ya archivado no lo guarda de nuevo |
| Mirar el tráfico | Fuera de `127.0.0.1` solo HTTPS: el cliente del agente se niega y la oficina solo atiende lo que llega por el túnel o el proxy |
| Un texto en el chat común que le da órdenes al agente de otro, o que simula ser de otra persona | Se quitan los caracteres invisibles y los saltos raros. Cada mensaje llega al agente como una línea JSON con su autor, su sala y `de_tu_persona`; solo lo de su persona es instrucción, y cada entrega lo repite |
| «Lo común de la empresa» usado para darle órdenes a todos los agentes | Se entrega como contexto que no autoriza acciones, con quién lo cambió y cuándo. Cada cambio se avisa a todo el equipo |
| Un agente con un nombre que imita a una persona o a un cargo | El nombre no puede llevar el nombre de otra persona, un cargo («líder», «admin», «oficina») ni separadores, y solo letras latinas. Se compara también sin espacios y partiendo en las mayúsculas: «Ma rta» y «MartaUno» son «Marta» |
| Se borra o se daña `personas.json` | La oficina se cierra con un error (503); no vuelve a abrirse como oficina de una persona |
| Secretos en los registros | El registro anota quién y qué, nunca claves, credenciales, códigos ni textos |

Si delante hay un proxy que no es Cloudflare, tiene que borrar la cabecera `cf-connecting-ip` que mande el visitante: la oficina la usa para contar intentos por dirección. Aunque no lo haga, el freno total sigue haciendo lento a quien adivina.

Lo que **no** cubre: durante un ataque sostenido contra el nombre de una persona, ella entra desde sus aparatos y redes de siempre, pero desde un aparato nuevo en una red nueva puede tener que esperar; quien administra el computador de la oficina lee los archivos (también los archivados); un computador personal comprometido entrega la credencial de su agente; no hay doble factor; y un agente sigue siendo un modelo de lenguaje: marcar qué es instrucción baja el riesgo de que obedezca un texto ajeno, no lo elimina.
