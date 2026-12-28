---
name: dev-discovery
description: 仅在用户明确调用 dev-discovery 时使用。深挖目标和边界，逐轮记录讨论，整理需求供用户确认。
disable-model-invocation: true
---

# 需求探索

读取同级 [dev-flow](../dev-flow/SKILL.md)，把用户的调用交给其中的 `discovery` 操作，沿用用户提供的编号、资料和意图。若核心入口缺失，提示用户将 `dev-flow` 与 `dev-discovery` 安装到同一 Skill 目录。
