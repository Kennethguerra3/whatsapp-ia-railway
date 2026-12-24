FROM node:22-bookworm-slim
ENV NODE_ENV=production TZ=America/Lima
RUN apt-get update \
  && apt-get install -y --no-install-recommends tzdata ca-certificates curl \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src

# Antigravity CLI (agy), el programa oficial de Google, para responder con la
# suscripción de Gemini del dueño sin clave de API. Si la instalación falla, la
# imagen se construye igual y el panel avisa que agy no está instalado.
RUN su node -s /bin/sh -c 'export HOME=/home/node; curl -fsSL https://antigravity.google/cli/install.sh | bash && /home/node/.local/bin/agy --version' \
  || echo "Aviso: no se pudo instalar Antigravity CLI"
ENV AGY_BIN=/home/node/.local/bin/agy AGY_HOME=/datos/agy

# Arranca como root solo para preparar /datos (puede ser un volumen de Railway,
# que llega con dueño root) y sigue como el usuario node.
CMD ["sh", "-c", "mkdir -p /datos/agy && chown -R node:node /datos && exec setpriv --reuid=node --regid=node --init-groups node src/servidor.js"]
