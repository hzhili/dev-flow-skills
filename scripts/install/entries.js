import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { hashFile, listFiles, readJson, toPosix } from "./file-tree.js";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

export const PACKAGE_NAME = "@hzhili/dev-flow-skills";
export const PACKAGE_VERSION = "1.0.0";

export const SKILL_NAMES = Object.freeze([
  "dev-archive",
  "dev-discovery",
  "dev-flow",
  "dev-plan",
  "dev-proposal",
  "dev-retro",
  "dev-review",
  "dev-spec",
  "dev-tdd",
]);

export const PLATFORMS = Object.freeze(["codex", "claude-code", "cursor"]);

const MANIFEST_NAME = ".dev-flow-manifest.json";

function sourceSkillDirectory(root, name) {
  return path.join(root, "skills", name);
}

function parseFrontmatter(text, name) {
  const normalized = text.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    throw new Error(`${name} 的 SKILL.md 缺少头部`);
  }
  const end = normalized.indexOf("\n---\n", 4);
  if (end < 0) {
    throw new Error(`${name} 的 SKILL.md 头部未闭合`);
  }
  const header = normalized.slice(4, end);
  const lines = header.split("\n");
  if (!lines.some((line) => line.trim() === `name: ${name}`)) {
    throw new Error(`${name} 的 SKILL.md 名称有误`);
  }
  if (!lines.some((line) => /^description:\s*\S/.test(line.trim()))) {
    throw new Error(`${name} 的 SKILL.md 缺少描述`);
  }
  if (
    !lines.some((line) =>
      /^disable-model-invocation:\s*true$/.test(line.trim()),
    )
  ) {
    throw new Error(`${name} 的 SKILL.md 未禁止隐式调用`);
  }
  return {
    body: normalized.slice(end + 5).trimStart(),
    header,
  };
}

export function validateCanonicalSkill(root, name) {
  const directory = sourceSkillDirectory(root, name);
  const skillPath = path.join(directory, "SKILL.md");
  const policyPath = path.join(directory, "agents", "openai.yaml");
  if (!existsSync(skillPath) || !existsSync(policyPath)) {
    throw new Error(`${name} 缺少 SKILL.md 或 agents/openai.yaml`);
  }
  const skillText = readFileSync(skillPath, "utf8");
  parseFrontmatter(skillText, name);
  const policy = readFileSync(policyPath, "utf8");
  if (!/^\s*allow_implicit_invocation:\s*false\s*$/m.test(policy)) {
    throw new Error(`${name} 的 agents/openai.yaml 未禁止隐式调用`);
  }
  return {
    directory,
    name,
    policy,
    skillPath,
    skillText,
  };
}

export function validateSkillSelection(selection = []) {
  if (selection.length === 0) {
    return [...SKILL_NAMES];
  }
  const requested = [...new Set(selection)];
  const unknown = requested.filter((name) => !SKILL_NAMES.includes(name));
  if (unknown.length > 0) {
    throw new Error(`未知 Skill：${unknown.join("、")}`);
  }
  return requested.sort();
}

export function defaultDirectory(platform, options = {}) {
  const env = options.env ?? process.env;
  const home = options.home ?? os.homedir();
  if (platform === "codex") {
    return path.join(env.CODEX_HOME || path.join(home, ".codex"), "skills");
  }
  if (platform === "claude-code") {
    return path.join(home, ".claude", "skills");
  }
  if (platform === "cursor") {
    return path.join(home, ".cursor", "commands");
  }
  throw new Error(`不支持的平台：${platform}`);
}

export function expandDestination(destination, options = {}) {
  const home = options.home ?? os.homedir();
  let expanded = destination;
  if (expanded === "~") {
    expanded = home;
  } else if (expanded.startsWith("~/") || expanded.startsWith("~\\")) {
    expanded = path.join(home, expanded.slice(2));
  }
  return path.resolve(expanded);
}

export function cursorEntryName(name) {
  return `${name}.md`;
}

export function loadSkillBundle(root, name) {
  validateCanonicalSkill(root, name);
  const directory = sourceSkillDirectory(root, name);
  const manifestPath = path.join(directory, MANIFEST_NAME);
  if (!existsSync(manifestPath)) {
    throw new Error(`${name} 尚未构建，请先运行 npm run build`);
  }
  const manifest = readJson(manifestPath);
  if (
    manifest.format !== 1 ||
    manifest.package !== PACKAGE_NAME ||
    manifest.version !== PACKAGE_VERSION ||
    manifest.skill !== name ||
    !manifest.files ||
    typeof manifest.files !== "object"
  ) {
    throw new Error(`${name} 的构建清单格式有误`);
  }
  const actual = listFiles(directory).filter(
    (relative) => relative !== MANIFEST_NAME,
  );
  const expected = Object.keys(manifest.files).sort();
  if (
    actual.length !== expected.length ||
    actual.some((value, index) => value !== expected[index])
  ) {
    throw new Error(`${name} 的构建产物与清单不一致，请重新运行 npm run build`);
  }
  const files = new Map();
  for (const relative of expected) {
    const target = path.join(directory, ...relative.split("/"));
    const digest = hashFile(target);
    if (digest !== manifest.files[relative]) {
      throw new Error(`${name}/${relative} 已改动，请重新运行 npm run build`);
    }
    files.set(relative, digest);
  }
  return {
    directory,
    files,
    manifest,
    manifestPath,
  };
}

export function renderCursorCommand(root, name) {
  const skill = validateCanonicalSkill(root, name);
  const { body } = parseFrontmatter(skill.skillText, name);
  const skillDirectory = toPosix(path.resolve(skill.directory));
  return `${body.trimEnd()}

本命令对应的自包含 Skill 目录为 \`${skillDirectory}\`。上文提到的 \`references/\`、\`templates/\` 与 \`scripts/\` 都相对该目录解析。仅在本命令被用户显式调用时执行。
`;
}
