# Image de production de Clash Progress (Railway, Fly.io, Render, VPS…).
# La base SQLite (comptes et statistiques) vit dans /data : monter un VOLUME PERSISTANT sur /data,
# sinon tout est perdu à chaque redéploiement.
FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_OUTPUT=standalone
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 HOSTNAME=0.0.0.0 PORT=3000 \
    DATABASE_PATH=/data/clash-progress.db
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 3000
# Pas d'instruction VOLUME : Railway la refuse ; le volume se déclare chez l'hébergeur
# (ou avec « docker run -v clash-data:/data »).
CMD ["node", "server.js"]
