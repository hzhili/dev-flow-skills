# 阶段与决策

| 阶段标识 | 执行指南 | 达到什么条件后继续 |
| --- | --- | --- |
| discovery | [需求探索](../stages/01-discovery.md) | 用户确认目标、范围、验收案例 |
| proposal | [方案设计](../stages/02-proposal.md) | 用户选定技术方案与重要取舍 |
| specification | [规格编写](../stages/03-specification.md) | 行为、边界及验收标准可追溯 |
| planning | [实施规划](../stages/04-planning.md) | 用户看过规格摘要、任务和文件树并确认文件结构 |
| implementation | [测试驱动实现](../stages/05-implementation.md) | 任务与回归验证完成，有实测证据 |
| review | [审查与验收](../stages/06-review.md) | 逐项核实并通过验收 |
| retrospective | [复盘](../stages/07-retrospective.md) | 记录交付、经验和待合并的现行规则 |
| archive | [归档](../stages/08-archive.md) | 快照与现行文档均校验通过，索引指向归档 |

三个用户决策点用 `advance 003 --rev 18 --approval "第 3 轮用户确认 tasks.md 中的文件树"` 记录真实确认依据。其余阶段用 `advance 003 --rev 19`。命令按顺序核对[阶段产物](prerequisites.md)。最后一步使用 `archive` 完成交付。

`running` 涵盖执行、等待用户和意外断开。`paused` 表示用户主动暂停。`archiving` 表示已持久化归档计划，下一步继续完成同一计划。`archived` 表示快照和现行文档均已写入，后续变化建立关联需求。
