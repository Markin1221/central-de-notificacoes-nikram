# Build a partir da raiz do repositório: docker build -f apps/server/Dockerfile .
FROM node:22-alpine AS deps
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/sdk/package.json packages/sdk/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY apps/mobile/package.json apps/mobile/
RUN pnpm install --frozen-lockfile

FROM deps AS build
COPY packages packages
COPY apps apps
RUN pnpm --filter web build
RUN pnpm --filter server deploy --prod --legacy /out

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production WEB_DIST=/app/web-dist
COPY --from=build /out ./
COPY --from=build /repo/apps/web/dist ./web-dist
COPY --from=build /repo/tsconfig.base.json /tsconfig.base.json
EXPOSE 3000
CMD ["node_modules/.bin/tsx", "src/index.ts"]
