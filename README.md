# CreatorFlow — 自媒体多 Agent 内容生产工厂

> 面向 AI Agent 产品与工程实践的**玻璃盒多 Agent 内容生产与交付工作台**：DAG 可视化编排 + Human-in-the-Loop 审批拍板 + Time-Travel 分叉重跑 + 分层模型路由 + Eval 基准评测。

## 快速启动

### 1. 启动后端（FastAPI + SQLite WAL + SSE）
```powershell
cd D:\Projects\CreatorFlow
python -m uvicorn server.main:app --host 127.0.0.1 --port 8788
```

### 2. 启动前端（Next.js + React Flow）
```powershell
cd D:\Projects\CreatorFlow\web
npm.cmd run build
npm.cmd run start
```
浏览器访问：**http://localhost:3000**

### 3. Live 实盘模式配置
在页面右上角点击 **「配置 API 密钥」**，填入兼容 OpenAI 的中转站或官方 `Base URL`、`API Key` 以及 `Fast / Strong / Judge` 三层模型名，配置会自动写入本地 `.env`（已被 `.gitignore` 忽略），随后将模式切到 **`Live 实盘`** 即可真实调用大模型。

## 相关文档
- [PRD_AND_ARCHITECTURE.md](docs/PRD_AND_ARCHITECTURE.md)
- [RESUME_HIGHLIGHTS.md](docs/RESUME_HIGHLIGHTS.md)
