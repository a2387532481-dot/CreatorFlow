# CreatorFlow — 简历写法与面试高频问答指南

## 一、简历项目描述模板（可直接复制修改）

### 项目名称：`CreatorFlow` — 多 Agent 自媒体内容生产与交付平台（全栈 / AI Agent）

- **项目定位**：面向内容创作者的玻璃盒多 Agent 协作平台，将“热点洞察 → 选题策划 → 并行多平台创作 → 视觉封面 → 合规质检”编排为可中断、可分叉的 DAG 工作流。
- **核心架构与亮点**：
  1. **可中断与时间旅行 DAG 引擎（Python + FastAPI + SQLite WAL）**：设计节点级状态快照（Checkpoint）与 SSE 实时事件流，支持关键策略节点 **Human-in-the-Loop** 挂起拍板；实现 **Time-Travel Fork** 断点分叉重跑，上游已完成节点零 Token 复用，避免全链路重复消耗。
  2. **分层模型动态路由与 Eval 评测闭环**：按 `Fast / Strong / Judge` 三层能力动态路由模型，内置 3 题 A/B 基准评测台量化对比“全量强模型 vs 分层路由”，在保持 90+ 质检评分的同时显著降低单次任务 Token 成本。
  3. **玻璃盒交互前端（Next.js + React Flow + Tailwind）**：构建实时节点拓扑画布、小红书/公众号/B站三端成品即时预览区与全链路 Trace 面板。

---

## 二、面试官高频追问与回答思路

1. **Q：你的多 Agent 编排和直接调 LangChain/Coze 有什么区别？**
   - **A**：自己基于状态机 + SQLite 快照实现了**节点级 Checkpoint**，重点解决了两个实际痛点：一是**人工卡点**（选题没定前绝不盲目并发写正文烧钱），二是**Time-Travel 分叉重跑**（第 3 步语气不满意时，第 1–2 步直接 `cached` 零成本复用，只重跑受影响的下游分支）。
2. **Q：多模型路由怎么保证质量不掉？**
   - **A**：不是盲目降级，而是按任务认知负荷拆层——信息抽取/视觉 Prompt 格式化走 `Fast` 模型，核心 Hook 与多平台长文走 `Strong` 模型，最后由独立的 `Judge` 模型做敏感词与质量打分，并用内置 **Eval 评测台**做量化对比。
3. **Q：前端怎么做到“玻璃盒”实时可观测？**
   - **A**：后端通过 `EventBus` + SSE (`/api/runs/{id}/stream`) 实时推送 `node_started` / `node_completed` / `waiting_approval` / `fork_started` 事件，前端 React Flow 节点实时高亮状态、展示单节点耗时与美元成本。
