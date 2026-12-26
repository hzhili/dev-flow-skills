/**
 * 核对阶段产物、审批记录和验收结论。
 */

import fs from "node:fs";
import path from "node:path";
import { GATES, STAGES, position } from "../lifecycle/model.js";
import { digest, readText } from "../utils/files.js";

const OUTPUTS = {
  discovery: ["requirements.md"],
  proposal: ["proposal.md"],
  specification: ["specs/SPEC-*.md"],
  planning: ["tasks.md"],
  implementation: ["test-report.md"],
  review: ["review.md", "acceptance.md"],
  retrospective: ["retrospective.md"],
};

export function document(filePath) {
  const text = readText(filePath).trim();
  if (!text || /\{\{[^{}\n]+\}\}/u.test(text)) {
    throw new Error(`文档为空或含模板占位符：${filePath}`);
  }
  return text;
}

export function invalidateReports(folder, change, target) {
  change.stale_reports ??= {};
  for (const stage of ["implementation", "review", "retrospective"]) {
    if (position(stage) < position(target)) continue;
    for (const name of OUTPUTS[stage]) {
      const reportPath = path.join(folder, name);
      if (fs.existsSync(reportPath)) {
        change.stale_reports[name] = digest(fs.readFileSync(reportPath));
      }
    }
  }
}

function stagePaths(folder, pattern) {
  if (!pattern.includes("*")) {
    const target = path.join(folder, pattern);
    return fs.existsSync(target) ? [target] : [];
  }
  const directory = path.join(folder, path.dirname(pattern));
  if (!fs.existsSync(directory)) return [];
  const matcher = new RegExp(
    `^${path
      .basename(pattern)
      .replace(/[.+?^${}()|[\]\\]/g, "\\$&")
      .replaceAll("*", ".*")}$`,
    "u",
  );
  return fs
    .readdirSync(directory)
    .filter((name) => matcher.test(name))
    .map((name) => path.join(directory, name))
    .filter((target) => fs.statSync(target).isFile());
}

export function validate(folder, change, target) {
  change.stale_reports ??= {};
  for (const stage of Object.keys(STAGES).slice(0, position(target))) {
    if (stage in GATES && !change.approvals?.[stage]) {
      throw new Error(`还需记录用户对${GATES[stage]}的确认依据`);
    }
    for (const pattern of OUTPUTS[stage]) {
      const paths = stagePaths(folder, pattern);
      if (!paths.length) throw new Error(`缺少阶段产物：${pattern}`);
      for (const artifact of paths) {
        const text = document(artifact);
        const name = path.basename(artifact);
        if (
          name in change.stale_reports &&
          digest(fs.readFileSync(artifact)) === change.stale_reports[name]
        ) {
          throw new Error(`返工后请复验并写入本轮证据，更新 ${name}`);
        }
        if (name === "acceptance.md") {
          const conclusions = [
            ...text.matchAll(/^\s*结论[：:]([^\n]*)/gmu),
          ].map((match) => match[1].trim());
          if (conclusions.length !== 1 || conclusions[0] !== "通过") {
            throw new Error("验收尚未通过，请先完成复验并核对唯一结论");
          }
        }
      }
    }
  }
}
