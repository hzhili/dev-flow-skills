#!/usr/bin/env node
import { realpathSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";

import { main as buildMain } from "./build.js";
import { PLATFORMS, SKILL_NAMES } from "./entries.js";
import { installSkills } from "./install.js";
import { packPackage } from "./package.js";

function printHelp() {
  console.log(`用法：
  dev-flow-install <codex|claude-code|cursor> [--dest <目录>] [--skill <名称>]
  dev-flow-install install <codex|claude-code|cursor> [--dest <目录>] [--skill <名称>]
  dev-flow-install build [--check] [--skill <名称>]
  dev-flow-install pack [--write]

可选 Skill：
  指定快捷入口时会自动包含核心 dev-flow。
  ${SKILL_NAMES.join("、")}`);
}

function installMain(argv) {
  const { positionals, values } = parseArgs({
    args: argv,
    options: {
      dest: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
      skill: { type: "string", multiple: true, default: [] },
    },
    allowPositionals: true,
  });
  if (values.help) {
    printHelp();
    return 0;
  }
  if (positionals.length !== 1 || !PLATFORMS.includes(positionals[0])) {
    throw new Error(`请指定一个平台：${PLATFORMS.join("、")}`);
  }
  const names = values.skill
    .flatMap((value) => value.split(","))
    .filter(Boolean);
  const result = installSkills({
    destination: values.dest,
    names,
    platform: positionals[0],
  });
  console.log(
    `${result.platform} 已就绪，更新 ${result.changes} 个入口，目录为 ${result.destination}`,
  );
  return 0;
}

function packMain(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      help: { type: "boolean", short: "h", default: false },
      write: { type: "boolean", default: false },
    },
    allowPositionals: false,
  });
  if (values.help) {
    printHelp();
    return 0;
  }
  const result = packPackage({ write: values.write });
  console.log(
    `${result.filename} 已${values.write ? "生成" : "通过校验"}，包含 ${result.files.length} 个文件`,
  );
  return 0;
}

export async function main(argv = process.argv.slice(2)) {
  if (argv.length === 0 || ["-h", "--help", "help"].includes(argv[0])) {
    printHelp();
    return 0;
  }
  const command = PLATFORMS.includes(argv[0]) ? "install" : argv[0];
  if (command === "install") {
    return installMain(PLATFORMS.includes(argv[0]) ? argv : argv.slice(1));
  }
  if (command === "build") {
    return buildMain(argv.slice(1));
  }
  if (command === "pack") {
    return packMain(argv.slice(1));
  }
  throw new Error(`未知命令：${argv[0]}`);
}

function isDirectExecution() {
  if (!process.argv[1]) {
    return false;
  }
  try {
    return (
      realpathSync(path.resolve(process.argv[1])) ===
      realpathSync(fileURLToPath(import.meta.url))
    );
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  main().then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(`命令失败：${error.message}`);
      process.exitCode = 1;
    },
  );
}
