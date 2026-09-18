# syntax=docker/dockerfile:1.7

FROM node:22-alpine AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate

FROM base AS development
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Target changed to /app/.npmrc
RUN --mount=type=secret,id=npmrc,target=/app/.npmrc pnpm install --frozen-lockfile
COPY tsconfig*.json ./
COPY src ./src
CMD ["pnpm", "dev:local"]

FROM development AS build
RUN pnpm build

FROM base AS production-dependencies
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Target changed to /app/.npmrc
RUN --mount=type=secret,id=npmrc,target=/app/.npmrc pnpm install --prod --frozen-lockfile

FROM base AS runtime
ENV NODE_ENV=production
COPY --from=production-dependencies --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./package.json
USER node
CMD ["pnpm", "start"]
