/**
 * 按受影响路径发布经智能体合并的现行方案和规格。
 */

import path from "node:path";
import { digest, snapshot, writeText } from "../utils/files.js";
import { document } from "../validation/documents.js";

function pathKey(name) {
  return process.platform === "win32"
    ? path.normalize(name).toLowerCase()
    : path.normalize(name);
}

function normalizedMap(entries) {
  return new Map(
    Object.entries(entries).map(([name, checksum]) => [
      pathKey(name),
      checksum,
    ]),
  );
}

export function publication(folder, change) {
  const drafts = path.join(folder, "publish");
  const files = snapshot(drafts);
  for (const section of ["proposals/", "specs/"]) {
    if (!Object.keys(files).some((name) => name.startsWith(section))) {
      throw new Error(`请将合并后的现行文档放入 publish/${section}`);
    }
  }
  const contents = {};
  for (const name of Object.keys(files).sort()) {
    if (
      !name.endsWith(".md") ||
      !(
        name.startsWith("proposals/") ||
        name.startsWith("specs/") ||
        name === "architecture.md"
      ) ||
      name.split("/").includes("..")
    ) {
      throw new Error(`请检查现行文档目标路径：${name}`);
    }
    const text = document(path.join(drafts, ...name.split("/")));
    contents[name] = `${text}\n\n<!-- dev-flow 来源需求 ${change.key} -->\n`;
  }
  return contents;
}

export function publicationFor(folder, change) {
  return publication(folder, change);
}

export function checkCurrent(root, change, contents) {
  const actual = normalizedMap(snapshot(path.join(root, "current")));
  const baseline = normalizedMap(change.baseline ?? {});
  for (const [name, text] of Object.entries(contents)) {
    const key = pathKey(name);
    const expected = digest(text);
    if (actual.get(key) !== baseline.get(key) && actual.get(key) !== expected) {
      throw new Error(
        `现行文档 ${name} 已变化，请先核对差异并重新合并，再执行 rebase`,
      );
    }
  }
}

function maybeInterrupt(filePath, root) {
  const pattern = process.env.DEV_FLOW_FAIL_AFTER_WRITE;
  if (!pattern) return;
  const relative = path.relative(root, filePath).split(path.sep).join("/");
  if (
    relative === pattern ||
    relative.endsWith(`/${pattern}`) ||
    path.basename(filePath) === path.basename(pattern)
  ) {
    throw new Error(`模拟中断：已写入 ${relative}`);
  }
}

export async function publish(root, change, contents) {
  const { readText } = await import("../utils/files.js");
  checkCurrent(root, change, contents);
  for (const [name, text] of Object.entries(contents)) {
    const target = path.join(root, "current", ...name.split("/"));
    await writeText(target, text);
    maybeInterrupt(target, root);
  }
  for (const [name, text] of Object.entries(contents)) {
    const actual = readText(path.join(root, "current", ...name.split("/")));
    if (actual !== text) throw new Error(`现行文档校验失败：${name}`);
  }
}
