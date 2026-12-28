// Lo que cambia de una instalación a otra. Todo sale de variables de entorno, con valores por defecto dentro del repo,
// así la oficina arranca recién clonada y muestra los datos de ejemplo de ./datos-ejemplo.
//   OFICINA_DUENO      tu nombre, como lo saluda la oficina («Tu nombre» si no lo pones)
//   OFICINA_DATOS      la carpeta donde la oficina guarda lo suyo: chat, decisiones, metas, paneles, llamadas (por defecto ./datos-ejemplo/oficina)
//   OFICINA_FUENTES    la carpeta que leen las pantallas: calendario, registro del día, tablero de reels, ideas… (por defecto ./datos-ejemplo/fuentes)
//   OFICINA_PUERTO     el puerto local (3064)
//   OFICINA_PUBLICO    el nombre por el que llega desde internet, si la expones con un túnel: oficina.tuempresa.cl, sin https:// (vacío: solo este computador). Paso a paso en TUNEL.md
//   OFICINA_TUNEL      qué hay delante cuando sale a internet: «cloudflare» (por defecto) u «otro» (Tailscale, Caddy, nginx…). Un nombre .ts.net ya cuenta como «otro». De eso depende qué cabecera dice de dónde viene cada pedido, para el tope de intentos
//   OFICINA_DOMINIO_UI el dominio donde viven las pantallas propias de tus agentes (vacío: no se aceptan)
//   OFICINA_CANDADO    dónde se guarda la huella de la clave y las sesiones (por defecto <OFICINA_DATOS>/candado)
//   OFICINA_SUBIDAS    dónde quedan los archivos que subes (por defecto <OFICINA_DATOS>/subidas)
//   OFICINA_TRABAJOS   la carpeta de las piezas en producción, una subcarpeta con ficha.json por pieza (por defecto <OFICINA_FUENTES>/trabajos)
//   OFICINA_CANAL_YT   la dirección de tu canal de YouTube, para «node chat.mjs meta --actualizar-youtube» (opcional)
//   OFICINA_ZONA       la zona horaria (por defecto la de config/bloques.json, o America/Santiago)
import path from 'node:path'; import { fileURLToPath } from 'node:url'; import { preparaEjemplo } from './datos-ejemplo/ejemplo.mjs';
export const AQUI = path.dirname(fileURLToPath(import.meta.url));
const ruta = (v, defecto) => path.resolve(AQUI, v || defecto);
export const DUENO = (process.env.OFICINA_DUENO || 'Tu nombre').trim().slice(0, 40);
export const EJEMPLO = path.join(AQUI, 'datos-ejemplo');
export const DATOS = ruta(process.env.OFICINA_DATOS, path.join(EJEMPLO, 'oficina'));
export const FUENTES = ruta(process.env.OFICINA_FUENTES, path.join(EJEMPLO, 'fuentes'));
export const PUERTO = Number(process.env.OFICINA_PUERTO ?? process.env.PORT ?? 3064);
export const PUBLICO = (process.env.OFICINA_PUBLICO || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');   // va solo el nombre; si alguien pega la dirección entera, se le saca el https:// y lo que siga
export const TUNEL = (process.env.OFICINA_TUNEL || '').trim().toLowerCase() === 'otro' || PUBLICO.endsWith('.ts.net') ? 'otro' : 'cloudflare';
export const DOMINIO_UI = (process.env.OFICINA_DOMINIO_UI || '').trim().toLowerCase();
export const CANDADO = ruta(process.env.OFICINA_CANDADO, path.join(DATOS, 'candado'));
export const SUBIDAS = ruta(process.env.OFICINA_SUBIDAS, path.join(DATOS, 'subidas'));
export const TRABAJOS = ruta(process.env.OFICINA_TRABAJOS, path.join(FUENTES, 'trabajos'));
export const CANAL_YT = (process.env.OFICINA_CANAL_YT || '').trim();
// sin carpetas propias, la oficina arma (y cada día corre a hoy) los datos de ejemplo
if (!process.env.OFICINA_FUENTES || !process.env.OFICINA_DATOS) preparaEjemplo({ fuentes: process.env.OFICINA_FUENTES ? null : FUENTES, oficina: process.env.OFICINA_DATOS ? null : DATOS, zona: process.env.OFICINA_ZONA || 'America/Santiago' });
