// El segundero de avisos.js. Va en un proceso aparte porque el navegador frena los relojes de una pestaña en segundo plano a uno por minuto.
setInterval(() => postMessage(0), 1000);
