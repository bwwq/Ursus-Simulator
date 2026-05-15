# 乌萨斯模拟器

类人生重开模拟器的乌萨斯题材版本，包含单机模式、AI 文本模式和事件审核库。

## 功能

- 单机模式：出身、天赋、初始点数、年龄事件、数值变化、历史记录、结局。
- AI 模式：服务端代理调用 OpenAI 兼容接口，每幕输出文本和四个选项，可提交有趣事件到审核库；支持 AI 生成开局；无 key 时自动使用本地备用事件。
- 审核库：AI 事件赞同率超过 30% 进入单机事件池，玩家事件赞同率超过 50% 进入单机事件池；管理员可手动通过或拒绝。
- 夜间模式：默认夜间，可在页面顶部切换昼间/夜间。
- 隐藏 admin：访问 `/admin-ursus`，首次部署由第一个进入者创建管理员账号密码。
- shadcn/ui 风格组件：Tabs、Button、Card、Slider、Progress、Input、Textarea 等。

## 运行

```bash
pnpm install
pnpm dev
```

当前开发服务：

```bash
http://127.0.0.1:5344
```

隐藏管理入口：

```bash
http://127.0.0.1:5344/admin-ursus
```

首次打开会创建管理员账号；之后用账号密码登录。管理界面可以调整服务端 AI API、替换服务端 key、手动通过/拒绝/删除事件、添加事件、导入/导出服务端数据库。

审核库默认为空。单机核心事件库在源码内提供乌萨斯背景事件，审核库只存玩家/admin/AI 后续提交的内容。

## AI 密钥

复制 `.env.example` 为 `.env`，在服务端机器填写：

```bash
URSUS_AI_API_KEY=你的服务端key
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-5.1
```

前端 AI 面板也可以临时填写自己的 API key。不填时使用服务端 `.env` 里的 key；服务端 key 不会写入前端代码、localStorage 或构建产物。

admin 界面也可以替换服务端 key。通过 admin 写入的 key 会落在 `DATA_DIR/ai-secret.key`，导出数据库时不会包含 key。

## Docker 部署

```bash
docker compose up -d --build
```

Windows 也可以运行：

```powershell
.\scripts\docker-deploy.ps1
```

Linux/macOS：

```bash
sh scripts/docker-deploy.sh
```

容器内数据目录为 `/app/data`，compose 默认挂载到本地 `./data`。管理员账号、审核库和 admin 写入的服务端 key 都会随这个目录持久化。

## 校验

```bash
pnpm test
pnpm lint
pnpm build
```

建议用浏览器分别打开首页与 `/admin-ursus` 做一次冒烟。

## 后续接入点

- 真实 AI API：在 `.env` 配置 `URSUS_AI_API_KEY`，必要时调整 `server.mjs` 的模型和 base URL。
- 数据库/后端审核：当前使用服务端 JSON 数据库，后续可把 `server.mjs` 的读写层替换成真实数据库。
- 事件扩展：编辑 `src/data/soloData.ts`。
