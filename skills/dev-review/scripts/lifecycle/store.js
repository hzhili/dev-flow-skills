/**
 * 检查点读写、需求扫描及编号定位。
 */

import fs from "node:fs";
import path from "node:path";
import { STAGES, STATUS, data } from "./model.js";
import { assertNoLink, readText, writeJson } from "../utils/files.js";

const KEY_PATTERN = /^([0-9]{3,})-[a-z0-9]+(?:-[a-z0-9]+)*$/u;
const FIELDS = new Set([
  "key",
  "title",
  "stage",
  "mode",
  "status",
  "task",
  "step",
  "pending",
  "last_result",
  "next_action",
  "approvals",
  "history",
  "baseline",
  "stale_reports",
  "archive_plan",
]);

function normalizeChange(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("检查点必须是对象");
  }
  for (const name of Object.keys(value)) {
    if (!FIELDS.has(name)) throw new Error(`检查点包含未知字段：${name}`);
  }
  for (const name of ["key", "title", "stage", "mode"]) {
    if (typeof value[name] !== "string")
      throw new Error(`检查点缺少字段：${name}`);
  }

  return {
    key: value.key,
    title: value.title,
    stage: value.stage,
    mode: value.mode,
    status: value.status === undefined ? "running" : value.status,
    task: value.task === undefined ? "" : value.task,
    step: value.step === undefined ? "" : value.step,
    pending: value.pending === undefined ? "" : value.pending,
    last_result: value.last_result === undefined ? "" : value.last_result,
    next_action: value.next_action === undefined ? "" : value.next_action,
    approvals: value.approvals === undefined ? {} : value.approvals,
    history: value.history === undefined ? [] : value.history,
    baseline: value.baseline === undefined ? {} : value.baseline,
    stale_reports: value.stale_reports === undefined ? {} : value.stale_reports,
    archive_plan: value.archive_plan === undefined ? {} : value.archive_plan,
  };
}

export function load(folder) {
  const statePath = path.join(folder, "state.json");
  try {
    const parsed = JSON.parse(readText(statePath));
    const change = normalizeChange(parsed);
    const folderName = path.basename(path.resolve(folder));
    if (
      change.key !== folderName ||
      !Array.isArray(change.history) ||
      change.history.length === 0
    ) {
      throw new Error("编号或历史记录异常");
    }
    if (
      !Object.prototype.hasOwnProperty.call(STAGES, change.stage) ||
      !Object.prototype.hasOwnProperty.call(STATUS, change.status)
    ) {
      throw new Error("阶段或状态异常");
    }
    const inArchive =
      path.basename(path.dirname(path.resolve(folder))) === "archive";
    if (
      change.status !== "archiving" &&
      inArchive !== (change.status === "archived")
    ) {
      throw new Error("状态与目录不匹配");
    }
    return change;
  } catch (error) {
    throw new Error(`检查点异常，请核对 ${statePath}：${error.message}`);
  }
}

export function save(folder, change) {
  writeJson(path.join(folder, "state.json"), data(change));
}

export function scan(root) {
  const folders = {};
  for (const section of ["active", "archive"]) {
    const sectionPath = path.join(root, section);
    if (!fs.existsSync(sectionPath)) continue;
    assertNoLink(sectionPath);

    const entries = fs
      .readdirSync(sectionPath, { withFileTypes: true })
      .sort((left, right) =>
        left.name < right.name ? -1 : left.name > right.name ? 1 : 0,
      );
    for (const entry of entries) {
      const match = KEY_PATTERN.exec(entry.name);
      if (!match) continue;

      const folder = path.join(sectionPath, entry.name);
      assertNoLink(folder);
      if (!fs.statSync(folder).isDirectory()) continue;

      const number = match[1];
      if (Object.prototype.hasOwnProperty.call(folders, number)) {
        throw new Error(
          `需求编号重复：${number}，请核对 active 与 archive 目录`,
        );
      }
      folders[number] = folder;
    }
  }
  return folders;
}

export function locate(folders, number) {
  if (number !== undefined && number !== null) {
    const value = String(number);
    if (/^[0-9]+$/u.test(value)) {
      const key = value.padStart(3, "0");
      if (Object.prototype.hasOwnProperty.call(folders, key))
        return folders[key];
    }
    throw new Error(`未找到需求 ${number}，请用 list 查看编号`);
  }

  const unfinished = Object.values(folders).filter(
    (folder) => load(folder).status !== "archived",
  );
  if (unfinished.length === 0) {
    throw new Error("没有可恢复的需求，可用 list 查看历史");
  }
  if (unfinished.length > 1) {
    throw new Error(
      `请指定需求编号：${unfinished.map((folder) => path.basename(folder)).join("、")}`,
    );
  }
  return unfinished[0];
}
