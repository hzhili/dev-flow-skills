/**
 * 创建需求、保存动作、切换阶段及处理变更。
 */

import fs from "node:fs";
import path from "node:path";
import { progress } from "../documents/views.js";
import { snapshot } from "../utils/files.js";
import { GATES, STAGES, position, record } from "./model.js";
import { save } from "./store.js";

function switchStage(change, target, reason) {
  change.stage = target;
  change.task = "";
  change.step = "";
  change.next_action = `开始${STAGES[target]}`;
  record(change, "切换阶段", reason);
}

export function create(root, folders, args) {
  if (
    typeof args.slug !== "string" ||
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(args.slug)
  ) {
    throw new Error("用小写英文字母、数字和连字符指定 --slug");
  }

  const number =
    Math.max(
      0,
      ...Object.keys(folders).map((key) => Number.parseInt(key, 10)),
    ) + 1;
  const key = `${String(number).padStart(3, "0")}-${args.slug}`;
  const change = {
    key,
    title: args.title,
    stage: args.stage,
    mode: args.mode,
    status: "running",
    task: "",
    step: "",
    pending: "",
    last_result: "",
    next_action: `检查${STAGES[args.stage]}的前置条件并补齐输入`,
    approvals: {},
    history: [],
    baseline: snapshot(path.join(root, "current")),
    stale_reports: {},
    archive_plan: {},
  };
  record(change, "创建", args.title);

  const folder = path.join(root, "active", key);
  fs.mkdirSync(path.dirname(folder), { recursive: true });
  const staging = fs.mkdtempSync(path.join(path.dirname(folder), ".new-"));
  let moved = false;
  try {
    save(staging, change);
    progress(staging, change);
    fs.renameSync(staging, folder);
    moved = true;
  } finally {
    if (!moved) fs.rmSync(staging, { recursive: true, force: true });
  }
  return folder;
}

export function checkpoint(change, args) {
  if (args.intent && change.pending) {
    throw new Error("上个动作结果待核实，请先补记 --result");
  }
  if (
    change.pending &&
    ((args.task !== undefined &&
      args.task !== null &&
      args.task !== change.task) ||
      (args.step !== undefined &&
        args.step !== null &&
        args.step !== change.step))
  ) {
    throw new Error("请先核实并记录当前任务与子步骤的结果");
  }
  if (args.task !== undefined && args.task !== null) change.task = args.task;
  if (args.step !== undefined && args.step !== null) change.step = args.step;
  change.next_action = args.next_action;

  if (args.intent) {
    change.pending = args.intent;
    record(change, "开始", args.intent);
  } else {
    change.pending = "";
    change.last_result = args.result;
    record(change, "结果", args.result);
  }
}

export async function advance(folder, change, approval) {
  if (change.stage === "archive") throw new Error("请执行 archive 完成交付");
  if (approval) {
    if (!Object.prototype.hasOwnProperty.call(GATES, change.stage)) {
      throw new Error("当前阶段无需确认");
    }
    change.approvals ??= {};
    change.approvals[change.stage] = approval;
  }

  const target = Object.keys(STAGES)[position(change.stage) + 1];
  const { validate } = await import("../validation/documents.js");
  await validate(folder, change, target);
  switchStage(change, target, approval || `完成${STAGES[change.stage]}`);
}

export async function reopen(folder, change, target, reason) {
  if (position(target) >= position(change.stage)) {
    throw new Error("请选择需要修订的先前阶段");
  }

  const { invalidateReports } = await import("../validation/documents.js");
  await invalidateReports(folder, change, target);
  change.approvals ??= {};
  for (const gate of Object.keys(change.approvals)) {
    if (position(gate) >= position(target)) delete change.approvals[gate];
  }
  switchStage(change, target, reason);
}

export function restoreApproval(change, gate, evidence) {
  if (!Object.prototype.hasOwnProperty.call(GATES, gate)) {
    throw new Error(`未知确认点：${gate}`);
  }
  change.approvals ??= {};
  if (
    position(gate) >= position(change.stage) ||
    Object.prototype.hasOwnProperty.call(change.approvals, gate)
  ) {
    throw new Error("仅补录从已有文档进入时缺失的前序确认");
  }
  change.approvals[gate] = evidence;
  record(change, `补录${GATES[gate]}确认`, evidence);
}
