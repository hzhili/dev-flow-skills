import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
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

const CLI_PATH = fileURLToPath(new URL("../../flow.js", import.meta.url));

describe("归档与现行文档同步", () => {
  let project;
  let root;
  let proposal;
  let spec;
  let active;
  let archived;
  let draft;

  async function flow(...args) {
    return execute(parseArgs(["--project", project, ...args]));
  }

  function archive(...args) {
    return flow("archive", "001", ...args);
  }

  async function interruptPublication() {
    const interrupted = spawnSync(
      process.execPath,
      [
        CLI_PATH,
        "--project",
        project,
        "archive",
        "001",
        "--summary",
        "完成筛选导出",
      ],
      {
        cwd: project,
        encoding: "utf8",
        env: {
          ...process.env,
          DEV_FLOW_FAIL_AFTER_WRITE: "proposals/export.md",
        },
      },
    );
    assert.notEqual(interrupted.status, 0, "模拟发布中断应返回失败");
    assert.match(interrupted.stderr, /模拟中断/u);
    assert.equal(
      readText(proposal),
      "筛选导出方案\n\n<!-- dev-flow 来源需求 001-export -->\n",
    );
    assert.throws(() => readText(spec), { code: "ENOENT" });

    const state = await flow("resume");
    assert.equal(state.status, "archiving");
    assert.equal(path.resolve(state.directory), path.resolve(archived));
    return state.rev;
  }

  beforeEach(async () => {
    project = path.resolve(
      await mkdtemp(path.join(tmpdir(), "dev-flow-archive-")),
    );
    root = path.join(project, "docs", "dev-flow");
    proposal = path.join(root, "current", "proposals", "export.md");
    spec = path.join(root, "current", "specs", "export", "scope.md");

    let state = await flow("start", "筛选导出", "--slug", "export");
    active = state.directory;
    archived = path.join(root, "archive", "001-export");
    draft = path.join(active, "publish", "proposals", "export.md");

    const files = {
      "requirements.md": "筛选导出",
      "proposal.md": "筛选导出",
      "specs/SPEC-001-filter.md": "筛选导出",
      "tasks.md": "筛选导出",
      "test-report.md": "筛选导出",
      "review.md": "筛选导出",
      "retrospective.md": "筛选导出",
    };
    for (const [name, content] of Object.entries(files)) {
      writeText(path.join(active, ...name.split("/")), content);
    }
    writeText(path.join(active, "acceptance.md"), "结论：通过");

    for (let step = 0; step < 7; step += 1) {
      const args = ["advance", "001", "--rev", String(state.rev)];
      if (["discovery", "proposal", "planning"].includes(state.stage)) {
        args.push("--approval", "用户已确认本阶段内容");
      }
      state = await flow(...args);
    }

    writeText(draft, "筛选导出方案");
    writeText(
      path.join(active, "publish", "specs", "export", "scope.md"),
      "导出筛选结果",
    );
  });

  afterEach(async () => {
    await rm(project, { recursive: true, force: true });
  });

  test("归档中断后可恢复并完成发布", async () => {
    await interruptPublication();
    assert.equal((await archive()).status, "archived");
    assert.match(readText(spec), /导出筛选结果/u);
    assert.match(
      readText(path.join(root, "index.md")),
      /archive\/001-export\/archive\.md/u,
    );
  });

  test("重复归档保留历史与后续现行文档修改", async () => {
    await archive("--summary", "完成筛选导出");
    const page = path.join(archived, "archive.md");
    const before = await readFile(page);
    writeText(spec, "后续需求已更新");

    await archive("--summary", "重复提交");

    assert.deepEqual(await readFile(page), before);
    assert.equal(readText(spec), "后续需求已更新");
  });

  test("允许指向归档后仍存在的目录链接", async () => {
    writeText(path.join(active, "proposal.md"), "[全部规格](specs/)");
    await archive("--summary", "完成筛选导出");
    assert.equal(
      (await stat(path.join(archived, "specs"))).isDirectory(),
      true,
    );
  });

  test("拒绝归档后将消失的 active 目录链接", async () => {
    writeText(
      path.join(active, "proposal.md"),
      "[规格](../../active/001-export/specs/SPEC-001-filter.md)",
    );

    await assert.rejects(
      () => archive("--summary", "完成筛选导出"),
      /本地链接缺少目标/u,
    );
    assert.equal((await stat(active)).isDirectory(), true);
  });

  test("发布草稿链接按最终归档路径校验", async () => {
    writeText(draft, "[最终方案](../../archive/001-export/proposal.md)");

    await archive("--summary", "完成筛选导出");

    assert.match(
      readText(proposal),
      /\.\.\/\.\.\/archive\/001-export\/proposal\.md/u,
    );
    assert.equal(
      (await stat(path.join(archived, "proposal.md"))).isFile(),
      true,
    );
  });

  test(
    "Windows 下拒绝现行路径大小写冲突",
    { skip: process.platform !== "win32" },
    async () => {
      writeText(
        path.join(path.dirname(proposal), "Export.md"),
        "并行需求已发布",
      );

      await assert.rejects(
        () => archive("--summary", "完成筛选导出"),
        /现行文档.*已变化/u,
      );
      assert.equal(readText(proposal), "并行需求已发布");
    },
  );

  test("归档中断后可合并发布草稿并重试", async () => {
    const revision = await interruptPublication();
    writeText(spec, "权限过滤");

    await assert.rejects(() => archive(), /现行文档.*已变化/u);
    assert.equal(readText(spec), "权限过滤");

    writeText(
      path.join(archived, "publish", "specs", "export", "scope.md"),
      "先权限过滤，后导出筛选结果",
    );
    await flow(
      "rebase",
      "001",
      "--rev",
      String(revision),
      "--reason",
      "已合并权限要求",
    );
    assert.equal((await archive()).status, "archived");
    assert.match(readText(spec), /先权限过滤，后导出筛选结果/u);
  });

  test("rebase 拒绝修改归档中的原始来源文件", async () => {
    const revision = await interruptPublication();
    writeText(path.join(archived, "proposal.md"), "变更原始方案");

    await assert.rejects(
      () =>
        flow(
          "rebase",
          "001",
          "--rev",
          String(revision),
          "--reason",
          "核对历史快照",
        ),
      /仅可合并原计划中的发布草稿/u,
    );
  });
});
