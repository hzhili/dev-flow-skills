/**
 * 从持久状态派生供人阅读的进度与索引。
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { GATES, STAGES, STATUS } from "../lifecycle/model.js";
import { load, scan } from "../lifecycle/store.js";
import { readText, writeText } from "../utils/files.js";

const TEMPLATES = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../templates",
);

export function render(name, values) {
  const template = readText(path.join(TEMPLATES, name));
  return template.replace(
    /\{([A-Za-z_][A-Za-z0-9_]*)\}/gu,
    (placeholder, key) => {
      if (!Object.prototype.hasOwnProperty.call(values, key)) {
        throw new Error(`模板缺少字段：${key}`);
      }
      return String(values[key]);
    },
  );
}

export function progress(folder, change) {
  const decisions = Object.entries(change.approvals ?? {}).map(
    ([gate, evidence]) => `- ${GATES[gate]}：${evidence}`,
  );
  const recent = change.history
    .slice(-5)
    .map((entry) => `- ${entry.time} · ${entry.action} · ${entry.detail}`);
  const text = render("progress.md", {
    title: change.title,
    key: change.key,
    rev: change.history.length,
    status: STATUS[change.status],
    stage: STAGES[change.stage],
    task: change.task || "无",
    step: change.step || "待开始",
    pending: change.pending || "无",
    result: change.last_result || "暂无",
    next_action: change.next_action,
    decisions: decisions.join("\n") || "暂无",
    recent: recent.join("\n"),
  });
  writeText(path.join(folder, "progress.md"), text);
}

export function index(root) {
  const rows = [];
  const folders = Object.entries(scan(root)).sort(([left], [right]) =>
    left < right ? -1 : left > right ? 1 : 0,
  );
  for (const [number, folder] of folders) {
    const change = load(folder);
    const title = change.title.replaceAll("|", "\\|").replaceAll("\n", " ");
    const relative = path.relative(root, folder).split(path.sep).join("/");
    const page = change.status === "archived" ? "archive.md" : "progress.md";
    rows.push(
      `| [${number}](${relative}/${page}) | ${title} | ${STATUS[change.status]} | ` +
        `${STAGES[change.stage]} | ${change.history.at(-1).time} |`,
    );
  }
  writeText(
    path.join(root, "index.md"),
    render("index.md", { rows: rows.join("\n") }),
  );
}
