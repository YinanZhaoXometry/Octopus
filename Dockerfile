# octopus — 一个镜像两个宿主（spine Structural Seed / A3）。
# app:  pnpm exec next start
# worker: pnpm exec tsx worker.ts   ← compose 里换 command
FROM node:22-slim

RUN corepack enable

WORKDIR /app

# 依赖层（lockfile 变了才重装）
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

# 源码 + 构建
COPY . .
RUN pnpm exec next build

# 默认宿主 = app；worker 在 compose 换 command
CMD ["pnpm", "exec", "next", "start"]
