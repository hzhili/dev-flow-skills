# Cursor

在工作流仓库根目录运行：

```powershell
npx skills add . --skill "*" --global --agent cursor --copy --yes --no-telemetry
```

`skills` CLI 安装自包含 Skill，入口仅在显式调用时生效。需要传统斜杠命令时，也可以运行 `node scripts/install/cli.js cursor`，将每个 Skill 正文生成为 `~/.cursor/commands/dev-*.md` 个人命令。

在业务项目的 Agent 对话中从 `/` 菜单选择 `dev-flow`，追加需求描述。中断后输入 `/dev-flow resume 003`，将 `003` 替换为实际需求编号。若客户端仅支持项目级命令，可在对话中显式附上生成的 `dev-flow.md`，要求按该文件执行 `resume 003`。

每个 Skill 自带规则和 JavaScript 脚本。更新源文件后先运行 `npm run build`，再重新安装或更新 Skill。
