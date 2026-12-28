import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
} from "node:fs";
import path from "node:path";

import { PACKAGE_NAME, PACKAGE_VERSION } from "./entries.js";
import {
  assertInside,
  assertNotSymlink,
  atomicWrite,
  fileMode,
  hashFile,
  listFiles,
  readJson,
  removePath,
  renamePath,
  serializeJson,
  sha256,
  temporarySibling,
} from "./file-tree.js";

const MANIFEST_NAME = ".dev-flow-manifest.json";
const LEGACY_FILES = new Set(["SKILL.md", "agents/openai.yaml"]);

function normalizedPayload(content) {
  return `${content.replace(/\r\n/g, "\n").trimEnd()}\n`;
}

function stampText(target, content) {
  const payload = normalizedPayload(content);
  const tag = `dev-flow ${sha256(Buffer.from(payload, "utf8"))}`;
  const comment =
    path.extname(target) === ".yaml" ? `# ${tag}` : `<!-- ${tag} -->`;
  return `${payload}${comment}\n`;
}

function readMarkedContent(target) {
  if (!existsSync(target)) {
    return null;
  }
  assertNotSymlink(target);
  const content = readFileSync(target, "utf8").replace(/\r\n/g, "\n");
  if (!content.endsWith("\n")) {
    throw new Error(`同名文件由用户创建或修改，请检查 ${target}`);
  }
  const withoutFinalNewline = content.slice(0, -1);
  const separator = withoutFinalNewline.lastIndexOf("\n");
  if (separator < 0) {
    throw new Error(`同名文件由用户创建或修改，请检查 ${target}`);
  }
  const payload = `${withoutFinalNewline.slice(0, separator)}\n`;
  if (content !== stampText(target, payload)) {
    throw new Error(`同名文件由用户创建或修改，请检查 ${target}`);
  }
  return {
    content,
    payload,
  };
}

export function publishMarkedFile(destination, relative, content) {
  if (path.isAbsolute(relative) || relative.split(/[\\/]/).includes("..")) {
    throw new Error(`安装路径不安全：${relative}`);
  }
  const target = path.join(destination, ...relative.split("/"));
  assertInside(destination, target);
  const previous = readMarkedContent(target);
  const update = stampText(target, content);
  if (previous?.content === update) {
    return false;
  }
  atomicWrite(target, update);
  return true;
}

function readManifest(target) {
  const manifestPath = path.join(target, MANIFEST_NAME);
  if (!existsSync(manifestPath)) {
    return null;
  }
  assertNotSymlink(manifestPath);
  const manifest = readJson(manifestPath);
  if (
    manifest.format !== 1 ||
    manifest.package !== PACKAGE_NAME ||
    manifest.version !== PACKAGE_VERSION ||
    manifest.skill !== path.basename(target) ||
    !manifest.files ||
    typeof manifest.files !== "object"
  ) {
    throw new Error(`安装清单格式有误：${manifestPath}`);
  }
  return manifest;
}

function validateExistingTarget(target, manifest) {
  if (!existsSync(target)) {
    return { manifest: null, untracked: [] };
  }
  assertNotSymlink(target);
  if (!statSync(target).isDirectory()) {
    throw new Error(`安装目标不是目录：${target}`);
  }
  const actual = listFiles(target).filter(
    (relative) => relative !== MANIFEST_NAME,
  );
  if (manifest) {
    for (const relative of actual) {
      if (
        Object.hasOwn(manifest.files, relative) &&
        hashFile(path.join(target, ...relative.split("/"))) !==
          manifest.files[relative]
      ) {
        throw new Error(
          `已安装文件被用户修改，请检查 ${path.join(target, relative)}`,
        );
      }
    }
    return {
      manifest,
      untracked: actual.filter(
        (relative) => !Object.hasOwn(manifest.files, relative),
      ),
    };
  }
  if (actual.length === 0) {
    return { manifest: null, untracked: [] };
  }
  for (const relative of actual) {
    if (!LEGACY_FILES.has(relative)) {
      throw new Error(`同名目录由用户创建或修改，请检查 ${target}`);
    }
    readMarkedContent(path.join(target, ...relative.split("/")));
  }
  return { manifest: null, untracked: [] };
}

function copySourceFile(source, target, mode) {
  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(source, target);
  if (mode !== undefined && process.platform !== "win32") {
    const effectiveMode = mode & 0o777;
    if (effectiveMode !== 0) {
      chmodSync(target, effectiveMode);
    }
  }
}

export function replaceManagedDirectory({
  sourceDirectory,
  files,
  manifest,
  target,
}) {
  mkdirSync(path.dirname(target), { recursive: true });
  const existingManifest = readManifest(target);
  const existing = validateExistingTarget(target, existingManifest);
  for (const relative of existing.untracked) {
    if (files.has(relative)) {
      throw new Error(
        `用户文件与 Skill 文件同名，请检查 ${path.join(target, ...relative.split("/"))}`,
      );
    }
  }

  const stage = temporarySibling(target, "stage");
  const backup = temporarySibling(target, "backup");
  mkdirSync(stage, { recursive: true });
  let movedExisting = false;
  try {
    for (const relative of existing.untracked) {
      const source = path.join(target, ...relative.split("/"));
      copySourceFile(
        source,
        path.join(stage, ...relative.split("/")),
        fileMode(source),
      );
    }
    for (const relative of [...files.keys()].sort()) {
      const source = path.join(sourceDirectory, ...relative.split("/"));
      copySourceFile(
        source,
        path.join(stage, ...relative.split("/")),
        fileMode(source),
      );
    }
    atomicWrite(path.join(stage, MANIFEST_NAME), serializeJson(manifest));

    if (existsSync(target)) {
      renamePath(target, backup);
      movedExisting = true;
    }
    renamePath(stage, target);
    removePath(backup);
    return true;
  } catch (error) {
    removePath(stage);
    if (movedExisting && existsSync(backup) && !existsSync(target)) {
      renamePath(backup, target);
    }
    throw error;
  }
}

export function readManagedManifest(target) {
  return readManifest(target);
}

export function isManagedDirectoryCurrent(target, files, manifest) {
  if (!existsSync(target)) {
    return false;
  }
  const current = readManifest(target);
  if (!current || serializeJson(current) !== serializeJson(manifest)) {
    return false;
  }
  const currentPaths = Object.keys(current.files).sort();
  const expectedPaths = [...files.keys()].sort();
  if (
    currentPaths.length !== expectedPaths.length ||
    currentPaths.some((value, index) => value !== expectedPaths[index])
  ) {
    return false;
  }
  const actual = listFiles(target).filter(
    (relative) => relative !== MANIFEST_NAME,
  );
  return currentPaths.every(
    (relative) =>
      actual.includes(relative) &&
      hashFile(path.join(target, ...relative.split("/"))) ===
        files.get(relative),
  );
}
