# Build stage: install, check, build the static client.
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/sim/package.json packages/sim/
COPY packages/client/package.json packages/client/
RUN pnpm install --frozen-lockfile
COPY . .
# A failing test or type error fails the build, so a broken main never replaces the running game.
RUN pnpm test && pnpm typecheck
RUN pnpm --filter client build

# Serve stage: nginx with the built files only.
FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/packages/client/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -q --spider http://127.0.0.1/ || exit 1
