---
name: dev-proposal
description: 仅在用户明确调用 dev-proposal 时使用。从已确认需求和现行规格出发，比较方案并记录选择。
disable-model-invocation: true
---

# 方案设计

读取同级 [dev-flow](../dev-flow/SKILL.md)，把用户的调用交给其中的 `proposal` 操作，沿用用户提供的编号、资料和意图。若核心入口缺失，提示用户将 `dev-flow` 与 `dev-proposal` 安装到同一 Skill 目录。
