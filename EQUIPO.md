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
3. Cada persona crea su clave y entra.
4. Cada persona conecta su agente desde `mi-agente`, con un código que le da la oficina. El agente guarda una credencial propia en su computador.

Mientras no exista `<OFICINA_DATOS>/equipo/personas.json`, la oficina es de una sola persona y funciona igual que siempre.

## De quién es cada dato

| Dato | Dónde vive | Quién lo ve |
|---|---|---|
| Notas, borradores, correos de cada persona | Su computador (su `mi-agente`) | Solo ella |
| Su chat con sus agentes, sus cards y sus respuestas | La oficina, en `personas/<ella>/` | Solo ella y sus agentes |
| Avatar, estado, chat común, metas, lo común de la empresa | La oficina | Todo el equipo |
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
| Cambiar el nombre de la oficina, las salas y lo común de la empresa | Sí | No | No |
| Invitar, quitar personas y cambiar roles | Sí | No | No |
| Leer el chat privado de otra persona | No | No | No |

**El líder tampoco lee los chats privados** desde la oficina. Pero quien administra el computador donde corre la oficina puede abrir los archivos: los chats se guardan como texto, sin cifrar. Si eso no sirve, la oficina va en un servidor que administre alguien de confianza para todos.

## Modelo de amenazas

Lo que se protege: los chats privados, las claves, las credenciales de los agentes y la identidad (que nadie hable o se mueva por otro).

| Amenaza | Qué la frena |
|---|---|
| Una persona del equipo lee el chat o las cards de otra | Cada ruta saca a la persona de la sesión, nunca de un parámetro. Los datos de cada una van en su propia carpeta. El aviso en vivo (SSE) manda lo privado solo a las conexiones de su dueña |
| Un agente habla por otra persona o por otro agente | La credencial queda ligada a una persona y a un agente. El servidor ignora cualquier «soy tal» que venga en el pedido |
| Alguien de equipo se hace líder | Los roles solo cambian con una sesión de líder. Los agentes no administran, ni siquiera los del líder |
| Una invitación robada o reusada | Un solo uso, vence (72 horas), solo se guarda su huella y viaja después de `#` |
| Una persona que ya no trabaja acá | Quitarla borra sus sesiones y anula a sus agentes; cada pedido se revisa de nuevo y sus conexiones abiertas se cortan |
| Adivinar claves, códigos o credenciales | Tope de intentos por persona, por dirección y en total. Claves con scrypt. Credenciales de 256 bits |
| Robo de la credencial del agente | Se guarda fuera de git, modo 600; en la oficina solo su huella. Se anula desde la página y se crea otra |
| Otra página web manda pedidos con tu sesión | Cookie `HttpOnly` y `SameSite`; todo lo que escribe exige el origen de la oficina y JSON |
| Rutas tramposas (`../`) | Los nombres pasan por una lista cerrada de caracteres; los archivos públicos, solo dentro de `public/` |
| Pedidos enormes o en ráfaga | Tope de tamaño por ruta y de frecuencia por persona y por agente |
| Mirar el tráfico | Fuera de `127.0.0.1` solo HTTPS: el cliente del agente se niega y la oficina solo atiende lo que llega por el túnel o el proxy |
| Un texto en el chat común que le da órdenes al agente de otro | Un agente solo recibe órdenes de su persona, en su chat privado. El chat común es conversación (lo dice su guía y cada lectura de la sala) |
| Secretos en los registros | El registro anota quién y qué, nunca claves, credenciales, códigos ni textos |

Si delante hay un proxy que no es Cloudflare, tiene que borrar la cabecera `cf-connecting-ip` que mande el visitante: la oficina la usa para contar intentos por dirección. Aunque no lo haga, el tope total de intentos sigue frenando a quien adivina.

Lo que **no** cubre: quien administra el computador de la oficina lee los archivos; un computador personal comprometido entrega la credencial de su agente; no hay doble factor.
