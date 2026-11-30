# Dubash call API. Node 26 runs the TypeScript directly (type stripping) and
# ships node:sqlite, so there is no build step and no native DB driver.
FROM node:26-slim

WORKDIR /app
RUN npm install -g pnpm@10.18.0 --no-fund --no-audit

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile

COPY src ./src

ENV NODE_ENV=production PORT=8787 DB_PATH=/app/data/dubash.sqlite
RUN mkdir -p /app/data && chown -R node:node /app/data
USER node
EXPOSE 8787
CMD ["node", "src/server.ts"]
