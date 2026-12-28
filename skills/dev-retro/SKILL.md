---
name: dev-retro
description: 仅在用户明确调用 dev-retro 时使用。提炼本次需求的验证结果、决策影响和可复用经验。
disable-model-invocation: true
---

# 交付复盘

读取同级 [dev-flow](../dev-flow/SKILL.md)，把用户的调用交给其中的 `retro` 操作，沿用用户提供的编号、资料和意图。若核心入口缺失，提示用户将 `dev-flow` 与 `dev-retro` 安装到同一 Skill 目录。
