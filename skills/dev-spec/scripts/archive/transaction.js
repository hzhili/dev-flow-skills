/**
 * 以独立的归档计划和目录重命名实现可重入的归档。
 */

import fs from "node:fs";
import path from "node:path";
import { checkCurrent, publication, publish } from "./publish.js";
import { progress, render } from "../documents/views.js";
import { now, record } from "../lifecycle/model.js";
import { save } from "../lifecycle/store.js";
import { readText, snapshot, writeText } from "../utils/files.js";
import { validate } from "../validation/documents.js";
import { validateLinks } from "../validation/links.js";

function sourceFiles(folder) {
  return snapshot(folder, ["state.json", "progress.md", "archive.md"]);
}

function links(names) {
  return names
    .map(
      (name) =>
        `- [${name}](${name.split("/").map(encodeURIComponent).join("/")})`,
    )
    .join("\n");
}

function sameSnapshot(left, right) {
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  return (
    leftKeys.length === rightKeys.length &&
    leftKeys.every(
      (name, index) => name === rightKeys[index] && left[name] === right[name],
    )
  );
}

export async function rebase(root, folder, change, reason) {
  if (change.stage !== "archive" || change.pending) {
    throw new Error("合并现行文档时请先核实待办动作并进入归档阶段");
  }
  publication(folder, change);
  if (change.status === "archiving") {
    const files = sourceFiles(folder);
    const previous = change.archive_plan?.files ?? {};
    const oldKeys = Object.keys(previous).sort();
    const newKeys = Object.keys(files).sort();
    const stable =
      oldKeys.length === newKeys.length &&
      oldKeys.every(
        (name, index) =>
          name === newKeys[index] &&
          (name.startsWith("publish/") || files[name] === previous[name]),
      );
    if (!stable)
      throw new Error("归档中仅可合并原计划中的发布草稿，请核查原始文件");
    change.archive_plan.files = files;
  }
  change.baseline = snapshot(path.join(root, "current"));
  record(change, "更新现行文档基准", reason);
}

export async function archive(root, folder, change, summary) {
  if (change.status === "archived") return folder;
  if (
    change.stage !== "archive" ||
    change.pending ||
    change.status === "paused"
  ) {
    throw new Error("请先恢复需求、核实待办动作并推进至归档阶段");
  }
  validate(folder, change, "archive");
  const files = sourceFiles(folder);
  const contents = publication(folder, change);
  checkCurrent(root, change, contents);
  const target = path.join(root, "archive", change.key);
  if (path.resolve(target) !== path.resolve(folder) && fs.existsSync(target)) {
    throw new Error(`已存在归档目标：${target}`);
  }
  if (change.status === "running") {
    if (!summary) throw new Error("首次归档需要 --summary 说明交付和关键决策");
    change.archive_plan = { files, summary, time: now() };
  }
  const plan = change.archive_plan;
  if (!plan || !sameSnapshot(files, plan.files)) {
    throw new Error("归档材料已变动，请核对并恢复归档计划中的文件");
  }
  const page = render("archive.md", {
    key: change.key,
    title: change.title,
    created: change.history[0].time,
    date: plan.time,
    summary: plan.summary,
    specs: links(
      Object.keys(files).filter(
        (name) => name.startsWith("specs/") && name.endsWith(".md"),
      ),
    ),
    published: links(Object.keys(contents).map((name) => `publish/${name}`)),
  });
  validateLinks(root, folder, files, page, contents);
  if (change.status === "running") {
    change.status = "archiving";
    change.next_action = "继续执行 archive，核对快照并同步现行方案与规格";
    record(change, "启动归档", plan.summary);
    save(folder, change);
  }
  await writeText(path.join(folder, "archive.md"), page);
  if (path.resolve(folder) !== path.resolve(target)) {
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await fs.promises.rename(folder, target);
  }
  if (
    !sameSnapshot(sourceFiles(target), files) ||
    readText(path.join(target, "archive.md")) !== page
  ) {
    throw new Error("归档内容与保存的计划不一致，请核对文件");
  }
  await publish(root, change, contents);
  change.status = "archived";
  change.next_action = "交付完成";
  change.last_result = plan.summary;
  record(change, "归档完成", change.key);
  progress(target, change);
  save(target, change);
  return target;
}
