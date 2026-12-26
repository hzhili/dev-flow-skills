#!/usr/bin/env node
/**
 * 工作流命令入口。
 */

import { main } from "./routes/cli.js";

process.exitCode = await main();
