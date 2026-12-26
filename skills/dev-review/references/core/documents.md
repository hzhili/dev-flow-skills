# 项目文档管理

所有工作流产物都写入业务项目的 `docs/dev-flow/`。使用 UTF-8 保存文档。按阶段从当前 Skill 根目录的 `templates/` 取用模板，交付前填完占位符并核对相对链接。

| 位置 | 内容与维护方式 |
| --- | --- |
| `active/<编号>-<slug>/` | 当前需求的讨论草稿、各阶段文档、测试与审查证据。附件放在该需求的 `assets/` 下 |
| `archive/<编号>-<slug>/` | 归档脚本保存的完整需求快照，包含最终方案、规格和归档摘要 |
| `current/` | 按模块维护的现行方案与规格，按需包含 `architecture.md` |
| `decisions/`、`lessons/` | 跨需求的架构决策与项目经验，注明来源需求编号和适用范围 |

CLI 维护根目录的 `index.md` 和每个需求的 `state.json`、`progress.md`。每轮讨论写入 `discussion.md`。用需求编号、规格编号和验收标准编号关联任务、测试与验收记录。正式文档的文件名见[阶段前置条件](prerequisites.md)。

## 现行文档发布草稿

在 `active/<编号>-<slug>/publish/` 中按 `current/` 的相对路径准备受影响模块的完整合并稿。仅包含 `proposals/` 和 `specs/` 中的 Markdown 文件，各至少一份。架构变化时另附 `architecture.md`。保留仍生效的规则，合入通过验收的变化。归档脚本负责发布和校验。见[归档流程](../stages/08-archive.md)。
