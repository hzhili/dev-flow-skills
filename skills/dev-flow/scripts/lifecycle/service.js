/**
 * 串行处理项目内的状态命令，并维护派生视图。
 */

import fs from "node:fs";
import path from "node:path";
import { index, progress } from "../documents/views.js";
import { flowRoot, withProjectLock } from "../utils/files.js";
import {
  advance,
  checkpoint,
  create,
  reopen,
  restoreApproval,
} from "./actions.js";
import { record, STAGES, summary } from "./model.js";
import { load, locate, save, scan } from "./store.js";

export const READ_ONLY = Object.freeze(
  new Set(["list", "status", "history", "check"]),
);

export async function update(root, folder, change, args) {
  const command = args.command;
  if (command === "resume") {
    if (
      change.status === "paused" ||
      (args.mode && change.mode !== args.mode)
    ) {
      change.mode = args.mode || change.mode;
      change.status = "running";
      record(change, "恢复", change.next_action);
    }
    return;
  }
  if (command === "pause" || command === "exit") {
    if (change.status === "running") {
      change.status = "paused";
      record(change, "暂停", args.reason);
    }
    return;
  }
  if (
    command === "rebase" &&
    ["running", "archiving"].includes(change.status)
  ) {
    const { rebase } = await import("../archive/transaction.js");
    await rebase(root, folder, change, args.reason);
    return;
  }
  if (change.status !== "running") {
    throw new Error("请先执行 resume 恢复需求");
  }
  if (command === "checkpoint") {
    await checkpoint(change, args);
    return;
  }
  if (change.pending) {
    throw new Error("请先核实未完成的操作并用 checkpoint --result 保存结果");
  }
  if (command === "advance") {
    await advance(folder, change, args.approval);
  } else if (command === "reopen") {
    await reopen(folder, change, args.stage, args.reason);
  } else if (command === "adopt") {
    await restoreApproval(change, args.gate, args.evidence);
  }
}

export async function runLocked(root, args) {
  const folders = scan(root);
  const command = args.command;
  if (command === "list") {
    return Object.entries(folders)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([, folder]) => summary(load(folder), folder));
  }
  if (command === "start") {
    const folder = await create(root, folders, args);
    return summary(load(folder), folder);
  }

  let folder = locate(folders, args.number);
  const change = load(folder);
  if (args.expectedStage && change.stage !== args.expectedStage) {
    throw new Error(
      `当前阶段为 ${STAGES[change.stage]}，无法从 ${STAGES[args.expectedStage]} 恢复。请用 status 查看检查点。`,
    );
  }
  if (command === "history") return change.history;
  if (command === "check") {
    const { validate } = await import("../validation/documents.js");
    await validate(folder, change, change.stage);
  }
  if (READ_ONLY.has(command)) return summary(change, folder);

  if (change.status === "archived") {
    if (command === "archive" || command === "resume") {
      return summary(change, folder);
    }
    throw new Error("该需求已归档，请按新需求记录后续变更");
  }
  if (change.status === "archiving") {
    if (command === "resume") {
      progress(folder, change);
      return summary(change, folder);
    }
    if (!new Set(["archive", "rebase"]).has(command)) {
      throw new Error("归档中断，请执行 archive 继续原归档");
    }
  }
  if (
    args.rev !== undefined &&
    args.rev !== null &&
    args.rev !== change.history.length
  ) {
    throw new Error(
      `检查点已更新至 ${change.history.length}，请用 status 核对后接续`,
    );
  }

  if (command === "archive") {
    for (const other of Object.values(folders)) {
      if (other !== folder && load(other).status === "archiving") {
        throw new Error(`请先恢复未结束的归档：${path.basename(other)}`);
      }
    }
    const { archive } = await import("../archive/transaction.js");
    folder = await archive(root, folder, change, args.summary);
    return summary(change, folder);
  }

  await update(root, folder, change, args);
  save(folder, change);
  progress(folder, change);
  return summary(change, folder);
}

export async function execute(args) {
  const root = flowRoot(args.project ?? process.cwd());
  if (!fs.existsSync(root) && args.command !== "start") {
    return runLocked(root, args);
  }

  const action = async () => {
    if (
      args.command === "resume" &&
      (args.number === undefined || args.number === null)
    ) {
      index(root);
    }
    const result = await runLocked(root, args);
    if (!READ_ONLY.has(args.command)) index(root);
    return result;
  };

  if (READ_ONLY.has(args.command)) return action();
  return withProjectLock(root, action);
}
