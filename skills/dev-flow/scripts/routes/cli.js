/**
 * 命令行参数解析及输出格式。
 */

import { GATES, STAGES } from "../lifecycle/model.js";
import { execute } from "../lifecycle/service.js";

export { execute };

const MODES = new Set(["full", "single"]);
const STAGE_COMMANDS = new Map([
  ["discovery", "discovery"],
  ["proposal", "proposal"],
  ["spec", "specification"],
  ["plan", "planning"],
  ["tdd", "implementation"],
  ["review", "review"],
  ["retro", "retrospective"],
]);
const STAGE_OPTIONS = new Set(["--slug"]);
const VALUE_OPTIONS = new Set([
  "--project",
  "--slug",
  "--stage",
  "--mode",
  "--reason",
  "--summary",
  "--rev",
  "--task",
  "--step",
  "--next",
  "--intent",
  "--result",
  "--approval",
  "--evidence",
  "--number",
]);

const COMMAND_OPTIONS = {
  start: new Set(["--slug", "--stage", "--mode"]),
  list: new Set(),
  status: new Set(),
  history: new Set(),
  check: new Set(),
  resume: new Set(["--mode", "--number"]),
  pause: new Set(["--reason"]),
  exit: new Set(["--reason"]),
  archive: new Set(["--summary", "--rev"]),
  checkpoint: new Set([
    "--rev",
    "--task",
    "--step",
    "--next",
    "--intent",
    "--result",
  ]),
  advance: new Set(["--rev", "--approval"]),
  reopen: new Set(["--rev", "--reason"]),
  adopt: new Set(["--rev", "--evidence"]),
  rebase: new Set(["--rev", "--reason"]),
};

const REQUIRED_NUMBER = new Set([
  "checkpoint",
  "advance",
  "reopen",
  "adopt",
  "rebase",
]);
const OPTIONAL_NUMBER = new Set([
  "status",
  "history",
  "check",
  "resume",
  "pause",
  "exit",
  "archive",
]);

const HELP = `用法：node scripts/flow.js [--project 项目目录] <命令> [参数]

命令：
  start <标题> --slug <英文标识> [--stage <阶段>] [--mode full|single]
  discovery|proposal|spec|plan|tdd|review|retro <标题> --slug <英文标识>
  discovery|proposal|spec|plan|tdd|review|retro <需求编号>
  list
  status|history|check|resume|pause|exit|archive [需求编号]
  checkpoint <编号> --rev <版本> --next <下一步> (--intent <意图> | --result <结果>)
  advance <编号> --rev <版本> [--approval <确认依据>]
  reopen <编号> <阶段> --rev <版本> --reason <原因>
  adopt <编号> <确认点> --rev <版本> --evidence <依据>
  rebase <编号> --rev <版本> --reason <原因>
`;

function requireNonempty(value, option = "内容") {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`请输入非空${option}`);
  }
  return value.trim();
}

function requireChoice(value, choices, option) {
  if (!choices.includes(value)) {
    throw new Error(`${option} 必须是：${choices.join("、")}`);
  }
  return value;
}

function requireInteger(value, option) {
  const text = String(value).trim();
  if (!/^[+-]?[0-9]+$/u.test(text)) {
    throw new Error(`${option} 必须是整数`);
  }
  const parsed = Number(text);
  if (!Number.isSafeInteger(parsed)) throw new Error(`${option} 超出整数范围`);
  return parsed;
}

function parseNumber(rawNumber, positional) {
  if (rawNumber !== undefined && positional.length > 0) {
    throw new Error("请只指定一个需求编号");
  }
  if (rawNumber !== undefined) return rawNumber;
  return positional[0];
}

function rejectExtraPositionals(command, positionals, allowed) {
  if (positionals.length > allowed) {
    throw new Error(
      `${command} 参数过多：${positionals.slice(allowed).join(" ")}`,
    );
  }
}

function validateOptions(command, optionNames, allowed) {
  for (const name of optionNames) {
    if (name === "--project") continue;
    if (!allowed.has(name)) throw new Error(`${command} 不支持参数 ${name}`);
  }
}

/**
 * 自定义解析 argv，避免把进程额外参数误当成工作流参数。
 */
