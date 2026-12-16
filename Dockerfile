FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends imagemagick && rm -rf /var/lib/apt/lists/*
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN node scripts/build-mobile-assets.mjs && pnpm build
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173 DATA_DIR=/data
EXPOSE 4173
CMD ["node", "server/index.mjs"]
