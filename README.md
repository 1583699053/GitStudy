# GitStudy — 通过 AI 互动学习 GitHub 开源项目

> 输入任意 GitHub 项目地址，AI 自动识别核心代码文件、生成中文注释、设计学习题目、开启代码对话，让学习开源项目像做题一样简单。商业版网址：www.gitstudy.top

![GitStudy Cover](docs/cover.png)

## 🎬 功能演示

<video src="https://github.com/Qian-Anton/GitStudy/releases/download/v1.0/Intro.mp4"
      controls
      width="600">
</video>

### 核心流程
1. **搜索项目** — 输入关键词搜索 GitHub 上的开源项目
2. **AI 识别核心文件** — 自动找出项目中最关键的算法实现文件
3. **代码解读** — AI 为代码添加中文注释，分块讲解逻辑
4. **AI 对话** — 针对任意代码片段提问，流式回答
5. **学习题目** — 根据代码自动生成选择题、判断题、代码补全题
6. **教学幻灯片** — AI 生成结构化的课程课件
7. **代码实验室** — 浏览器内运行 TensorFlow.js 交互实验，对照真实代码
8. **调用树分析** — 纯前端解析 Python 函数调用关系
9. **文件依赖图** — 可视化项目内文件间的 import 依赖

---

## ✨ 核心功能

| 功能 | 说明 |
|------|------|
| 🔍 GitHub 项目搜索 | 支持关键词搜索，AI 智能识别核心算法文件 |
| 📝 AI 代码解读 | 流式生成中文注释，按逻辑块分块讲解 |
| 💬 AI 代码对话 | 针对当前文件任意提问，支持多轮对话 |
| ❓ 智能题目生成 | 选择题 / 判断题 / 代码补全 / 代码默写 |
| ✅ AI 判题 | 自动判断代码答案正确性并给出反馈 |
| 🎓 AI 课堂 | 生成结构化教学幻灯片（含 Mermaid 图、表格、代码） |
| 🧪 代码实验室 | 注意力机制 / 扩散模型 / CNN / 决策边界等交互实验 |
| 🌲 调用树分析 | 纯前端静态分析 Python 函数调用关系 |
| 🗺️ 文件依赖图 | 解析 Python import 关系，可视化文件依赖 |
| 📚 学习记录 | 保存学习进度，支持继续学习 |
| ⭐ 收藏 / 错题本 | 收藏好题、记录错题，针对性复习 |
| 📖 文章模式 | 将代码生成结构化的技术文章，含章节和图解 |
| 🔗 Colab 集成 | 一键在 Google Colab 中打开项目并运行 |

---

## 🚀 快速开始

### 环境要求
- Node.js ≥ 18（仅本地开发需要）
- Docker + Docker Compose（推荐部署方式）
- macOS / Linux / Windows

---

## 🐳 方式一：Docker Hub 镜像部署（推荐，最简单）

直接从 Docker Hub 拉取预构建镜像，无需本地构建，1 分钟完成部署。

### 1. 创建部署目录

```bash
mkdir -p gitstudy && cd gitstudy
```

### 2. 创建 `docker-compose.yml`

```yaml
services:
  gitstudy:
    image: panzq/gitstudy:latest
    ports:
      - "52339:52339"
    environment:
      - NODE_ENV=production
      - PORT=52339
      - DISABLE_AUTH=true
      - USE_DATABASE=true
    volumes:
      - ./data:/app/data
    restart: unless-stopped
```

### 3. 启动服务

```bash
docker compose up -d
```

首次会自动从 Docker Hub 拉取镜像，服务运行在 `http://localhost:52339`。

### 4. 常用命令

```bash
# 查看日志
docker compose logs -f

# 停止
docker compose down

# 更新到最新镜像
docker compose down
docker compose pull
docker compose up -d
```

---

## 🛠️ 方式二：Docker Compose 本地构建

如果需要修改代码或自行构建镜像，使用此方式。

### 1. 准备代码

```bash
git clone <your-repo-url>
cd gitstudy
```

### 2. 安装依赖并构建前端

在宿主机上执行一次（生成 `node_modules` 和 `dist`）：

```bash
npm install
npm run build
```

### 3. 启动服务

```bash
docker compose up -d
```

服务默认运行在 `http://localhost:52339`。

### 4. 常用命令

```bash
# 查看日志
docker compose logs -f

# 重启（代码更新后）
docker compose restart

# 停止
docker compose down

# 重新构建并部署
docker compose down
docker compose up -d --build
```

### Docker 方案说明

- **基础镜像**：`debian:bookworm-slim`
- **数据持久化**：`./data:/app/data`，配置和数据库保存在宿主机
- **端口映射**：`52339:52339`

---

## 💻 方式三：systemd 服务部署

如果不使用 Docker，也可以直接通过 systemd 用户服务运行。

### 1. 准备环境

确保宿主机已安装 Node.js ≥ 20，并设置好 `PATH`。

### 2. 配置环境变量

```bash
cp .env.example .env
# 按需编辑 .env
```

### 3. 创建 systemd 用户服务

