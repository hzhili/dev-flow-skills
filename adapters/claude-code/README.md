# Claude Code

在工作流仓库根目录运行：

```powershell
npx skills add . --skill "*" --global --agent claude-code --copy --yes --no-telemetry
```

核心和快捷入口安装到 `~/.claude/skills/`，各入口带有 `disable-model-invocation: true`。按需安装时，用 `--skill dev-flow dev-spec` 同时选中核心和规格快捷入口。也可以运行 `node scripts/install/cli.js claude-code --skill dev-spec`，安装器会自动包含核心。

在业务项目新开会话，输入 `/dev-flow 我想支持导出订单`。中断后输入 `/dev-flow resume 003`。规格阶段可用 `/dev-flow spec 003` 或 `/dev-spec 003`，将 `003` 替换为实际需求编号。

规则、模板和 JavaScript 脚本由 `dev-flow` 提供。更新时重新安装核心和已选的快捷入口。
