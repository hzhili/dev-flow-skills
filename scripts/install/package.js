import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

import { buildSkills } from "./bundle.js";
import { PACKAGE_NAME, PACKAGE_VERSION, ROOT, SKILL_NAMES } from "./entries.js";
import { readJson } from "./file-tree.js";

const REQUIRED_DIRECTORIES = [
  "skills",
  "core",
  "stages",
  "templates",
  "checklists",
  "agents",
  "preferences",
  "scripts",
];

export function validatePackage(root = ROOT) {
  const metadata = readJson(path.join(root, "package.json"));
  if (
    metadata.name !== PACKAGE_NAME ||
    metadata.version !== PACKAGE_VERSION ||
    metadata.type !== "module"
  ) {
    throw new Error("package.json 的名称、版本或模块类型有误");
  }
  if (metadata.bin?.["dev-flow"] !== "./scripts/flow.js") {
    throw new Error("package.json 缺少 dev-flow bin 映射");
  }
  if (metadata.bin?.["dev-flow-install"] !== "./scripts/install/cli.js") {
    throw new Error("package.json 缺少 dev-flow-install bin 映射");
  }
  for (const directory of REQUIRED_DIRECTORIES) {
    if (!metadata.files?.includes(directory)) {
      throw new Error(`package.json files 白名单缺少 ${directory}`);
    }
  }
  for (const file of ["package.json", "README.md"]) {
    if (!metadata.files?.includes(file)) {
      throw new Error(`package.json files 白名单缺少 ${file}`);
    }
  }
}

export function validatePackedFiles(files) {
  const names = files.map((file) => file.path);
  for (const file of ["package.json", "README.md"]) {
    if (!names.includes(file)) {
      throw new Error(`npm 包缺少 ${file}`);
    }
  }
  for (const directory of REQUIRED_DIRECTORIES) {
    if (!names.some((name) => name.startsWith(`${directory}/`))) {
      throw new Error(`npm 包缺少 ${directory}/ 内容`);
    }
  }
  for (const skill of SKILL_NAMES) {
    for (const relative of [
      "SKILL.md",
      "agents/openai.yaml",
      ".dev-flow-manifest.json",
    ]) {
      const expected = `skills/${skill}/${relative}`;
      if (!names.includes(expected)) {
        throw new Error(`npm 包缺少 ${expected}`);
      }
    }
    for (const relative of ["scripts/flow.mjs", "scripts/package.json"]) {
      const expected = `skills/${skill}/${relative}`;
      if (!names.includes(expected)) {
        throw new Error(`npm 包缺少 ${expected}`);
      }
    }
    if (
      names.some((name) => name.startsWith(`skills/${skill}/scripts/install/`))
    ) {
      throw new Error(`${skill} 误包含安装脚本`);
    }
    if (
      names.some(
        (name) =>
          name.startsWith(`skills/${skill}/scripts/`) && name.endsWith(".py"),
      )
    ) {
      throw new Error(`${skill} 仍包含 Python 运行文件`);
    }
    if (
      names.some(
        (name) =>
          name.startsWith(`skills/${skill}/scripts/`) &&
          (name.includes("/tests/") ||
            name.includes("/__tests__/") ||
            name.includes("/test/")),
      )
    ) {
      throw new Error(`${skill} 误包含测试文件`);
    }
  }
}

export function packPackage(options = {}) {
  const root = options.root ?? ROOT;
  validatePackage(root);
  buildSkills({ check: true, root });
  const npmCli = path.join(
    path.dirname(process.execPath),
    "node_modules",
    "npm",
    "bin",
    "npm-cli.js",
  );
  const command = existsSync(npmCli)
    ? process.execPath
    : process.platform === "win32"
      ? "npm.cmd"
      : "npm";
  const prefix = existsSync(npmCli) ? [npmCli] : [];
  const args = [
    ...prefix,
    "pack",
    "--json",
    "--ignore-scripts",
    ...(options.write ? [] : ["--dry-run"]),
  ];
  const output = execFileSync(command, args, {
    cwd: root,
    encoding: "utf8",
    shell: !existsSync(npmCli) && process.platform === "win32",
    stdio: ["ignore", "pipe", "inherit"],
  });
  const result = JSON.parse(output);
  if (
    !Array.isArray(result) ||
    result.length !== 1 ||
    !Array.isArray(result[0].files)
  ) {
    throw new Error("npm pack 未返回预期的 JSON");
  }
  validatePackedFiles(result[0].files);
  return result[0];
}
