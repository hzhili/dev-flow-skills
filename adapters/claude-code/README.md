# Claude Code

在工作流仓库根目录运行：

```powershell
npx skills add . --skill "*" --global --agent claude-code --copy --yes --no-telemetry
```

自包含 Skill 安装到 `~/.claude/skills/`，入口带有 `disable-model-invocation: true`。也可以运行 `node scripts/install/cli.js claude-code` 使用仓库自带的安装器。

在业务项目新开会话，输入 `/dev-flow 我想支持导出订单`。中断后输入 `/dev-flow resume 003`，将 `003` 替换为实际需求编号。也可输入 `/dev-spec` 并给出已有需求编号或方案路径，单独编写规格。

每个 Skill 自带规则和 JavaScript 脚本。更新源文件后先运行 `npm run build`，再重新安装或更新 Skill。
