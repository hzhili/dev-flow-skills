---
name: dev-plan
description: 仅在用户明确调用 dev-plan 时使用。将规格拆成任务，列出依赖、测试和待确认的文件结构。
disable-model-invocation: true
---

# 实施规划

读取同级 [dev-flow](../dev-flow/SKILL.md)，把用户的调用交给其中的 `plan` 操作，沿用用户提供的编号、资料和意图。若核心入口缺失，提示用户将 `dev-flow` 与 `dev-plan` 安装到同一 Skill 目录。
