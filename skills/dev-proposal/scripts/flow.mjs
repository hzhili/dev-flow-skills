#!/usr/bin/env node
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
  console.error(`无法启动内置工作流：${error?.message || "未知错误"}`);
  process.exit(1);
}

const entry = path.join(scriptDirectory, "flow.js");
if (!existsSync(entry)) {
  console.error(`缺少内置工作流入口：${entry}`);
  process.exit(1);
}
const result = run(process.execPath, [entry, ...process.argv.slice(2)]);
if (result.error) {
  report(result.error);
}
process.exit(result.status ?? 1);
