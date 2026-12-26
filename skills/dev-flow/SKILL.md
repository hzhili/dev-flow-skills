---
name: dev-flow
description: 仅在用户明确调用 dev-flow 时使用。按需求启动、查询、暂停或从项目检查点恢复开发工作流，直到验收归档。
disable-model-invocation: true
---

# 完整开发工作流

根据用户明确的操作选择新建、查询、暂停、恢复或退出。用户要求继续时先查磁盘上的未完成需求，含异常中断时仍显示进行中的需求。多项时只让用户选编号。

先读 `references/core/orchestrator.md` 与 `references/core/state.md`。所有 `references/`、`templates/` 与 `scripts/` 路径均相对本 Skill 目录解析。操作业务项目前，将本 `SKILL.md` 所在目录解析为绝对路径，再运行 `node "<本 Skill 目录>/scripts/flow.mjs" --project "<业务项目根目录>" ...`。遵守项目开发规范。
