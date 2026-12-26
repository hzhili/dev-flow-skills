/**
 * 项目内文件的持久写入、快照及单写者锁。
 */

import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const UTF8_DECODER = new TextDecoder("utf-8", { fatal: true });

function missing(error) {
  return error?.code === "ENOENT" || error?.code === "ENOTDIR";
}

/**
 * 拒绝目标路径及任一已有父路径是链接，返回规范化后的绝对路径。
 */
export function assertNoLink(target) {
  const absolute = path.resolve(String(target));
  const root = path.parse(absolute).root;
  const parts = absolute.slice(root.length).split(path.sep).filter(Boolean);
  let current = root;

  for (const part of parts) {
    current = path.join(current, part);
    let stat;
    try {
      stat = fs.lstatSync(current);
    } catch (error) {
      if (missing(error)) break;
      throw error;
    }
    if (stat.isSymbolicLink()) {
      throw new Error(`路径包含链接重定向，请核对实际路径：${current}`);
    }
  }
  return absolute;
}

export function flowRoot(project) {
  const projectPath = assertNoLink(project);
  let stat;
  try {
    stat = fs.statSync(projectPath);
  } catch (error) {
    if (missing(error)) throw new Error("项目根目录必须是已有目录");
    throw error;
  }
  if (!stat.isDirectory()) throw new Error("项目根目录必须是已有目录");

  const root = path.join(projectPath, "docs", "dev-flow");
  for (const candidate of [
    root,
    path.join(root, "active"),
    path.join(root, "archive"),
    path.join(root, "current"),
    path.join(root, ".lock"),
  ]) {
    assertNoLink(candidate);
  }
  return root;
}

function readOwner(lockPath) {
  try {
    return JSON.parse(
      fs.readFileSync(path.join(lockPath, "owner.json"), "utf8"),
    );
  } catch {
    return null;
  }
}

function processIsAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error?.code === "EPERM";
  }
}

function isBusyError(error, lockPath) {
  return (
    fs.existsSync(lockPath) &&
    ["EEXIST", "ENOTEMPTY", "ENOTDIR", "EISDIR", "EPERM", "EACCES"].includes(
      error?.code,
    )
  );
}

function removeLock(lockPath) {
  fs.rmSync(lockPath, { recursive: true, force: true });
}

function inspectLock(lockPath) {
  let stat;
  try {
    stat = fs.lstatSync(lockPath);
  } catch (error) {
    if (missing(error)) return { missing: true, stale: true };
    throw error;
  }

  if (!stat.isDirectory()) {
    let owner = null;
    try {
      const raw = fs.readFileSync(lockPath, "utf8").trim();
      if (/^[0-9]+$/u.test(raw)) owner = { pid: Number(raw) };
    } catch {
      owner = null;
    }
    if (owner) return { missing: false, stale: !processIsAlive(owner.pid) };
    return { missing: false, stale: Date.now() - stat.mtimeMs >= 1000 };
  }

  const owner = readOwner(lockPath);
  if (owner) return { missing: false, stale: !processIsAlive(owner.pid) };
  return { missing: false, stale: Date.now() - stat.mtimeMs >= 1000 };
}

function acquireReclaimGuard(rootPath) {
  const guardPath = path.join(rootPath, ".lock-reclaim");
  const token = randomBytes(8).toString("hex");
  const content = `${process.pid}:${token}\n`;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const descriptor = fs.openSync(guardPath, "wx", 0o600);
      try {
        fs.writeFileSync(descriptor, content, "utf8");
      } finally {
        fs.closeSync(descriptor);
      }
      return { guardPath, content };
    } catch (error) {
      if (error?.code !== "EEXIST") throw error;
    }

    let stat;
    try {
      stat = fs.lstatSync(guardPath);
    } catch (error) {
      if (missing(error)) continue;
      throw error;
    }
    let ownerPid;
    try {
      const raw = fs.readFileSync(guardPath, "utf8").trim();
      ownerPid = Number(raw.split(":", 1)[0]);
    } catch {
      ownerPid = undefined;
    }
    const stale = ownerPid
      ? !processIsAlive(ownerPid)
      : Date.now() - stat.mtimeMs >= 1000;
    if (!stale) return null;
    fs.rmSync(guardPath, { force: true });
  }
  return null;
}

function releaseReclaimGuard(guard) {
  try {
    if (fs.readFileSync(guard.guardPath, "utf8") === guard.content) {
      fs.rmSync(guard.guardPath, { force: true });
    }
  } catch {
    // 清理辅助锁失败时保留原始锁错误。
  }
}

function recoverStaleLock(rootPath, lockPath) {
  const initial = inspectLock(lockPath);
  if (initial.missing) return true;
  if (!initial.stale) return false;

  const guard = acquireReclaimGuard(rootPath);
  if (!guard) return false;
  try {
    const current = inspectLock(lockPath);
    if (!current.missing && !current.stale) return false;
    if (!current.missing) removeLock(lockPath);
    return true;
  } finally {
    releaseReclaimGuard(guard);
  }
}