```bash
mkdir -p ~/.config/systemd/user
cat > ~/.config/systemd/user/gitstudy.service << 'EOF'
[Unit]
Description=GitStudy Server
After=network.target

[Service]
Type=simple
Environment=NODE_ENV=production
Environment=PORT=52339
Environment=DISABLE_AUTH=true
Environment=USE_DATABASE=true
Environment=GITHUB_MIRROR_URL=https://ghfast.top/https://github
WorkingDirectory=/path/to/gitstudy
ExecStart=/path/to/node server/index.js
Restart=always
RestartSec=5

[Install]
WantedBy=default.target
EOF
```

### 4. 启动服务

```bash
systemctl --user daemon-reload
systemctl --user enable gitstudy.service
systemctl --user start gitstudy.service
systemctl --user status gitstudy.service
```

---

## 🔧 本地开发

```bash
# 安装依赖
npm install

# 启动开发模式（同时启动 Vite 前端 + Express 后端）
npm run dev

# 前端单独开发
npx vite

# 后端单独开发
npx nodemon server/index.js
```

---

## ⚙️ AI 配置

首次访问时，如果首页顶部出现 **"尚未配置 AI 服务"** 提示，请点击 ⚙️ **AI 设置** 进行配置。

### 配置项说明

| 配置项 | 是否必选 | 说明 |
|--------|----------|------|
| **Base URL** | ✅ 必选 | AI 服务商的 OpenAI Compatible API 地址，如 `https://api.openai.com/v1` |
| **API Key** | ✅ 必选 | AI 服务商提供的 API Key |
| **Model** | ✅ 必选 | AI 模型名称，支持点击 🔄 刷新从服务商获取模型列表 |
| **Temperature** | ✅ 必选 | 生成温度，0=保守，1=创意 |
| **GitHub Token** | ❌ 可选 | 提升 GitHub API 限额（未认证 60/h，认证后 5000/h）。如遇 "API rate limit exceeded" 请配置 |
| **GitHub Gist Token** | ❌ 可选 | 用于「在 Colab 中打开」功能，需 gist 权限 |

### 获取 GitHub Token

1. 访问 [GitHub Settings → Developer settings → Personal access tokens](https://github.com/settings/tokens)
2. 点击 **Generate new token (classic)**
3. 勾选 `repo`（至少 `public_repo`）和 `gist` 权限
4. 生成后复制 token 填入 AI 设置面板

---

## 🏗️ 项目架构

```
gitstudy/
├── server/                 # Express 后端
│   ├── index.js           # 入口
│   ├── routes/            # API 路由
│   │   ├── auth.js
│   │   ├── chat.js
│   │   ├── config.js      # AI 配置 API
│   │   ├── file.js
│   │   ├── judge.js
│   │   ├── lab.js         # 实验室
│   │   ├── leaderboard.js
│   │   ├── learning.js
│   │   ├── quiz.js
│   │   ├── repo.js
│   │   └── search.js
│   ├── lib/               # 业务逻辑
│   │   ├── ai.js          # 统一 AI 调用层
│   │   ├── article.js     # 文章生成
│   │   ├── cache.js
│   │   ├── colab.js       # Colab 集成
│   │   ├── config.js      # 配置管理
│   │   ├── db-json.js     # JSON 文件数据库
│   │   ├── explain.js
│   │   ├── github.js      # GitHub API
│   │   ├── lab.js         # 实验室逻辑
│   │   ├── quiz.js
│   │   ├── repo.js
│   │   └── ...
│   └── database/
│       ├── init.js
│       └── schema.sql
├── src/                   # Vite 前端
│   ├── api.js             # 前端 API 封装
│   ├── App.jsx
│   ├── components/
│   │   ├── AISettingsModal.jsx
│   │   ├── ArticleMode.jsx
│   │   ├── ChatSidebar.jsx
│   │   ├── CodeEditor.jsx
│   │   ├── HomePage.jsx
│   │   ├── LabMode.jsx
│   │   ├── Quiz.jsx
│   │   ├── SlidePlayer.jsx
│   │   └── ...
│   └── styles/
├── dist/                  # 构建产物
├── data/                  # 运行时数据（config.json / db.json）
├── Dockerfile             # Docker 镜像定义
├── docker-compose.yml     # Docker Compose 配置
├── package.json
└── .env.example
```

---

## 🗄️ 数据存储

开源版使用 **JSON 文件存储**，数据保存在 `data/` 目录：

- `data/config.json` — AI 配置（BaseURL、API Key、Model、GitHub Tokens 等）
- `data/db.json` — 用户数据、学习记录、收藏、错题、AI 缓存等

无需 SQLite/数据库服务器，备份只需复制 `data/` 目录。

---

## 📝 开源说明

### 与原版的区别

| 项目 | 原版（商业版） | 开源版 |
|------|---------------|--------|
| 部署方式 | Vercel Serverless | Express + Docker Compose |
| 数据库 | Supabase (PostgreSQL) | JSON 文件存储 |
| 认证 | 邮箱验证码 + 登录 | 免登录模式（`DISABLE_AUTH=true`） |
| 积分系统 | 积分消耗 / 充值 / 卡密 | 已移除，AI 调用无限 |
| AI 配置 | 前端 localStorage / Header 传递 | 后端集中管理，持久化到文件 |

---

## 📄 License

MIT
