FROM docker.io/library/node:22-alpine AS base

WORKDIR /app

RUN npm install -g pnpm@7

FROM base AS builder

COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile

COPY . ./
RUN pnpm run build

FROM base AS prod-deps

COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile --prod

FROM docker.io/library/node:22-alpine AS production

ENV NODE_ENV=production

WORKDIR /app

COPY --from=prod-deps --chown=node:node /app/package.json ./package.json
COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist/src ./dist/src

USER node

EXPOSE 8081

CMD ["node", "-r", "module-alias/register", "./dist/src", "--env=production"]
