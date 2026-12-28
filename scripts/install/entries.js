import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { toPosix } from "./file-tree.js";

export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

export const PACKAGE_NAME = "@hzhili/dev-flow-skills";
export const PACKAGE_VERSION = "1.0.0";

export const CORE_SKILL = "dev-flow";
export const SKILL_NAMES = Object.freeze([
  CORE_SKILL,
  "dev-archive",
  "dev-discovery",
  "dev-plan",
  "dev-proposal",
  "dev-retro",
  "dev-review",
  "dev-spec",
  "dev-tdd",
]);

export const PLATFORMS = Object.freeze(["codex", "claude-code", "cursor"]);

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
  const { body } = parseFrontmatter(skillText, name);
  const policy = readFileSync(policyPath, "utf8");
  if (!/^\s*allow_implicit_invocation:\s*false\s*$/m.test(policy)) {
    throw new Error(`${name} 的 agents/openai.yaml 未禁止隐式调用`);
  }
  return {
    directory,
    name,
    body,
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
  return [CORE_SKILL, ...requested.filter((name) => name !== CORE_SKILL).sort()];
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

export function renderCursorCommand(root, skill) {
  const source = toPosix(path.resolve(skill.directory, "SKILL.md"));
  const core = toPosix(path.resolve(sourceSkillDirectory(root, CORE_SKILL)));
  return `仅在用户显式调用本命令时执行。以下说明中的入口文件为 \`${source}\`，核心目录为 \`${core}\`。请从该入口文件解析相对路径。

${skill.body.trimEnd()}
`;
}
