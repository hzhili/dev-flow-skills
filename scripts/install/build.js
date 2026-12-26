#!/usr/bin/env node
import path from "node:path";
import { parseArgs } from "node:util";
import { pathToFileURL } from "node:url";

import { buildSkills } from "./bundle.js";

function parseBuildArguments(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      check: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      quiet: { type: "boolean", short: "q", default: false },
      skill: { type: "string", multiple: true, default: [] },
    },
    allowPositionals: false,
  });
  return values;
}

function printHelp() {
  console.log(`用法：node scripts/install/build.js [选项]

默认从顶层权威源重建全部 9 个自包含 Skill。

选项：
  --skill <name>  仅构建指定 Skill，可重复或使用逗号分隔
  --check         只检查构建产物是否与权威源一致
  -q, --quiet     不输出成功结果
  -h, --help      显示帮助`);
}

export async function main(argv = process.argv.slice(2)) {
  const values = parseBuildArguments(argv);
  if (values.help) {
    printHelp();
    return 0;
  }
  const names = values.skill
    .flatMap((value) => value.split(","))
    .filter(Boolean);
  const built = buildSkills({ check: values.check, names });
  if (!values.quiet) {
    const action = values.check ? "检查通过" : "构建完成";
    console.log(`${action}：${built.join("、")}`);
  }
  return 0;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  main().catch((error) => {
    console.error(`构建失败：${error.message}`);
    process.exitCode = 1;
  });
}
