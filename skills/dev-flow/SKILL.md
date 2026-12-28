---
name: dev-flow
description: 仅在用户明确调用 dev-flow 或阶段快捷入口时使用。启动完整开发流程、单独执行指定阶段，或从项目检查点恢复并归档。
disable-model-invocation: true
---

# 开发工作流

按[总控调度](references/core/orchestrator.md)分派用户操作。需求描述进入完整流程。阶段名加编号（如 `$dev-flow spec 003`）与对应快捷入口（如 `$dev-spec 003`）使用同一阶段规则和检查点。用户要求继续时按[恢复步骤](references/core/state.md)读取项目上次落盘的状态。

将本 `SKILL.md` 所在的核心目录解析为绝对路径，从这里读取规则和模板，再运行 `node "<核心目录>/scripts/flow.mjs" --project "<业务项目根目录>" ...`。遵守业务项目的开发规范。
