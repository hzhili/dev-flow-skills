# dev-flow 个人开发工作流

在业务项目中按需求调用。你决定需求范围、技术方案和文件结构。智能体逐轮记录草稿，编写可验收的规格，按测试驱动实现，审查通过后归档并同步现行文档。[阶段与决策](core/lifecycle.md)

## 安装和使用

需要 Node.js 22.20 或更新版本。工作流脚本和测试只使用 Node.js 标准库。每个 `skills/dev-*` 都是自包含 Skill，包含当前入口所需的规则、模板和运行脚本，可以单独安装。

| 平台 | 使用 `skills` CLI 安装到个人目录 | 在业务项目发起需求 |
| --- | --- | --- |
| [Codex](adapters/codex/README.md) | `npx skills add hzhili/dev-flow-skills --skill "*" --global --agent codex --copy --yes --no-telemetry` | `$dev-flow 我想支持按筛选条件导出订单` |
| [Claude Code](adapters/claude-code/README.md) | `npx skills add hzhili/dev-flow-skills --skill "*" --global --agent claude-code --copy --yes --no-telemetry` | `/dev-flow 我想支持按筛选条件导出订单` |
| [Cursor](adapters/cursor/README.md) | `npx skills add hzhili/dev-flow-skills --skill "*" --global --agent cursor --copy --yes --no-telemetry` | `/dev-flow 我想支持按筛选条件导出订单` |

`--copy` 会复制自包含文件，安装后不依赖仓库所在位置。只安装需要的阶段时可把 `"*"` 改为具体名称，例如 `--skill dev-flow dev-spec`。入口仅在显式调用时生效。修改本仓库后要验证本地安装，可把仓库地址替换为 `.`。

### npm 包与仓库脚本

`package.json` 声明了 npm 包 `@hzhili/dev-flow-skills` 和 `skills/` 标准目录。本仓库发布在 GitHub 后，可以直接执行上面的仓库安装命令。发布到 npm 后，可先安装包，再用 `skills sync` 同步到业务项目：

```powershell
npm install --save-dev @hzhili/dev-flow-skills
npx skills sync --agent codex --copy --yes
```

也可以在依赖项目中通过 npm 同步。安装本地打包产物或已发布的包后，运行 `npx skills sync` 将包内 9 个 Skill 同步到项目或指定的智能体目录：

```powershell
npm pack
npm install --save-dev ./hzhili-dev-flow-skills-1.0.0.tgz
npx skills sync --agent codex --copy --yes
```

仓库同时提供显式入口安装器和命令行工具。安装器适合写入传统目录，也支持 `--dest` 指定位置：

```powershell
node scripts/install/cli.js codex
node scripts/install/cli.js claude-code --dest "<安装目录>"
node scripts/install/cli.js cursor --skill dev-flow,dev-spec
node scripts/flow.js --project "<业务项目根目录>" list
```

通过 npm 安装包后，也可以使用 `npx dev-flow --help` 和 `npx dev-flow-install codex`。各平台目录及显式调用配置见对应的适配器说明。

### 修改和重新构建

权威源位于顶层 `core/`、`stages/`、`templates/`、`checklists/`、`agents/`、`preferences/`、`scripts/` 和各 Skill 的 `SKILL.md`。每个 `skills/dev-*` 下的 `references/`、`templates/`、`scripts/` 是 `npm run build` 生成的独立运行副本。修改源文件后运行 `npm run build`，再用 `npm run build:check` 核对。直接修改生成副本会被构建清单拒绝。

## 中断后接着做

回到同一个业务项目，新会话输入 `$dev-flow resume`。在 Claude Code 和 Cursor 用 `/dev-flow resume`。多个需求同时进行时，输入 `$dev-flow list` 查看编号，再用 `$dev-flow resume 003` 选择需求。

每轮沟通、用户决定、任务及测试子步骤都有保存时机。智能体先记录准备做的事，再执行并保存结果。即使突然断网，恢复时也能读取最近一次成功落盘的检查点。若上次只写了动作意图，智能体先检查文件、进程和测试结果，核实已完成部分，接着做剩余工作。尚未写入本地的消息可能需要补充。详见[断点恢复](core/state.md)。

例如，订单导出需求经过两轮讨论，已确定导出全部命中记录、只包含授权范围内的订单。若刚写完讨论草稿就断网，在新对话中输入 `$dev-flow resume`。智能体会核对草稿，补记本轮结果，接着请你确认“在第 2 页点击导出，文件应包含全部 23 条符合条件的订单”等验收案例。

| 在 Codex 中输入 | 操作 |
| --- | --- |
| `$dev-flow status 003` | 查看当前阶段、任务、待核实动作和下一步 |
| `$dev-flow pause 003` | 保存进度并暂停 |
| `$dev-flow exit 003` | 退出工作流，保留接续位置 |
| `$dev-flow resume 003` | 接续主动暂停或意外中断的工作 |
| `$dev-flow history 003` | 查看决定、执行结果和阶段切换 |

## 单独调用阶段

`dev-discovery` 深度讨论、`dev-proposal` 设计方案、`dev-spec` 编写规格、`dev-plan` 规划任务、`dev-tdd` 开发、`dev-review` 审查、`dev-retro` 复盘、`dev-archive` 归档。调用方式与总控相同。例如 `$dev-spec 请根据已确认的需求 003 和方案编写规格`。阶段完成后保存接续位置。要串联后续阶段，可执行 `$dev-flow resume 003 --mode full`。[阶段前置条件](core/prerequisites.md)

## 在哪里查看文档

工作流产生的文档和状态都在业务项目的 `docs/dev-flow/` 下。换电脑或工作副本时，需同步该目录与对应的代码、测试及尚未提交的改动。

| 相对位置 | 内容 |
| --- | --- |
| `index.md` | 项目需求索引与文档链接 |
| `active/003-order-export/` | 讨论、需求、方案、规格、任务、测试、审查、验收、复盘和发布草稿 |
| `active/003-order-export/progress.md` | 可直接阅读的进度摘要 |
| `active/003-order-export/state.json` | CLI 维护的检查点、确认依据和操作历史 |
| `archive/003-order-export/` | 本次交付完整快照，入口为 `archive.md` |
| `current/proposals/`、`current/specs/` | 按模块合并的有效方案与规格 |
| `current/architecture.md`、`decisions/`、`lessons/` | 按需维护的系统架构、项目决策和经验 |

智能体把本次验收通过的变化合并到受影响模块的全文，脚本核验文件、发布并刷新索引。归档中断时沿用原需求编号恢复。后续变更新建关联需求。[文档管理](core/documents.md) · [归档规则](stages/08-archive.md)

## 本地验证

在工作流仓库运行以下命令。回归测试使用独立临时项目，并验证 npm 打包后的自包含 Skill。

```powershell
node scripts/flow.js --help
npm test
npm run build:check
npm pack --dry-run
```

直接核对项目进度时可以调用 `node scripts/flow.js --project "<业务项目根目录>" list`。命令行负责状态与文档管理，智能体根据返回结果执行具体工作。原有业务项目中的 `docs/dev-flow/` 文档和 `state.json` 检查点无需转换，Node.js 版本可以直接恢复。
