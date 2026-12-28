import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  execute,
  parseArgs,
} from "../../../skills/dev-flow/scripts/routes/cli.js";
import {
  readText,
  writeText,
} from "../../../skills/dev-flow/scripts/utils/files.js";

const FLOW_PATH = fileURLToPath(new URL("../../flow.js", import.meta.url));
const REPOSITORY_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

function runNpm(args, options) {
  const npmCliCandidates = [
    process.env.npm_execpath,
    path.join(
      path.dirname(process.execPath),
      "node_modules",
      "npm",
      "bin",
      "npm-cli.js",
    ),
  ].filter(Boolean);
  const npmCli = npmCliCandidates.find((candidate) => fs.existsSync(candidate));
  if (npmCli) {
    return spawnSync(process.execPath, [npmCli, ...args], options);
  }
  return spawnSync(process.platform === "win32" ? "npm.cmd" : "npm", args, {
    ...options,
    shell: process.platform === "win32",
  });
}

describe("跨进程恢复与证据失效", () => {
  let project;
  let root;

  async function flow(...args) {
    return execute(parseArgs(["--project", project, ...args]));
  }

  function runCli(...args) {
    const result = spawnSync(process.execPath, [FLOW_PATH, ...args], {
      cwd: project,
      encoding: "utf8",
    });
    assert.equal(result.status, 0, `CLI 执行失败：${result.stderr}`);
    return JSON.parse(result.stdout);
  }

  function failRename(predicate, message) {
    const original = fs.renameSync;
    let intercepted = false;
    fs.renameSync = function renameWithFault(source, target, ...rest) {
      if (!intercepted && predicate(path.resolve(String(target)))) {
        intercepted = true;
        throw Object.assign(new Error(message), { code: "EIO" });
      }
      return original.call(this, source, target, ...rest);
    };
    return () => {
      fs.renameSync = original;
      assert.equal(intercepted, true, "故障注入点未被触发");
    };
  }

  beforeEach(async () => {
    project = path.resolve(await mkdtemp(path.join(tmpdir(), "需求 恢复-")));
    root = path.join(project, "docs", "dev-flow");
  });

  afterEach(async () => {
    await rm(project, { recursive: true, force: true });
  });

  test("阶段子命令按对应阶段创建单阶段需求", () => {
    const stages = {
      discovery: "discovery",
      proposal: "proposal",
      spec: "specification",
      plan: "planning",
      tdd: "implementation",
      review: "review",
      retro: "retrospective",
    };
    for (const [command, stage] of Object.entries(stages)) {
      const started = runCli(command, "筛选导出", "--slug", command);
      assert.equal(started.stage, stage);
      assert.equal(started.mode, "single");
      assert.equal(started.title, "筛选导出");
    }
  });

  test("阶段子命令拒绝跨阶段接续，同阶段恢复原需求及待核实动作", async () => {
    await flow(
      "start",
      "筛选导出",
      "--slug",
      "export",
      "--stage",
      "specification",
    );
    await flow(
      "checkpoint",
      "001",
      "--rev",
      "1",
      "--step",
      "SPEC-002",
      "--intent",
      "写入导出权限规则",
      "--next",
      "核对导出权限范围",
    );
    const paused = await flow("pause", "001");
    await assert.rejects(() => flow("plan", "001"), /阶段|规格编写/u);
    assert.deepEqual(await flow("status", "001"), paused);

    const restored = runCli("spec", "001");
    assert.equal(restored.status, "running");
    assert.equal(restored.mode, "single");
    for (const key of ["directory", "stage", "step", "pending", "next_action"]) {
      assert.equal(restored[key], paused[key]);
    }
    assert.deepEqual(await flow("list"), [restored]);
  });

  test("未暂停时可在新进程恢复并重建派生视图", () => {
    assert.deepEqual(runCli("--project", project, "list"), []);
    assert.equal(fs.existsSync(root), false);

    const first = runCli(
      "--project",
      project,
      "start",
      "筛选导出",
      "--slug",
      "export",
    );
    const active = path.resolve(first.directory);
    runCli(
      "--project",
      project,
      "checkpoint",
      "001",
      "--rev",
      "1",
      "--step",
      "第 2 轮",
      "--intent",
      "保存用户决定",
      "--next",
      "核实已记录的筛选范围",
    );
    writeText(path.join(active, "discussion.md"), "第 2 轮，用户选择全量导出");
    fs.rmSync(path.join(root, "index.md"));
    fs.rmSync(path.join(active, "progress.md"));

    const restored = runCli("--project", project, "resume");
    assert.equal(restored.step, "第 2 轮");
    assert.equal(restored.pending, "保存用户决定");
    assert.equal(fs.existsSync(path.join(root, "index.md")), true);
    assert.match(readText(path.join(active, "progress.md")), /保存用户决定/u);

    runCli(
      "--project",
      project,
      "checkpoint",
      "001",
      "--rev",
      "2",
      "--result",
      "草稿已记录全量导出",
      "--next",
      "确认需求",
    );
    assert.equal(
      runCli("--project", project, "resume", "001").next_action,
      "确认需求",
    );
    assert.equal(runCli("--project", project, "list").length, 1);
  });

  test("状态替换与视图写入中断均保持可恢复检查点", async () => {
    await flow("start", "权限", "--slug", "access");
    const args = [
      "checkpoint",
      "001",
      "--rev",
      "1",
      "--result",
      "已确认角色",
      "--next",
      "核实权限",
    ];

    const restoreState = failRename(
      (target) => path.basename(target) === "state.json",
      "写入中断",
    );
    try {
      await assert.rejects(() => flow(...args), /写入中断/u);
    } finally {
      restoreState();
    }
    assert.equal((await flow("resume")).rev, 1);

    const restoreProgress = failRename(
      (target) => path.basename(target) === "progress.md",
      "视图中断",
    );
    try {
      await assert.rejects(() => flow(...args), /视图中断/u);
    } finally {
      restoreProgress();
    }
    assert.equal((await flow("resume")).last_result, "已确认角色");
    await assert.rejects(() => flow(...args), /检查点已更新至 2/u);
  });

  test("暂停恢复保留多任务信息并拒绝跨任务接续", async () => {
    await flow(
      "start",
      "导出",
      "--slug",
      "export",
      "--stage",
      "implementation",
      "--mode",
      "single",
    );
    await flow(
      "checkpoint",
      "001",
      "--rev",
      "1",
      "--task",
      "T-003",
      "--step",
      "GREEN",
      "--intent",
      "执行测试",
      "--next",
      "核对测试进程",
    );
    await flow("exit");
    await flow("start", "列表", "--slug", "list");

    await assert.rejects(() => flow("resume"), /请指定需求编号/u);
    const restored = await flow("resume", "001");
    assert.deepEqual(
      [restored.stage, restored.task, restored.step, restored.mode],
      ["implementation", "T-003", "GREEN", "single"],
    );

    for (const extra of [
      ["--task", "T-004"],
      ["--step", "RED"],
    ]) {
      await assert.rejects(
        () =>
          flow(
            "checkpoint",
            "001",
            "--rev",
            String(restored.rev),
            ...extra,
            "--result",
            "新任务已完成",
            "--next",
            "重构",
          ),
        /先核实并记录当前任务与子步骤/u,
      );
    }
    assert.equal((await flow("status", "001")).pending, "执行测试");
  });

  test("重开审查后必须使用本轮新证据", async () => {
    const started = await flow("start", "导出", "--slug", "export");
    const folder = started.directory;
    const files = {
      "requirements.md": "requirements.md",
      "proposal.md": "proposal.md",
      "specs/SPEC-001-filter.md": "specs/SPEC-001-filter.md",
      "tasks.md": "tasks.md",
      "test-report.md": "test-report.md",
      "review.md": "review.md",
      "acceptance.md": "结论：通过",
      "retrospective.md": "retrospective.md",
    };
    for (const [name, content] of Object.entries(files)) {
      writeText(path.join(folder, ...name.split("/")), content);
    }

    await assert.rejects(
      () => flow("advance", "001", "--rev", "1"),
      /用户对需求的确认依据/u,
    );
    for (let revision = 1; revision <= 7; revision += 1) {
      const approval = [1, 2, 4].includes(revision)
        ? ["--approval", "用户确认本版本"]
        : [];
      await flow("advance", "001", "--rev", String(revision), ...approval);
    }

    const current = await flow(
      "reopen",
      "001",
      "implementation",
      "--rev",
      "8",
      "--reason",
      "遗漏部分数据",
    );
    assert.equal(Object.hasOwn(current.approvals, "planning"), true);
    await assert.rejects(
      () => flow("advance", "001", "--rev", "9"),
      /返工后请复验并写入本轮证据/u,
    );

    writeText(path.join(folder, "test-report.md"), "修复后回归通过");
    await flow("advance", "001", "--rev", "9");
    await assert.rejects(
      () => flow("advance", "001", "--rev", "10"),
      /返工后请复验并写入本轮证据/u,
    );

    writeText(path.join(folder, "review.md"), "回归审查完成");
    writeText(path.join(folder, "acceptance.md"), "复验 23 条\n结论：通过");
    assert.equal(
      (await flow("advance", "001", "--rev", "10")).stage,
      "retrospective",
    );
  });

  test("可直接恢复旧 Python 版本写入的 snake_case 状态", async () => {
    const folder = path.join(root, "active", "001-legacy");
    const legacyState = {
      key: "001-legacy",
      title: "旧版状态恢复",
      stage: "specification",
      mode: "full",
      status: "running",
      task: "T-002",
      step: "RED",
      pending: "保存用户决定",
      last_result: "已完成方案确认",
      next_action: "核实规格范围",
      approvals: {
        discovery: "旧版用户确认",
        proposal: "旧版方案确认",
      },
      history: [
        {
          rev: 1,
          time: "2026-01-01T10:00:00+08:00",
          action: "创建",
          detail: "旧版状态恢复",
          stage: "discovery",
          task: "",
          step: "",
          next: "检查需求探索的前置条件并补齐输入",
        },
        {
          rev: 2,
          time: "2026-01-01T10:05:00+08:00",
          action: "开始",
          detail: "保存用户决定",
          stage: "specification",
          task: "T-002",
          step: "RED",
          next: "核实规格范围",
        },
      ],
      baseline: {
        "proposals/legacy.md": "old-baseline-digest",
      },
      stale_reports: {
        "test-report.md": "old-report-digest",
      },
      archive_plan: {},
    };
    writeText(
      path.join(folder, "state.json"),
      `${JSON.stringify(legacyState, null, 2)}\n`,
    );

    const restored = await flow("resume", "001");

    assert.equal(restored.key, "001-legacy");
    assert.equal(restored.rev, 2);
    assert.equal(restored.stage, "specification");
    assert.equal(restored.task, "T-002");
    assert.equal(restored.pending, "保存用户决定");
    assert.equal(restored.approvals.proposal, "旧版方案确认");
    assert.match(readText(path.join(folder, "progress.md")), /保存用户决定/u);
    assert.match(
      readText(path.join(root, "index.md")),
      /001-legacy\/progress\.md/u,
    );
  });

  test("npm 包与安装副本只保留一份公共资源，按需安装自动包含核心", async () => {
    const sandbox = await mkdtemp(path.join(tmpdir(), "dev-flow-package-"));
    const packDirectory = path.join(sandbox, "pack");
    const applicationDirectory = path.join(sandbox, "application");
    const businessProject = path.join(sandbox, "business-project");
    const installedSkills = path.join(sandbox, "installed-skills");
    for (const directory of [
      packDirectory,
      applicationDirectory,
      businessProject,
      installedSkills,
    ]) {
      fs.mkdirSync(directory, { recursive: true });
    }
    const inheritedEnvironment = Object.fromEntries(
      Object.entries(process.env).filter(
        ([name]) => !name.toLowerCase().startsWith("npm_config_"),
      ),
    );
    const npmEnvironment = {
      ...inheritedEnvironment,
      npm_config_audit: "false",
      npm_config_cache: path.join(sandbox, "npm-cache"),
      npm_config_fund: "false",
      npm_config_logs_dir: path.join(sandbox, "npm-logs"),
      npm_config_update_notifier: "false",
      npm_config_userconfig: path.join(sandbox, "npmrc"),
    };

    try {
      const packed = runNpm(
        [
          "pack",
          "--json",
          "--ignore-scripts",
          "--pack-destination",
          packDirectory,
        ],
        {
          cwd: REPOSITORY_ROOT,
          encoding: "utf8",
          env: npmEnvironment,
        },
      );
      assert.equal(packed.status, 0, `npm pack 失败：${packed.stderr}`);
      const packedResult = JSON.parse(packed.stdout);
      const metadata = Array.isArray(packedResult)
        ? packedResult[0]
        : Object.values(packedResult)[0];
      const tarball = path.join(packDirectory, metadata.filename);
      assert.equal(fs.existsSync(tarball), true);

      const installed = runNpm(
        [
          "install",
          "--prefix",
          applicationDirectory,
          "--ignore-scripts",
          "--no-audit",
          "--no-fund",
          "--offline",
          tarball,
        ],
        {
          cwd: applicationDirectory,
          encoding: "utf8",
          env: npmEnvironment,
        },
      );
      assert.equal(
        installed.status,
        0,
        `npm install 失败：${installed.stderr}`,
      );

      const packageDirectory = path.join(
        applicationDirectory,
        "node_modules",
        "@hzhili",
        "dev-flow-skills",
      );
      const installer = path.join(
        packageDirectory,
        "scripts",
        "install",
        "cli.js",
      );
      assert.equal(fs.existsSync(installer), true);

      function install(...args) {
        const result = spawnSync(
          process.execPath,
          [installer, "codex", "--dest", installedSkills, ...args],
          { cwd: sandbox, encoding: "utf8", env: npmEnvironment },
        );
        assert.equal(result.status, 0, `Skill 安装失败：${result.stderr}`);
      }

      install("--skill", "dev-spec");
      assert.deepEqual(fs.readdirSync(installedSkills).sort(), [
        "dev-flow",
        "dev-spec",
      ]);
      install();
      const skillNames = [
        "dev-archive",
        "dev-discovery",
        "dev-flow",
        "dev-plan",
        "dev-proposal",
        "dev-retro",
        "dev-review",
        "dev-spec",
        "dev-tdd",
      ];
      const packagedSkills = path.join(packageDirectory, "skills");
      for (const directory of [packagedSkills, installedSkills]) {
        assert.deepEqual(fs.readdirSync(directory).sort(), skillNames);
        for (const file of [
          "scripts/flow.mjs",
          "references/core/state.md",
          "templates/spec.md",
        ]) {
          assert.ok(fs.statSync(path.join(directory, "dev-flow", file)).isFile());
        }
        for (const name of skillNames) {
          if (name === "dev-flow") continue;
          const skill = path.join(directory, name);
          const entries = fs
            .readdirSync(skill)
            .filter((file) => file !== ".dev-flow-manifest.json");
          assert.deepEqual(entries.sort(), ["SKILL.md", "agents"]);
          assert.deepEqual(fs.readdirSync(path.join(skill, "agents")), [
            "openai.yaml",
          ]);
        }
      }

      const installedFlow = path.join(
        installedSkills,
        "dev-flow",
        "scripts",
        "flow.mjs",
      );
      assert.equal(
        fs.existsSync(path.join(path.dirname(installedFlow), "package.json")),
        true,
      );
      const started = spawnSync(
        process.execPath,
        [
          installedFlow,
          "--project",
          businessProject,
          "start",
          "独立安装验证",
          "--slug",
          "installed",
        ],
        {
          cwd: businessProject,
          encoding: "utf8",
          env: npmEnvironment,
        },
      );
      assert.equal(started.status, 0, `安装副本执行失败：${started.stderr}`);
      assert.equal(started.stderr, "");
      const startedState = JSON.parse(started.stdout);
      assert.equal(startedState.key, "001-installed");
      assert.equal(startedState.status, "running");

      const listed = spawnSync(
        process.execPath,
        [installedFlow, "--project", businessProject, "list"],
        {
          cwd: businessProject,
          encoding: "utf8",
          env: npmEnvironment,
        },
      );
      assert.equal(listed.status, 0, `安装副本列表失败：${listed.stderr}`);
      assert.equal(listed.stderr, "");
      assert.equal(JSON.parse(listed.stdout).length, 1);
    } finally {
      await rm(sandbox, { recursive: true, force: true });
    }
  });
});
