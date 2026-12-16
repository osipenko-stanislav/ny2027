FROM node:22-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends imagemagick && rm -rf /var/lib/apt/lists/*
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN node scripts/build-mobile-assets.mjs && pnpm build
RUN node --input-type=module -e 'import {readdirSync,readFileSync,writeFileSync} from "node:fs"; import {join} from "node:path"; import {brotliCompressSync,gzipSync} from "node:zlib"; function walk(dir){for(const entry of readdirSync(dir,{withFileTypes:true})){const p=join(dir,entry.name);if(entry.isDirectory())walk(p);else if(/\.(js|css|svg|json|html)$/.test(p)){const data=readFileSync(p);if(data.length>1024){writeFileSync(p+".br",brotliCompressSync(data));writeFileSync(p+".gz",gzipSync(data));}}}} walk("dist");'
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173 DATA_DIR=/data
EXPOSE 4173
CMD ["node", "server/index.mjs"]
