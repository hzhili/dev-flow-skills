import {
  chmodSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

import {
  PACKAGE_NAME,
  PACKAGE_VERSION,
  ROOT,
  SKILL_NAMES,
  loadSkillBundle,
  validateCanonicalSkill,
  validateSkillSelection,
} from "./entries.js";
import {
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
const REFERENCE_DIRECTORIES = [
  "core",
  "stages",
  "checklists",
  "preferences",
  "agents",
];
const GENERATED_DIRECTORIES = ["references", "templates", "scripts"];
const SKIPPED_RUNTIME_SEGMENTS = new Set([
  "install",
  "test",
  "tests",
  "__tests__",
  "__pycache__",
]);

function addFile(files, relative, data, mode) {
  files.set(relative, {
    data: Buffer.isBuffer(data) ? data : Buffer.from(data, "utf8"),
    mode,
  });
}

function sourceMode(target) {
  return lstatSync(target).mode & 0o777;
}

function rewriteReferenceLinks(relative, text) {
  if (!relative.endsWith(".md")) {
    return text;
  }
  const rewritten = text.replaceAll("](../templates/", "](../../templates/");
  if (/\]\(\.\.\/templates\//.test(rewritten)) {
    throw new Error(`共享规则仍有失效的模板链接：${relative}`);
  }
  return rewritten;
}

function collectReferences(root, files) {
  for (const directory of REFERENCE_DIRECTORIES) {
    const source = path.join(root, directory);
    if (!existsSync(source)) {
      throw new Error(`缺少共享规则目录：${directory}`);
    }
    for (const relative of listFiles(source)) {
      const absolute = path.join(source, ...relative.split("/"));
      const target = `references/${directory}/${relative}`;
      const text = readFileSync(absolute, "utf8");
      addFile(
        files,
        target,
        rewriteReferenceLinks(target, text),
        sourceMode(absolute),
      );
    }
  }
}

function collectTemplates(root, files) {
  const source = path.join(root, "templates");
  if (!existsSync(source)) {
    throw new Error("缺少 templates 目录");
  }
  for (const relative of listFiles(source)) {
    const absolute = path.join(source, ...relative.split("/"));
    addFile(
      files,
      `templates/${relative}`,
      readFileSync(absolute),
      sourceMode(absolute),
    );
  }
}

function runtimeEntry(root) {
  for (const name of ["flow.js", "flow.mjs", "flow.cjs"]) {
    const target = path.join(root, "scripts", name);
    if (existsSync(target)) {
      return {
        name,
        target,
      };
    }
  }
  throw new Error("scripts 目录缺少 flow.js、flow.mjs 或 flow.cjs");
}

function renderFlowBridge(entry) {
  if (!["flow.js", "flow.cjs"].includes(entry.name)) {
    throw new Error(`无法为 ${entry.name} 生成桥接入口`);
  }
  return `#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));

function run(command, args) {
  return spawnSync(command, args, { stdio: "inherit", env: process.env });
}

function report(error) {
  if (error?.code === "ENOENT") {
    return false;
  }
  console.error(\`无法启动内置工作流：\${error?.message || "未知错误"}\`);
  process.exit(1);
}

const entry = path.join(scriptDirectory, ${JSON.stringify(entry.name)});
if (!existsSync(entry)) {
  console.error(\`缺少内置工作流入口：\${entry}\`);
  process.exit(1);
}
const result = run(process.execPath, [entry, ...process.argv.slice(2)]);
if (result.error) {
  report(result.error);
}
process.exit(result.status ?? 1);
`;
}

function collectRuntime(root, files) {
  const entry = runtimeEntry(root);
  const scriptsRoot = path.join(root, "scripts");
  const allowed = new Set([".js", ".mjs", ".cjs", ".json"]);
  for (const relative of listFiles(scriptsRoot)) {
    const segments = relative.split("/");
    if (segments.some((segment) => SKIPPED_RUNTIME_SEGMENTS.has(segment))) {
      continue;
    }
    if (!allowed.has(path.extname(relative))) {
      continue;
    }
    const absolute = path.join(scriptsRoot, ...segments);
    addFile(
      files,
      `scripts/${relative}`,
      readFileSync(absolute),
      sourceMode(absolute),
    );
  }
  if (!files.has("scripts/package.json")) {
    addFile(
      files,
      "scripts/package.json",
      `${JSON.stringify({ private: true, type: "module" }, null, 2)}\n`,
    );
  }
  if (!files.has("scripts/flow.mjs")) {
    addFile(files, "scripts/flow.mjs", renderFlowBridge(entry), 0o755);
  }
}

function createManifest(name, files) {
  const hashes = {};
  for (const relative of [...files.keys()].sort()) {
    hashes[relative] = sha256(files.get(relative).data);
  }
  return {
    format: 1,
    package: PACKAGE_NAME,
    version: PACKAGE_VERSION,
    skill: name,
    files: hashes,
  };
}

export function createSkillBundle(root, name) {
  const skill = validateCanonicalSkill(root, name);
  const files = new Map();
  addFile(files, "SKILL.md", skill.skillText, sourceMode(skill.skillPath));
  const policyPath = path.join(skill.directory, "agents", "openai.yaml");
  addFile(files, "agents/openai.yaml", skill.policy, sourceMode(policyPath));
  collectReferences(root, files);
  collectTemplates(root, files);
  collectRuntime(root, files);
  return {
    files,
    manifest: createManifest(name, files),
    name,
  };
}

function generatedFiles(directory) {
  return listFiles(directory).filter((relative) =>
    GENERATED_DIRECTORIES.some(
      (prefix) => relative === prefix || relative.startsWith(`${prefix}/`),
    ),
  );
}

function validateGeneratedFiles(directory) {
  const manifestPath = path.join(directory, MANIFEST_NAME);
  const current = generatedFiles(directory);
  if (!existsSync(manifestPath)) {
    if (current.length > 0) {
      throw new Error(`${directory} 中存在未纳管的生成文件，请先核对或清理`);
    }
    return;
  }
  const manifest = readJson(manifestPath);
  if (
    manifest.format !== 1 ||
    manifest.package !== PACKAGE_NAME ||
    manifest.version !== PACKAGE_VERSION ||
    !manifest.files ||
    typeof manifest.files !== "object"
  ) {
    throw new Error(`${manifestPath} 格式有误`);
  }
  for (const relative of current) {
    const expected = manifest.files[relative];
    if (!expected) {
      throw new Error(`生成文件未被构建清单记录，请检查 ${relative}`);
    }
    if (hashFile(path.join(directory, ...relative.split("/"))) !== expected) {
      throw new Error(`生成文件已被手改，请先合并到权威源：${relative}`);
    }
  }
}

function writeStage(stage, bundle) {
  for (const [relative, file] of bundle.files) {
    const target = path.join(stage, ...relative.split("/"));
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, file.data);
    if (file.mode && process.platform !== "win32") {
      chmodSync(target, file.mode);
    }
  }
  writeFileSync(
    path.join(stage, MANIFEST_NAME),
    serializeJson(bundle.manifest),
  );
}

function swapGeneratedDirectories(directory, stage) {
  const backup = temporarySibling(directory, "build-backup");
  mkdirSync(backup, { recursive: true });
  const backedUp = new Set();
  const installed = new Set();
  try {
    for (const name of [...GENERATED_DIRECTORIES, MANIFEST_NAME]) {
      const target = path.join(directory, name);
      const prior = path.join(backup, name);
      if (existsSync(target)) {
        renamePath(target, prior);
        backedUp.add(name);
      }
      const replacement = path.join(stage, name);
      if (existsSync(replacement)) {
        renamePath(replacement, target);
        installed.add(name);
      }
    }
    removePath(backup);
  } catch (error) {
    const rollbackErrors = [];
    for (const name of installed) {
      try {
        removePath(path.join(directory, name));
      } catch (rollbackError) {
        rollbackErrors.push(rollbackError);
      }
    }
    for (const name of backedUp) {
      const prior = path.join(backup, name);
      if (existsSync(prior)) {
        try {
          renamePath(prior, path.join(directory, name));
        } catch (rollbackError) {
          rollbackErrors.push(rollbackError);
        }
      }
    }
    try {
      removePath(backup);
    } catch (rollbackError) {
      rollbackErrors.push(rollbackError);
    }
    if (rollbackErrors.length > 0) {
      const details = rollbackErrors.map((item) => item.message).join("；");
      throw new Error(`${error.message}；构建回滚也失败：${details}`, {
        cause: error,
      });
    }
    throw error;
  }
}

function buildSkill(root, name) {
  const directory = path.join(root, "skills", name);
  const bundle = createSkillBundle(root, name);
  validateGeneratedFiles(directory);
  const stage = temporarySibling(directory, "build");
  mkdirSync(stage, { recursive: true });
  try {
    writeStage(stage, bundle);
    swapGeneratedDirectories(directory, stage);
  } finally {
    removePath(stage);
  }
}

function verifySkill(root, name) {
  const directory = path.join(root, "skills", name);
  const bundle = createSkillBundle(root, name);
  if (!existsSync(path.join(directory, MANIFEST_NAME))) {
    throw new Error(`${name} 尚未构建`);
  }
  const actual = listFiles(directory).filter(
    (relative) => relative !== MANIFEST_NAME,
  );
  const expected = [...bundle.files.keys()].sort();
  if (
    actual.length !== expected.length ||
    actual.some((value, index) => value !== expected[index])
  ) {
    throw new Error(`${name} 的构建文件集合已过期`);
  }
  for (const relative of expected) {
    if (
      hashFile(path.join(directory, ...relative.split("/"))) !==
      bundle.manifest.files[relative]
    ) {
      throw new Error(`${name}/${relative} 的构建内容已过期`);
    }
  }
  const actualManifest = readFileSync(
    path.join(directory, MANIFEST_NAME),
    "utf8",
  );
  if (actualManifest !== serializeJson(bundle.manifest)) {
    throw new Error(`${name} 的构建清单已过期`);
  }
  loadSkillBundle(root, name);
}

export function buildSkills(options = {}) {
  const root = options.root ?? ROOT;
  const names = validateSkillSelection(options.names ?? []);
  const extra = readdirSync(path.join(root, "skills"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith("dev-"))
    .map((entry) => entry.name)
    .filter((name) => !SKILL_NAMES.includes(name));
  if (extra.length > 0) {
    throw new Error(`发现未登记的 Skill 目录：${extra.join("、")}`);
  }
  if (options.check) {
    for (const name of names) {
      verifySkill(root, name);
    }
  } else {
    for (const name of names) {
      buildSkill(root, name);
    }
  }
  return names;
}
