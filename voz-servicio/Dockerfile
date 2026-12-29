# El oído de la oficina, en su propio servicio (RAILWAY.md, «La llamada»). Sin dominio público: solo lo alcanza la oficina, por la red interna.
#   CON_MODELO=0   (por defecto) solo el intermediario hacia un servicio por minuto: unos MB de memoria
#   CON_MODELO=1   además trae faster-whisper con el modelo de VOZ_MODELO («small» o «base») adentro (VOZ_MOTOR=whisper). Lo baja al construir la imagen, no al partir
# la versión exacta de python:3.12-slim al 29-dic-2026. Se actualiza a propósito, cada mes y cuando salga un parche de seguridad (RAILWAY.md)
FROM python:3.12-slim@sha256:df5f432ededef71dda688441d1e57f631b2427541ac6cce5cf65da41745d3f76
ARG CON_MODELO=0
ARG VOZ_MODELO=small
ENV VOZ_MODELO=$VOZ_MODELO HF_HOME=/modelos PYTHONDONTWRITEBYTECODE=1 VOZ_ESCUCHA=::
RUN if [ "$CON_MODELO" = "1" ]; then pip install --no-cache-dir faster-whisper==1.2.1 && python -c "from faster_whisper import download_model; download_model('$VOZ_MODELO')"; fi
WORKDIR /app
COPY servicio.py .
RUN useradd --system --uid 1000 oido
USER oido
CMD ["python", "servicio.py"]
