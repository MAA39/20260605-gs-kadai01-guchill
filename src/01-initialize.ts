/**
 * 01-initialize.ts (Step 7)
 *
 * app-server を生 spawn し、`initialize` リクエストと `initialized` 通知を送って、
 * 返ってくる stdout をすべて console.log する学習用スクリプト。
 * （ここではクライアントクラスを使わず、protocol の生の往復を観察する）
 *
 *   npm run init
 */

import { spawn } from "node:child_process";

const child = spawn("codex", ["app-server"], { stdio: ["pipe", "pipe", "pipe"] });

child.stdout.on("data", (chunk: Buffer) => {
  // 受信した行をそのまま出す（複数 JSONL がまとまって来ることもある）
  process.stdout.write(chunk.toString());
});

child.stderr.on("data", (chunk: Buffer) => {
  process.stderr.write(`[stderr] ${chunk.toString()}`);
});

child.on("error", (err) => {
  console.error("spawn に失敗しました:", err);
  process.exit(1);
});

function send(obj: unknown): void {
  const line = JSON.stringify(obj) + "\n";
  console.error("[send]", line.trimEnd());
  child.stdin.write(line);
}

// initialize リクエスト（jsonrpc フィールドは付けない）
send({
  id: 1,
  method: "initialize",
  params: {
    clientInfo: {
      name: "guchill",
      title: "Guchill",
      version: "0.1.0",
    },
    capabilities: null,
  },
});

// initialize のレスポンスが返る頃合いで initialized 通知を送る
setTimeout(() => {
  send({ method: "initialized" });
}, 500);

// 数秒だけ観察して終了
setTimeout(() => {
  console.error("[done] 観察終了。app-server を停止します。");
  child.kill();
  process.exit(0);
}, 4000);
