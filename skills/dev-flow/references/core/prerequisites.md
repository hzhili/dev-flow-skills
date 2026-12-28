# 阶段前置条件

进入任一阶段时，核对表中本行及以上各行的条件。执行 `check 003` 可检查当前阶段所需的前序文件和确认记录。智能体还需核实内容、适用版本和实际证据。

| 准备进入的阶段 | 新增条件 |
| --- | --- |
| `discovery` | 用户提出想法或待解决的问题 |
| `proposal` | `requirements.md` 和用户对需求的确认 |
| `specification` | `proposal.md` 和用户选定方案的依据 |
| `planning` | 至少一份 `specs/SPEC-*.md`，验收标准可验证 |
| `implementation` | `tasks.md` 和用户对文件结构的确认 |
| `review` | `test-report.md` 和可核验的实现 |
| `retrospective` | `review.md` 和 `acceptance.md`，验收报告有且仅有一行结论，写作 `结论：通过` |
| `archive` | `retrospective.md`，归档阶段另备发布草稿 |

## 单独调用阶段

1. 已有需求先核对编号和接续位置，再用对应子命令恢复，例如 `spec 003`。新需求可直接进入指定阶段，例如 `spec "数据导出" --slug data-export`。阶段与入口匹配后，以单阶段模式保存接续位置。
2. 将用户提供的资料按表中路径整理到需求目录，标明来源与版本。已有完整需求与方案时，直接提取有效内容和确认记录。
3. 仅补录有明确依据且尚缺的前序确认。用 `adopt 003 discovery --rev 4 --evidence "用户在需求评审第 2 轮确认导出范围"` 补录需求确认。方案和文件结构对应 `proposal`、`planning`。编号、版本和依据换成当前实际值。
4. 执行 `check 003`，逐项补齐缺失资料。确需前序决策或工作时，用 `reopen` 回到最早需要补做的阶段。目标阶段完成后保存接续位置并停止。见[变更处理](change.md)。
