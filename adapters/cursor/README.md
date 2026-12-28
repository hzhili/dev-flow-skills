# Cursor

在工作流仓库根目录运行：

```powershell
npx skills add . --skill "*" --global --agent cursor --copy --yes --no-telemetry
```

`skills` CLI 将核心和快捷入口安装到 Cursor 的 Skill 目录，按需安装时可用 `--skill dev-flow dev-spec`。需要传统斜杠命令时，运行 `node scripts/install/cli.js cursor`，将入口安装为 `~/.cursor/commands/dev-*.md` 个人命令。追加 `--skill dev-spec` 可只安装规格入口和总入口。

在业务项目的 Agent 对话中从 `/` 菜单选择 `dev-flow`，追加需求描述。中断后输入 `/dev-flow resume 003`。规格阶段可用 `/dev-flow spec 003` 或 `/dev-spec 003`，将 `003` 替换为实际需求编号。若客户端仅支持项目级命令，可在对话中显式附上生成的 `dev-flow.md`，要求按该文件执行 `resume 003`。

传统命令使用安装时记录的核心绝对路径，仓库或 npm 包移动后需重新运行安装器。通过 `skills` CLI 复制安装的 Skill 使用安装目录中的 `dev-flow`。更新时重新安装核心和已选的快捷入口。
