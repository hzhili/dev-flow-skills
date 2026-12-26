/**
 * 检查归档文档和现行文档中指向本地文件的 Markdown 行内链接。
 */

import fs from "node:fs";
import path from "node:path";
import { readText } from "../utils/files.js";

function canonical(value) {
  const resolved = path.resolve(value);
  return process.platform === "win32" ? resolved.toLowerCase() : resolved;
}

function isInside(candidate, directory) {
  const relative = path.relative(canonical(directory), canonical(candidate));
  return (
    relative === "" ||
    (!relative.startsWith("..") && !path.isAbsolute(relative))
  );
}

export function checkLinks(filePath, text, virtual = new Set(), removed) {
  const prose = text
    .replace(/^```[\s\S]*?^```[\s\S]*?$/gm, "")
    .replace(/^~~~[\s\S]*?^~~~[\s\S]*?$/gm, "")
    .replace(/`[^`\n]*`/g, "");
  const matcher = /\]\(\s*(?:<([^>]+)>|([^\s)]+))/g;
  for (const match of prose.matchAll(matcher)) {
    const raw = match[1] || match[2];
    let parsed;
    try {
      parsed = new URL(raw, "https://dev-flow.invalid/");
    } catch {
      throw new Error(`${path.basename(filePath)} 的本地链接格式无效：${raw}`);
    }
    if (
      parsed.origin !== "https://dev-flow.invalid" ||
      !parsed.pathname ||
      raw.startsWith("#")
    ) {
      continue;
    }
    if (raw.startsWith("//")) continue;
    const urlPath = raw.split(/[?#]/u, 1)[0];
    if (!urlPath || /^[a-z][a-z\d+.-]*:/iu.test(raw)) continue;
    let decoded;
    try {
      decoded = decodeURIComponent(urlPath);
    } catch {
      throw new Error(`${path.basename(filePath)} 的本地链接编码无效：${raw}`);
    }
    const target = canonical(path.resolve(path.dirname(filePath), decoded));
    const known = new Set([...virtual].map(canonical));
    if (
      (removed && isInside(target, removed)) ||
      (!known.has(target) && !fs.existsSync(target))
    ) {
      throw new Error(
        `${path.basename(filePath)} 的本地链接缺少目标：${decoded}`,
      );
    }
  }
}

export function validateLinks(root, folder, files, page, contents) {
  const target = path.join(root, "archive", path.basename(folder));
  const removed = path.join(root, "active", path.basename(folder));
  const future = new Set();
  for (const name of Object.keys(files)) future.add(path.join(target, name));
  for (const name of ["archive.md", "progress.md", "state.json"])
    future.add(path.join(target, name));
  for (const name of Object.keys(contents))
    future.add(path.join(root, "current", name));
  for (const entry of [...future]) {
    let parent = path.dirname(entry);
    while (isInside(parent, root)) {
      future.add(parent);
      const next = path.dirname(parent);
      if (next === parent) break;
      parent = next;
    }
  }
  checkLinks(path.join(target, "archive.md"), page, future, removed);
  for (const name of Object.keys(files)) {
    if (name.endsWith(".md") && !name.startsWith("publish/")) {
      checkLinks(
        path.join(target, name),
        readText(path.join(folder, name)),
        future,
        removed,
      );
    }
  }
  for (const [name, text] of Object.entries(contents)) {
    checkLinks(path.join(root, "current", name), text, future, removed);
  }
}
