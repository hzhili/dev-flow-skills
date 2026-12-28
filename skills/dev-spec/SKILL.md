---
name: dev-spec
description: 仅在用户明确调用 dev-spec 时使用。根据技术方案生成可验证的业务行为和验收标准。
disable-model-invocation: true
---

# 规格编写

读取同级 [dev-flow](../dev-flow/SKILL.md)，把用户的调用交给其中的 `spec` 操作，沿用用户提供的编号、资料和意图。若核心入口缺失，提示用户将 `dev-flow` 与 `dev-spec` 安装到同一 Skill 目录。
