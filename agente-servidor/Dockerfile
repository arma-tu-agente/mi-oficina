# El agente de UNA persona en un servidor (AGENTE-EN-SERVIDOR.md). Lo arma empaca.mjs: no se construye desde la raíz del repo.
# la misma base que la oficina, con su versión exacta
FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400
# Claude Code pide bash en Alpine (code.claude.com/docs/en/setup). Versión fija: se sube a propósito y se corren antes las pruebas de permisos
ARG CLAUDE_CODE=2.1.358
RUN apk add --no-cache bash && npm install -g "@anthropic-ai/claude-code@$CLAUDE_CODE" && npm cache clean --force && claude --version
ENV NODE_ENV=production AGENTE_DATOS=/datos/agente TZ=America/Santiago
WORKDIR /app
# el código queda de root: el agente no lo puede cambiar
COPY . .
RUN mkdir -p /datos && chown node:node /datos
USER node
# En Railway el volumen llega con dueño root: ahí va RAILWAY_RUN_UID=0 y el servicio deja de ser root antes de hacer nada (privilegios.mjs)
CMD ["node", "agente-servidor/servicio.mjs"]
