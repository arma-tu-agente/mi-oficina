# La oficina para Railway (RAILWAY.md). Node puro, sin librerías ni voz: no trae whisper, Kokoro ni Claude Code.
# la versión exacta de node:22-alpine al 29-dic-2026. Se actualiza a propósito, cada mes y cuando salga un parche de seguridad (RAILWAY.md)
FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400
# CON_AUDIO=1 agrega ffmpeg (audios y videos en el chat). Sin él entran imágenes y PDF.
ARG CON_AUDIO=0
RUN if [ "$CON_AUDIO" = "1" ]; then apk add --no-cache ffmpeg; fi
ENV NODE_ENV=production OFICINA_NUBE=railway OFICINA_DATOS=/datos/oficina TZ=America/Santiago
WORKDIR /app
# el código queda de root: la oficina lo lee y no lo puede cambiar
COPY . .
RUN mkdir -p /datos && chown node:node /datos
USER node
# En Railway el volumen llega con dueño root: ahí va RAILWAY_RUN_UID=0 y la oficina deja de ser root antes de escuchar (privilegios.mjs).
CMD ["node", "servidor.mjs"]
