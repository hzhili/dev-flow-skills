import { readdirSync } from "node:fs";
import path from "node:path";

import {
  CORE_SKILL,
  PACKAGE_NAME,
  PACKAGE_VERSION,
  ROOT,
  SKILL_NAMES,
  validateCanonicalSkill,
  validateSkillSelection,
} from "./entries.js";
import { hashFile, listFiles, readJson } from "./file-tree.js";

const ENTRY_FILES = new Set(["SKILL.md", "agents/openai.yaml"]);
const EXCLUDED_SCRIPT_DIRECTORIES = new Set(["install", "test", "tests", "__tests__"]);
const CORE_FILES = [
  "references/core/orchestrator.md",
  "references/core/state.md",
  "references/core/lifecycle.md",
  "templates/index.md",
  "templates/progress.md",
  "scripts/flow.js",
  "scripts/flow.mjs",
  "scripts/package.json",
  "scripts/routes/cli.js",
];

function isCoreResource(relative) {
  const [directory, ...parts] = relative.split("/");
  if (directory === "references" || directory === "templates") {
    return relative.endsWith(".md");
  }
  if (directory !== "scripts") return false;
  if (parts.some((part) => EXCLUDED_SCRIPT_DIRECTORIES.has(part))) {
    return false;
  }
  return (
    relative === "scripts/package.json" ||
    [".js", ".mjs"].includes(path.extname(relative))
  );
}

function checkSkill(root, name) {
  const skill = validateCanonicalSkill(root, name);
  const paths = listFiles(skill.directory);
  for (const relative of paths) {
    if (ENTRY_FILES.has(relative)) continue;
    if (name !== CORE_SKILL) {
      throw new Error(`快捷入口 ${name} 含多余文件：${relative}`);
    }
    if (!isCoreResource(relative)) {
      throw new Error(`核心目录含意外文件：${relative}`);
    }
  }
  if (name === CORE_SKILL) {
    const guides = paths.filter((relative) =>
      relative.startsWith("references/stages/"),
    );
    if (guides.length !== SKILL_NAMES.length - 1) {
      throw new Error("阶段指南数量与快捷入口数量不一致");
    }
    for (const relative of CORE_FILES) {
      if (!paths.includes(relative)) throw new Error(`核心目录缺少 ${relative}`);
    }
    const metadata = readJson(path.join(skill.directory, "scripts/package.json"));
    if (metadata.type !== "module") {
      throw new Error("核心脚本需要声明 type 为 module");
    }
  }
  return { ...skill, paths };
}

// 清单只随安装副本保存，用于升级和识别用户修改。
export function loadSkillBundle(root, name) {
  const skill = checkSkill(root, name);
  const files = new Map();
  for (const relative of skill.paths) {
    files.set(relative, hashFile(path.join(skill.directory, relative)));
  }
  const manifest = {
    format: 1,
    package: PACKAGE_NAME,
    version: PACKAGE_VERSION,
    skill: name,
    files: Object.fromEntries(files),
  };
  return { ...skill, files, manifest };
}

export function buildSkills(options = {}) {
  const root = options.root ?? ROOT;
  const names = validateSkillSelection(options.names);
  const extra = readdirSync(path.join(root, "skills"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.startsWith("dev-"))
    .map((entry) => entry.name)
    .filter((name) => !SKILL_NAMES.includes(name));
  if (extra.length > 0) {
    throw new Error(`发现未登记的 Skill 目录：${extra.join("、")}`);
  }
  for (const name of names) checkSkill(root, name);
  return names;
}
