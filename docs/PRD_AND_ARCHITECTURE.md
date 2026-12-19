# CreatorFlow — 自媒体多 Agent 内容生产工厂（PRD & 系统架构）

> 定位：面向创作者与 AI Agent 产品/工程简历的**产品级多 Agent 内容生产与交付工作台**（玻璃盒 DAG 编排 + 人机协同拍板 + 分叉重跑 + 多模型路由 + 成本与质量评测）。

---

## 1. 核心产品闭环（End-to-End Flow）

用户输入一个选题（例如：“为什么我放弃纯用单一模型，自己搭了个三体 AI 系统？”）并选择目标平台（小红书 / 公众号 / B站视频脚本 / X），系统自动启动 5 阶段 DAG 流水线：

1. **Trend Researcher（热点与受众洞察）**
   - 联网检索同类爆款切入点、常见痛点与高频关键词，输出结构化《选题洞察简报》。
2. **Angle Strategist（爆款选题与大纲规划）**
   - 基于洞察生成 3 个差异化切入角度（如：硬核实操流 / 踩坑反转流 / 极简效率流）与标题候选。
3. **Human-in-the-Loop 审批卡点（人工拍板）**
   - 流水线自动挂起，界面弹出「选题拍板卡」：用户可**点选 1 个角度**、微调语气/禁区，然后点击继续。
4. **Parallel Copywriters + Visual Director（并行多平台创作与视觉配图）**
   - **并行分支**：小红书图文笔记 Agent、公众号长文 Agent、B站口播脚本 Agent 同时开工。
   - **Visual Director**：生成封面标题文案、排版卡片配色/构图提示词，并渲染可预览的图文卡片。
5. **Quality & Compliance Judge（质量与合规质检）**
   - 检查平台敏感词/违禁词、标题党风险、事实一致性，给出 0–100 质量评分与修改建议；不达标自动触发局部返工（最多 2 轮）。

---

## 2. 四大简历级技术亮点

| 亮点模块 | 实现机制 | 面试/简历价值 |
| --- | --- | --- |
| **玻璃盒 DAG 画布** | React Flow 实时节点图 + SSE 流式事件推送 | 可视化展示并行节点、工具调用、耗时与局部状态 |
| **Human-in-the-Loop & Time-Travel** | SQLite 状态快照（Checkpoint）+ 节点级分叉重跑 | 修改某节点提示词/语气后仅重跑下游，避免全链路重烧 Token |
| **多模型动态路由（Router）** | 检索/格式化走轻量模型，核心Hook/正文走强模型，质检走独立 Judge | 可量化展示“对比全量顶级模型节省 X% Token 成本” |
| **成品多端实时预览 + Eval 面板** | 右侧即刻渲染小红书卡片/公众号排版/脚本分镜 + A/B 基准评测 | 交付“可直接使用”的成品，而非纯文本聊天记录 |

---

## 3. 推荐技术栈与目录结构

- **前端（`web/`）**：Next.js (App Router) + TypeScript + Tailwind CSS + `@xyflow/react` (React Flow) + SSE
- **后端（`server/`）**：Python 3.11+ + FastAPI + Uvicorn + SQLite（WAL 模式存 Run / Node Snapshot / Trace / Eval）+ 统一 LLM Adapter（兼容 OpenAI / Gemini / Claude 中转与官方接口）

```text
D:\Projects\CreatorFlow\
├── docs\
│   └── PRD_AND_ARCHITECTURE.md   # 本产品与架构设计文档
├── server\                       # FastAPI 后端 + DAG 状态机 + Agent 引擎
├── web\                          # Next.js + React Flow 可视化产品前端
└── README.md
```

---

## 4. 分阶段开发计划（MVP → 完整版）

- **Phase 1（底座与状态机）**：FastAPI 骨架 + SQLite Snapshot/Trace 存储 + 可中断/可分叉的 DAG 编排引擎 + 演示模式（Mock/真实双轨）。
- **Phase 2（多 Agent 流水线与路由）**：接入 5 类创作 Agent、模型路由器（Cost/Latency 统计）、敏感词与质量 Judge。
- **Phase 3（玻璃盒前端与多平台预览）**：React Flow 实时画布、人工拍板弹窗、时间旅行分叉按钮、小红书/公众号/视频脚本实时预览卡片。
- **Phase 4（Eval 评测台与文档）**：内置 Prompt/模型对比评测页、项目录屏演示与简历项目介绍模板。
