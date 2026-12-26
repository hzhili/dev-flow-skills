import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import path from "node:path";

export function isPathInside(parent, child) {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return (
    relative === "" ||
    (!relative.startsWith("..") && !path.isAbsolute(relative))
  );
}

export function assertInside(parent, child) {
  if (!isPathInside(parent, child)) {
    throw new Error(`路径越出目标目录：${child}`);
  }
}

export function assertNotSymlink(target) {
  if (!existsSync(target)) {
    return;
  }
  if (lstatSync(target).isSymbolicLink()) {
    throw new Error(`目标包含链接，请检查 ${target}`);
  }
}

export function toPosix(value) {
  return value.split(path.sep).join("/");
}

export function fromPosix(value) {
  return value.split("/").join(path.sep);
}

export function listFiles(root, options = {}) {
  const files = [];
  if (!existsSync(root)) {
    return files;
  }
  const rejectSymlinks = options.rejectSymlinks ?? true;
  const visit = (directory) => {
    for (const name of readdirSync(directory).sort()) {
      const absolute = path.join(directory, name);
      const stat = lstatSync(absolute);
      if (stat.isSymbolicLink()) {
        if (rejectSymlinks) {
          throw new Error(`目录包含链接，请检查 ${absolute}`);
        }
        continue;
      }
      if (stat.isDirectory()) {
        visit(absolute);
      } else if (stat.isFile()) {
        files.push(toPosix(path.relative(root, absolute)));
      }
    }
  };
  visit(root);
  return files.sort();
}

export function sha256(data) {
  return createHash("sha256").update(data).digest("hex");
}

export function hashFile(target) {
  return sha256(readFileSync(target));
}

export function readJson(target) {
  return JSON.parse(readFileSync(target, "utf8").replace(/^\uFEFF/, ""));
}

export function serializeJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

export function atomicWrite(target, data, mode) {
  mkdirSync(path.dirname(target), { recursive: true });
  assertNotSymlink(target);
  const temporary = path.join(
    path.dirname(target),
    `.dev-flow-${process.pid}-${randomBytes(6).toString("hex")}.tmp`,
  );
  try {
    writeFileSync(temporary, data);
    if (mode !== undefined && process.platform !== "win32") {
      chmodSync(temporary, mode);
    }
    renameSync(temporary, target);
  } finally {
    rmSync(temporary, { force: true });
  }
}

export function atomicWriteJson(target, value) {
  atomicWrite(target, serializeJson(value));
}

const TRANSIENT_FILE_ERRORS = new Set([
  "EACCES",
  "EBUSY",
  "ENOTEMPTY",
  "EPERM",
]);

function sleepSync(milliseconds) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

function retryTransient(operation, attempts = 8) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      return operation();
    } catch (error) {
      const canRetry =
        TRANSIENT_FILE_ERRORS.has(error?.code) && attempt + 1 < attempts;
      if (!canRetry) {
        throw error;
      }
      sleepSync(Math.min(25 * (attempt + 1), 200));
    }
  }
  return undefined;
}

export function renamePath(source, target) {
  return retryTransient(() => renameSync(source, target));
}

export function removePath(target) {
  return retryTransient(() => rmSync(target, { recursive: true, force: true }));
}

export function temporarySibling(target, label) {
  return path.join(
    path.dirname(target),
    `.${path.basename(target)}.dev-flow-${label}-${process.pid}-${randomBytes(6).toString("hex")}`,
  );
}

export function fileMode(target) {
  return existsSync(target) ? lstatSync(target).mode & 0o777 : undefined;
}
