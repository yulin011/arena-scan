# 构建前端
FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.ts tsconfig.json tsconfig.app.json ./
COPY src ./src
COPY server ./server
RUN npm run build

# 运行：Express 托管 dist + API，默认 5173
FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=5173
ENV HOST=0.0.0.0
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm install tsx@4.19.2
COPY --from=build /app/dist ./dist
COPY server ./server
COPY data/demo ./data/demo
RUN mkdir -p /app/data/runtime
EXPOSE 5173
CMD ["npx", "tsx", "server/index.ts"]
