---
name: dev-review
description: 仅在用户明确调用 dev-review 时使用。核对原始需求、规格、交付代码和验证证据，记录验收结论。
disable-model-invocation: true
---

# 审查与验收

读取同级 [dev-flow](../dev-flow/SKILL.md)，把用户的调用交给其中的 `review` 操作，沿用用户提供的编号、资料和意图。若核心入口缺失，提示用户将 `dev-flow` 与 `dev-review` 安装到同一 Skill 目录。
