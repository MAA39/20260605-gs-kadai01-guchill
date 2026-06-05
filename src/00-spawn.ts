/**
 * 00-spawn.ts (Step 6)
 *
 * `codex app-server` が起動し、2 秒間生きていられるかだけを確認する最小スクリプト。
 * stdout / stderr はそのまま流す。2 秒生存できたら OK としてプロセスを止める。
 *
 *   npm run spawn
 */

import { spawn } from "node:child_process";

const child = spawn("codex", ["app-server"], { stdio: ["pipe", "pipe", "pipe"] });

let exitedEarly = false;

child.stdout.on("data", (chunk: Buffer) => {
  process.stdout.write(`[stdout] ${chunk.toString()}`);
});

child.stderr.on("data", (chunk: Buffer) => {
  process.stderr.write(`[stderr] ${chunk.toString()}`);
});

child.on("error", (err) => {
  console.error("spawn に失敗しました:", err);
  process.exit(1);
});

child.on("exit", (code, signal) => {
  exitedEarly = true;
  console.error(`app-server が早期終了しました (code=${code}, signal=${signal})`);
  process.exit(1);
});

console.log("codex app-server を起動しました。2 秒間の生存を確認します...");

setTimeout(() => {
  if (!exitedEarly) {
    console.log("✅ 2 秒間生存を確認しました。app-server を停止します。");
    child.kill();
    process.exit(0);
  }
}, 2000);
