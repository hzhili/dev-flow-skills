---
name: dev-archive
description: 仅在用户明确调用 dev-archive 时使用。将已验收的需求归档并同步当前有效的方案和规格。
disable-model-invocation: true
---

# 文档归档

读取同级 [dev-flow](../dev-flow/SKILL.md)，把用户的调用交给其中的 `archive` 操作，沿用用户提供的编号、资料和意图。若核心入口缺失，提示用户将 `dev-flow` 与 `dev-archive` 安装到同一 Skill 目录。