export function parseArgs(argv) {
  const tokens = Array.from(argv, String);
  const options = {};
  const optionNames = new Set();
  const positionals = [];
  let command;
  let help = false;
  let afterSeparator = false;

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!afterSeparator && token === "--") {
      afterSeparator = true;
      continue;
    }
    if (!afterSeparator && (token === "--help" || token === "-h")) {
      help = true;
      continue;
    }
    if (!afterSeparator && token.startsWith("--")) {
      const equals = token.indexOf("=");
      const name = equals < 0 ? token : token.slice(0, equals);
      let value;
      if (!VALUE_OPTIONS.has(name)) throw new Error(`未知参数：${name}`);
      if (equals >= 0) {
        value = token.slice(equals + 1);
      } else {
        index += 1;
        if (index >= tokens.length) throw new Error(`参数 ${name} 缺少取值`);
        value = tokens[index];
      }
      options[name] = value;
      optionNames.add(name);
      continue;
    }
    if (!afterSeparator && token.startsWith("-") && token !== "-") {
      throw new Error(`未知参数：${token}`);
    }
    if (!command) command = token;
    else positionals.push(token);
  }

  if (help) return { help: true, command };
  if (!command) throw new Error("请指定命令，使用 --help 查看用法");
  const stage = STAGE_COMMANDS.get(command);
  const project = options["--project"] ?? process.cwd();
  if (stage) {
    validateOptions(command, optionNames, STAGE_OPTIONS);
    rejectExtraPositionals(command, positionals, 1);
    if (optionNames.has("--slug")) {
      return {
        project,
        command: "start",
        title: requireNonempty(positionals[0], "标题"),
        slug: options["--slug"],
        stage,
        mode: "single",
      };
    }
    return {
      project,
      command: "resume",
      number: requireNonempty(positionals[0], "需求编号"),
      expectedStage: stage,
      mode: "single",
    };
  }
  if (!Object.prototype.hasOwnProperty.call(COMMAND_OPTIONS, command)) {
    throw new Error(`未知命令：${command}`);
  }

  validateOptions(command, optionNames, COMMAND_OPTIONS[command]);
  const args = { project, command };
  const option = (name) => options[name];

  if (command === "list") {
    rejectExtraPositionals(command, positionals, 0);
    return args;
  }

  if (command === "start") {
    rejectExtraPositionals(command, positionals, 1);
    if (positionals.length !== 1) throw new Error("start 需要提供需求标题");
    if (option("--slug") === undefined) throw new Error("start 需要 --slug");
    args.title = requireNonempty(positionals[0], "标题");
    args.slug = option("--slug");
    args.stage = requireChoice(
      option("--stage") ?? "discovery",
      Object.keys(STAGES),
      "--stage",
    );
    args.mode = requireChoice(option("--mode") ?? "full", [...MODES], "--mode");
    return args;
  }

  if (REQUIRED_NUMBER.has(command)) {
    const extra = ["reopen", "adopt"].includes(command) ? 1 : 0;
    rejectExtraPositionals(command, positionals, extra + 1);
    if (positionals.length === 0)
      throw new Error(`${command} 需要提供需求编号`);
    args.number = positionals.shift();
    rejectExtraPositionals(command, positionals, extra);
  } else if (OPTIONAL_NUMBER.has(command)) {
    rejectExtraPositionals(command, positionals, 1);
    args.number = parseNumber(option("--number"), positionals);
  }

  if (
    ["checkpoint", "advance", "reopen", "adopt", "rebase"].includes(command)
  ) {
    if (option("--rev") === undefined) throw new Error(`${command} 需要 --rev`);
    args.rev = requireInteger(option("--rev"), "--rev");
  } else if (command === "archive" && option("--rev") !== undefined) {
    args.rev = requireInteger(option("--rev"), "--rev");
  }

  if (command === "resume" && option("--mode") !== undefined) {
    args.mode = requireChoice(option("--mode"), [...MODES], "--mode");
  }
  if (command === "pause" || command === "exit") {
    args.reason = requireNonempty(option("--reason") ?? "用户要求暂停", "原因");
  }
  if (command === "archive" && option("--summary") !== undefined) {
    args.summary = requireNonempty(option("--summary"), "归档摘要");
  }
  if (command === "checkpoint") {
    args.next_action = requireNonempty(option("--next"), "下一步");
    if (option("--task") !== undefined)
      args.task = requireNonempty(option("--task"), "任务");
    if (option("--step") !== undefined)
      args.step = requireNonempty(option("--step"), "子步骤");
    const hasIntent = option("--intent") !== undefined;
    const hasResult = option("--result") !== undefined;
    if (hasIntent === hasResult) {
      throw new Error("checkpoint 必须且只能指定 --intent 或 --result");
    }
    if (hasIntent)
      args.intent = requireNonempty(option("--intent"), "操作意图");
    if (hasResult)
      args.result = requireNonempty(option("--result"), "操作结果");
  }
  if (command === "advance" && option("--approval") !== undefined) {
    args.approval = requireNonempty(option("--approval"), "确认依据");
  }
  if (command === "reopen") {
    if (positionals.length !== 1) throw new Error("reopen 需要提供目标阶段");
    args.stage = requireChoice(positionals[0], Object.keys(STAGES), "目标阶段");
    args.reason = requireNonempty(option("--reason"), "原因");
  }
  if (command === "adopt") {
    if (positionals.length !== 1) throw new Error("adopt 需要提供确认点");
    args.gate = requireChoice(positionals[0], Object.keys(GATES), "确认点");
    args.evidence = requireNonempty(option("--evidence"), "确认依据");
  }
  if (command === "rebase") {
    args.reason = requireNonempty(option("--reason"), "原因");
  }

  return args;
}

export async function main(argv = process.argv.slice(2)) {
  try {
    const args = parseArgs(argv);
    if (args.help) {
      process.stdout.write(HELP);
      return 0;
    }
    const result = await execute(args);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return 0;
  } catch (error) {
    process.stderr.write(`工作流提示：${error?.message ?? String(error)}\n`);
    return 1;
  }
}
