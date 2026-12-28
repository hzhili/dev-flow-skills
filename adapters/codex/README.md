# Codex

在工作流仓库根目录运行：

```powershell
npx skills add . --skill "*" --global --agent codex --copy --yes --no-telemetry
```

`skills` CLI 将核心和快捷入口安装到 Codex 的全局 Skill 目录。按需安装时，例如 `--skill dev-flow dev-spec`，把核心和快捷入口一起选中。需要传统目录时，可运行 `node scripts/install/cli.js codex --skill dev-spec`，安装器会把两者写入 `~/.codex/skills/`。已设置 `CODEX_HOME` 时，该安装器使用其中的 `skills/` 目录。

新开会话，在业务项目中输入 `$dev-flow 我想支持导出订单`。中断后输入 `$dev-flow resume 003`。规格阶段可用 `$dev-flow spec 003` 或 `$dev-spec 003`，其中 `003` 替换为实际需求编号。每个入口的 `agents/openai.yaml` 都设置了 `allow_implicit_invocation: false`。

`dev-flow` 提供共用的规则、模板和脚本。通过 `--copy` 安装后可以移动或删除工作流仓库。更新时重新安装核心和已选的快捷入口。传统目录安装器会检查已安装文件是否被手动修改，遇到冲突时先核对提示中的文件。
