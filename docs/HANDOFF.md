# 乌萨斯模拟器交接笔记

## 当前完成

- React + TypeScript + Vite 项目已创建，UI 使用 shadcn/ui 风格组件、Tailwind CSS 4、lucide 图标。
- 默认端口已改为 `5344`，隐藏后台入口为 `/admin-ursus`。
- 单机模式已完成：出身、天赋、初始点数、年龄事件、数值变化、历史记录、结局判定，以及“跑完一生”自动模拟。
- AI 模式已改为服务端代理：每幕输出文本和四个选项，可 AI 生成开局，可走向成王、惨死街头、流亡、幸存等结局。
- AI key 安全：前端可临时填写自己的 API key；不填时由 `server.mjs` 读取服务端 `.env` 的 `URSUS_AI_API_KEY`/`OPENAI_API_KEY` 或 admin 写入的 `DATA_DIR/ai-secret.key`。服务端 key 不会进入前端 bundle，也不会返回给浏览器。
- 事件审核库已完成：AI 事件赞同率超过 30% 进入单机池，玩家自提事件赞同率超过 50% 进入单机池；admin 可手动通过、拒绝、编辑、删除。
- 审核库已接服务端 JSON 数据库：默认 `data/ursus-db.json`，初始为空；前端 localStorage 只作为接口不可用时的兜底缓存。
- 夜间模式已完成，默认夜间，顶部按钮可切换昼间。
- 隐藏 admin 路由：`/admin-ursus`。首次部署访问时创建管理员账号密码，之后账号密码登录。
- Docker 部署文件已加入：`Dockerfile`、`docker-compose.yml`、`scripts/docker-deploy.ps1`、`scripts/docker-deploy.sh`。
- 视觉资产为原创雪城 SVG：`src/assets/ursus-panorama.svg`。
- 设定库 tab 已加入，基于 PRTS/资料站整理乌萨斯政治、感染者、移动城市、学生自治团、圣骏堡/卡托加、整合运动等要点。

## 重要文件

- `src/App.tsx`：三大模式的界面与交互。
- `src/data/soloData.ts`：出身、天赋、核心事件、结局和数值文案。
- `src/lib/simulator.ts`：单机事件池、条件判定、结局判定、审核事件转单机事件。
- `src/lib/aiStory.ts`：AI 线状态、备用事件和结局判定。
- `src/lib/aiClient.ts`：前端调用服务端 AI 代理。
- `src/lib/serverApi.ts`：前端调用审核库和 admin API。
- `src/lib/reviewStore.ts`：审核库 localStorage、投票阈值。
- `server.mjs`：Express + Vite 中间件 + `/api/ai/scene` AI 代理。
- `src/components/AdminPanel.tsx`：隐藏后台管理界面。
- `.env.example`：服务端 key 配置模板。
- `src/lib/simulator.test.ts`：核心逻辑测试。

## 已校验

- `pnpm test`
- `pnpm lint`
- `pnpm build`
- 构建目录已清理后重建；`vite.config.ts` 显式启用 `emptyOutDir`，避免旧 bundle 残留。
- `/api/ai/health` 与 `/api/ai/scene` 已校验；无服务端 key 时会走本地备用事件，不崩。
- `/api/review/events`、admin 首登、登录会话、状态读取、事件添加、手动通过已用临时数据库校验。
- 生产模式 `NODE_ENV=production` 已校验 `/admin-ursus` 能落到 SPA。
- Playwright Core + 本机 Chrome 冒烟测试：单机跑完一生、AI 生成、AI 事件提交审核库、玩家事件提交、设定库展示。

## 明天可继续的方向

- 在 `.env` 写入真实服务端 key 后测试真实 AI 生成质量。
- 把 JSON 数据库换成 SQLite/PostgreSQL，加用户身份和重复投票限制。
- 扩充事件条件系统，例如按出身、感染度、通缉度、组织标签精细触发。
- 给单机加入更多“人生重开”经典展示，例如年度摘要、死因统计和天赋评分。
