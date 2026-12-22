# syntax=docker/dockerfile:1.7
# The portal: a Vite-built site and its Hono API in one Node server.

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=3000
# ffmpeg turns the printers' RTSPS camera streams into pictures for the Printers page.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ffmpeg \
 && rm -rf /var/lib/apt/lists/*
RUN groupadd --system --gid 1001 app && useradd --system --uid 1001 --gid app app \
 && mkdir -p /data /models && chown app:app /data /models
COPY --from=build --chown=app:app /app/package.json ./
COPY --from=build --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/dist ./dist
# SQL migrations, applied when the server starts.
COPY --from=build --chown=app:app /app/drizzle ./drizzle
# A few real models the demo seed mixes in with the ones it draws.
COPY --from=build --chown=app:app /app/test/models ./seed-models
USER app
EXPOSE 3000
CMD ["node", "--enable-source-maps", "dist/server/main.js"]
