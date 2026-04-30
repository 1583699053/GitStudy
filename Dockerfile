# GitStudy 开源版 Dockerfile（运行时依赖宿主机 Node 二进制挂载）
# 构建前提：宿主机已完成 npm install && npm run build

FROM debian:bookworm-slim
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# 复制已构建的项目文件（宿主机执行过 npm install && npm run build）
COPY package*.json ./
COPY node_modules ./node_modules
COPY server ./server
COPY dist ./dist
RUN mkdir -p /app/data

# Node 二进制通过 docker-compose volumes 挂载到 /usr/local/node
ENV PATH=/usr/local/node/bin:$PATH
ENV NODE_ENV=production
ENV PORT=52339
ENV DISABLE_AUTH=true
ENV USE_DATABASE=true
ENV GITHUB_MIRROR_URL=https://ghfast.top/https://github

EXPOSE 52339

CMD ["node", "server/index.js"]
