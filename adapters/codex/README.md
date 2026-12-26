# Codex

在工作流仓库根目录运行：

```powershell
npx skills add . --skill "*" --global --agent codex --copy --yes --no-telemetry
```

`skills` CLI 将自包含 Skill 安装到 Codex 的全局 Skill 目录。需要传统目录时，也可以运行 `node scripts/install/cli.js codex`，入口写入 `~/.codex/skills/`。已设置 `CODEX_HOME` 时，该安装器使用其中的 `skills/` 目录。

新开会话，在业务项目中输入 `$dev-flow 我想支持导出订单`。中断后输入 `$dev-flow resume 003`，其中 `003` 替换为实际需求编号。每个入口的 `agents/openai.yaml` 都设置了 `allow_implicit_invocation: false`。

每个 Skill 自带规则和 JavaScript 脚本。`--copy` 安装后可以移动或删除工作流仓库。更新源文件后先运行 `npm run build`，再重新安装或更新 Skill。传统目录安装器会检查已安装文件是否被手动修改，遇到冲突时先核对提示中的文件。
