FROM node:22-alpine
ENV NODE_ENV=production TZ=America/Lima
RUN apk add --no-cache tzdata
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY src ./src
USER node
CMD ["node", "src/servidor.js"]
