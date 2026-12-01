# Project 100 server image for a cloud host (Render, Railway, Fly.io, any Docker host).
# Data (worlds, saves, API keys entered in the browser) lives in /data: mount a persistent disk there.
FROM node:22-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build:client
ENV NODE_ENV=production \
    P100_HOME=/data \
    P100_HOST=0.0.0.0 \
    P100_CLOUD=1 \
    P100_WATCH_ONLY=1
VOLUME ["/data"]
EXPOSE 8100
# Set P100_PASSWORD in the host's environment settings (required in cloud mode).
# Keeps memory comfortably inside a 512 MB instance; raise it on bigger instances.
CMD ["node", "--max-old-space-size=360", "--disable-warning=ExperimentalWarning", "--import", "tsx", "src/server/main.ts"]
