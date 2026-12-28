import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

import { buildSkills } from "./bundle.js";
import { PACKAGE_NAME, PACKAGE_VERSION, ROOT } from "./entries.js";
import { listFiles, readJson } from "./file-tree.js";

const REQUIRED_DIRECTORIES = ["skills", "adapters", "scripts"];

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

export function validatePackedFiles(files, root = ROOT) {
  const names = new Set(files.map((file) => file.path));
  const expectedFiles = [
    "package.json",
    "README.md",
    "scripts/flow.js",
    "scripts/install/cli.js",
    ...listFiles(path.join(root, "skills")).map((name) => `skills/${name}`),
  ];
  for (const file of expectedFiles) {
    if (!names.has(file)) {
      throw new Error(`npm 包缺少 ${file}`);
    }
  }
  for (const directory of REQUIRED_DIRECTORIES) {
    if (!files.some((file) => file.path.startsWith(`${directory}/`))) {
      throw new Error(`npm 包缺少 ${directory}/ 内容`);
    }
  }
}

export function packPackage(options = {}) {
  const root = options.root ?? ROOT;
  validatePackage(root);
  buildSkills({ root });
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
  const parsed = JSON.parse(output);
  const result = Array.isArray(parsed)
    ? parsed.length === 1 && parsed[0]
    : parsed?.[PACKAGE_NAME];
  if (!Array.isArray(result?.files)) {
    throw new Error("npm pack 未返回预期的 JSON");
  }
  validatePackedFiles(result.files, root);
  return result;
}
