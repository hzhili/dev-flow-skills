/**
 * 生命周期常量、检查点历史及状态展示。
 */

export const STAGES = Object.freeze({
  discovery: "需求探索",
  proposal: "方案设计",
  specification: "规格编写",
  planning: "任务拆解与文件规划",
  implementation: "SDD 与 TDD 实现",
  review: "审查与验收",
  retrospective: "复盘",
  archive: "文档归档",
});

export const GATES = Object.freeze({
  discovery: "需求",
  proposal: "方案",
  planning: "文件结构",
});

export const STATUS = Object.freeze({
  running: "进行中",
  paused: "已暂停",
  archiving: "归档中",
  archived: "已归档",
});

export function position(stage) {
  const index = Object.keys(STAGES).indexOf(stage);
  if (index < 0) throw new Error(`未知阶段：${stage}`);
  return index;
}

function pad(value, length = 2) {
  return String(value).padStart(length, "0");
}

/**
 * 返回带本地时区偏移的 ISO 时间，保留到秒。
 */
export function now() {
  const date = new Date();
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absoluteOffset = Math.abs(offsetMinutes);
  const offset = `${sign}${pad(Math.floor(absoluteOffset / 60))}:${pad(absoluteOffset % 60)}`;
  return (
    `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}${offset}`
  );
}

export function record(change, action, detail) {
  change.history ??= [];
  const revision = change.history.length + 1;
  change.history.push({
    rev: revision,
    time: now(),
    action,
    detail,
    stage: change.stage,
    task: change.task,
    step: change.step,
    next: change.next_action,
  });
  return change;
}

export function summary(change, folder) {
  const excluded = new Set([
    "history",
    "baseline",
    "archive_plan",
    "stale_reports",
  ]);
  const result = {};
  for (const [key, value] of Object.entries(change)) {
    if (!excluded.has(key)) result[key] = value;
  }

  const latest = change.history.at(-1);
  if (!latest) throw new Error("检查点缺少历史记录");
  result.rev = change.history.length;
  result.updated = latest.time;
  result.directory = String(folder);

  if (change.status === "archiving") {
    result.recovery = "归档尚未提交，继续执行 archive，复用已写入的内容。";
  } else if (change.pending) {
    result.recovery =
      "先核对 pending 的实际结果和副作用，核实后用 checkpoint --result 补记。";
  }
  return result;
}

export function data(change) {
  const value = {
    key: change.key,
    title: change.title,
    stage: change.stage,
    mode: change.mode,
    status: change.status === undefined ? "running" : change.status,
    task: change.task === undefined ? "" : change.task,
    step: change.step === undefined ? "" : change.step,
    pending: change.pending === undefined ? "" : change.pending,
    last_result: change.last_result === undefined ? "" : change.last_result,
    next_action: change.next_action === undefined ? "" : change.next_action,
    approvals: change.approvals === undefined ? {} : change.approvals,
    history: change.history === undefined ? [] : change.history,
    baseline: change.baseline === undefined ? {} : change.baseline,
    stale_reports:
      change.stale_reports === undefined ? {} : change.stale_reports,
    archive_plan: change.archive_plan === undefined ? {} : change.archive_plan,
  };
  return structuredClone(value);
}