function releaseOwnedLock(lockPath, token) {
  const owner = readOwner(lockPath);
  if (owner?.token === token) removeLock(lockPath);
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * 使用完整写入元数据后再原子重命名的目录锁，避免空锁窗口。
 * 正常结束由 finally 释放；退出事件同步释放；强退后由 PID 检查清理。
 */
export async function withProjectLock(root, callback) {
  const rootPath = assertNoLink(root);
  fs.mkdirSync(rootPath, { recursive: true });
  assertNoLink(rootPath);

  const lockPath = path.join(rootPath, ".lock");
  assertNoLink(lockPath);
  const token = randomBytes(12).toString("hex");
  const staging = path.join(rootPath, `.lock-${process.pid}-${token}.tmp`);
  const owner = {
    pid: process.pid,
    token,
    time: new Date().toISOString(),
  };

  fs.mkdirSync(staging);
  try {
    fs.writeFileSync(
      path.join(staging, "owner.json"),
      `${JSON.stringify(owner)}\n`,
      "utf8",
    );
    for (;;) {
      try {
        fs.renameSync(staging, lockPath);
        break;
      } catch (error) {
        if (!isBusyError(error, lockPath)) throw error;
        recoverStaleLock(rootPath, lockPath);
        await wait(40 + Math.floor(Math.random() * 60));
      }
    }
  } catch (error) {
    fs.rmSync(staging, { recursive: true, force: true });
    throw error;
  }

  const releaseOnExit = () => releaseOwnedLock(lockPath, token);
  process.once("exit", releaseOnExit);
  try {
    return await callback();
  } finally {
    process.removeListener("exit", releaseOnExit);
    releaseOwnedLock(lockPath, token);
  }
}

/**
 * 同步读取 UTF-8 文本，拒绝链接路径，移除 BOM 并统一换行。
 */
export function readText(filePath) {
  const target = assertNoLink(filePath);
  const value = fs.readFileSync(target);
  const text = Buffer.isBuffer(value)
    ? UTF8_DECODER.decode(value)
    : String(value);
  return text.replace(/^\uFEFF/u, "").replace(/\r\n?/gu, "\n");
}

function sameBytes(filePath, data) {
  try {
    const stat = fs.lstatSync(filePath);
    if (stat.isSymbolicLink()) {
      throw new Error(`路径包含链接重定向，请核对实际路径：${filePath}`);
    }
    if (!stat.isFile()) return false;
    const actual = fs.readFileSync(filePath);
    return Buffer.isBuffer(actual)
      ? actual.equals(data)
      : Buffer.from(actual).equals(data);
  } catch (error) {
    if (missing(error)) return false;
    throw error;
  }
}

/**
 * 同目录临时文件写入并刷盘后原子替换；内容未变化时不触碰文件。
 */
export function writeText(filePath, text) {
  const target = assertNoLink(filePath);
  const data = Buffer.from(String(text), "utf8");
  if (sameBytes(target, data)) return;

  fs.mkdirSync(path.dirname(target), { recursive: true });
  assertNoLink(target);

  const tempPath = path.join(
    path.dirname(target),
    `.flow-${process.pid}-${randomBytes(8).toString("hex")}.tmp`,
  );
  let descriptor;
  try {
    descriptor = fs.openSync(tempPath, "wx", 0o600);
    fs.writeFileSync(descriptor, data);
    fs.fsyncSync(descriptor);
    fs.closeSync(descriptor);
    descriptor = undefined;
    fs.renameSync(tempPath, target);
  } finally {
    if (descriptor !== undefined) {
      try {
        fs.closeSync(descriptor);
      } catch {
        // 保留最初的写入错误。
      }
    }
    if (fs.existsSync(tempPath)) {
      try {
        fs.unlinkSync(tempPath);
      } catch {
        // 清理失败不能覆盖原子替换的结果或原始错误。
      }
    }
  }
}

export function writeJson(filePath, value) {
  writeText(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

export function digest(data) {
  const value =
    Buffer.isBuffer(data) || typeof data === "string"
      ? data
      : Buffer.from(data);
  return createHash("sha256").update(value).digest("hex");
}

/**
 * 生成相对路径到内容摘要的快照，路径分隔符统一为斜杠。
 */
export function snapshot(folder, exclude = []) {
  const folderPath = assertNoLink(folder);
  if (!fs.existsSync(folderPath)) return {};

  const stat = fs.statSync(folderPath);
  if (!stat.isDirectory()) throw new Error(`快照目录无效：${folderPath}`);

  const excluded = exclude instanceof Set ? exclude : new Set(exclude);
  const files = {};

  function visit(directory) {
    const entries = fs.readdirSync(directory, { withFileTypes: true });
    entries.sort((left, right) =>
      left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
    );
    for (const entry of entries) {
      const entryPath = path.join(directory, entry.name);
      assertNoLink(entryPath);
      if (entry.isSymbolicLink()) {
        throw new Error(`文档目录中存在链接：${entryPath}`);
      }
      if (entry.isDirectory()) {
        visit(entryPath);
        continue;
      }
      if (!entry.isFile() || /^\.flow-.*\.tmp$/u.test(entry.name)) continue;

      const name = path
        .relative(folderPath, entryPath)
        .split(path.sep)
        .join("/");
      if (!excluded.has(name)) {
        files[name] = digest(fs.readFileSync(entryPath));
      }
    }
  }

  visit(folderPath);
  return Object.fromEntries(
    Object.entries(files).sort(([left], [right]) =>
      left < right ? -1 : left > right ? 1 : 0,
    ),
  );
}
