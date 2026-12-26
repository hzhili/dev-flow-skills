---
name: dev-review
description: 仅在用户明确调用 dev-review 时使用。核对原始需求、规格、交付代码和验证证据，记录验收结论。
disable-model-invocation: true
---

# 审查与验收

按单阶段模式执行 `06-review`。先核对已有需求编号、当前检查点与前置条件，读取 `references/stages/06-review.md`。完成阶段产物后保存接续位置并停止。

先读 `references/core/orchestrator.md` 与 `references/core/state.md`。所有 `references/`、`templates/` 与 `scripts/` 路径均相对本 Skill 目录解析。操作业务项目前，将本 `SKILL.md` 所在目录解析为绝对路径，再运行 `node "<本 Skill 目录>/scripts/flow.mjs" --project "<业务项目根目录>" ...`。遵守项目开发规范。
