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

检查 dev-flow 的共享资源和八个快捷入口。

选项：
  --skill <name>  检查指定入口及核心，可重复或使用逗号分隔
  --check         兼容旧命令，默认执行相同检查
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
  const checked = buildSkills({ names });
  if (!values.quiet) {
    console.log(`检查通过：${checked.join("、")}`);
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
