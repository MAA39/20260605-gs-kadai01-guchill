/**
 * 02-consoleTurn.ts (Step 9)
 *
 * クライアントクラスを使って 1 ターンの会話を行う console 疎通スクリプト。
 * 固定文を Codex へ送り、assistant 応答を console.log する。
 *
 *   npm run console
 */

import { CodexAppServerClient } from "./codexAppServerClient";

const FIXED_PROMPT = "このアプリの目的を一言で説明してください。";

async function main(): Promise<void> {
  const client = new CodexAppServerClient();
  try {
    client.spawn();

    console.log("[1/3] initialize ...");
    await client.initialize();

    console.log("[2/3] thread/start ...");
    const threadId = await client.startThread();
    console.log("      threadId =", threadId);

    console.log("[3/3] turn/start ...");
    console.log("      prompt =", FIXED_PROMPT);
    const reply = await client.runTurn(threadId, FIXED_PROMPT);

    console.log("\n===== assistant 応答 =====\n");
    console.log(reply);
    console.log("\n==========================\n");
  } catch (err) {
    console.error("エラー:", err instanceof Error ? err.message : err);
    process.exitCode = 1;
  } finally {
    client.close();
  }
}

void main();
