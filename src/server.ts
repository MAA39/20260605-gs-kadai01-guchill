/**
 * server.ts (Step 12)
 *
 * Express の最小 HTTP サーバー。
 * - public/ を静的配信
 * - POST /api/chat: safety precheck → (safe なら) Codex app-server で 1 turn 実行
 *
 * 127.0.0.1（localhost）のみで待ち受ける。
 * 並列 turn を避けるため、リクエストは直列化して処理する。
 */

import path from "node:path";
import express, { type Request, type Response } from "express";
import { parseBoardPostsFromText, parseBoardThreadFromText } from "./boardParser";
import { buildBoardFollowupPrompt, buildBoardPrompt } from "./boardPrompt";
import { isBoardRole, normalizeBoardTone, type BoardThread, type BoardTone } from "./boardTypes";
import { CodexAppServerClient } from "./codexAppServerClient";
import { buildPrompt, type ChatMode } from "./perspectivePrompt";
import { safetyPrecheck, SAFETY_MESSAGE } from "./safetyPrecheck";
import { createDeltaEvent, createProgressEvent, writeNdjson, type ProgressStep } from "./streamEvents";

const HOST = "127.0.0.1";
const PORT = 3000;

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "public")));

// --- Codex クライアント（プロセスは 1 つを使い回す） ----------------------

const client = new CodexAppServerClient();
let initPromise: Promise<void> | null = null;

/** initialize を 1 度だけ実行する */
function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    client.spawn();
    initPromise = client.initialize().catch((err) => {
      // 失敗したら次回再試行できるようにリセット
      initPromise = null;
      throw err;
    });
  }
  return initPromise;
}

/** turn を直列化するためのチェーン */
let chain: Promise<void> = Promise.resolve();

/** Codex に 1 turn 投げて応答テキストを返す（直列実行） */
function runCodexTurn(prompt: string): Promise<string> {
  const task = chain.then(async () => {
    await ensureInitialized();
    const threadId = await client.startThread();
    return client.runTurn(threadId, prompt);
  });
  // chain は常に解決状態に保つ（次のリクエストが前の失敗で止まらないように）
  chain = task.then(
    () => undefined,
    () => undefined
  );
  return task;
}

interface StreamTurnCallbacks {
  onInitializeStart: () => void;
  onThreadStart: () => void;
  onTurnStart: () => void;
  onDelta: (delta: string) => void;
  onCodexEvent: (event: { method: string; params?: unknown }) => void;
}

/** Codex に 1 turn 投げて応答テキストを返す（stream endpoint 用・直列実行） */
function runCodexTurnWithLifecycle(prompt: string, callbacks: StreamTurnCallbacks): Promise<string> {
  const task = chain.then(async () => {
    callbacks.onInitializeStart();
    await ensureInitialized();
    callbacks.onThreadStart();
    const threadId = await client.startThread();
    callbacks.onTurnStart();
    return client.runTurn(threadId, prompt, {
      onDelta: callbacks.onDelta,
      onCodexEvent: callbacks.onCodexEvent,
    });
  });
  chain = task.then(
    () => undefined,
    () => undefined
  );
  return task;
}

// --- ルーティング -------------------------------------------------------

interface ChatRequestBody {
  message?: unknown;
  mode?: unknown;
  title?: unknown;
  tone?: unknown;
  thread?: unknown;
}

type ExtendedChatMode = ChatMode | "board" | "board_followup";

function normalizeMode(value: unknown): ExtendedChatMode {
  if (value === "perspective") return "perspective";
  if (value === "board") return "board";
  if (value === "board_followup") return "board_followup";
  return "normal";
}

function isBoardThreadLike(value: unknown): value is BoardThread {
  if (!value || typeof value !== "object") return false;

  const thread = value as Record<string, unknown>;
  if (typeof thread.title !== "string") return false;
  const tone = normalizeBoardTone(thread.tone);
  if (!Array.isArray(thread.posts)) return false;

  const postsAreValid = thread.posts.every((post) => {
    if (!post || typeof post !== "object") return false;
    const candidate = post as Record<string, unknown>;
    return (
      typeof candidate.no === "number" &&
      typeof candidate.name === "string" &&
      isBoardRole(candidate.role) &&
      typeof candidate.body === "string"
    );
  });

  if (!postsAreValid) return false;
  thread.tone = tone;
  return true;
}

function nextPostNo(thread: BoardThread): number {
  return thread.posts.reduce((max, post) => Math.max(max, post.no), 0) + 1;
}

function latestUserPostNo(thread: BoardThread): number {
  const latest = thread.posts
    .filter((post) => post.role === "user")
    .reduce((max, post) => Math.max(max, post.no), 0);
  return latest || 1;
}

function buildPromptForMode(
  mode: ExtendedChatMode,
  message: string,
  title: string,
  tone: BoardTone,
  thread?: BoardThread
): string {
  if (mode === "board") {
    return buildBoardPrompt({ title, body: message, tone });
  }
  if (mode === "board_followup") {
    if (!thread) throw new Error("board_followup requires thread");
    return buildBoardFollowupPrompt({
      thread,
      message,
      nextNo: nextPostNo(thread),
      latestUserPostNo: latestUserPostNo(thread),
    });
  }
  return buildPrompt(mode, message);
}

app.post("/api/chat", async (req: Request, res: Response) => {
  const body = req.body as ChatRequestBody;
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const mode: ChatMode = body.mode === "perspective" ? "perspective" : "normal";

  if (!message) {
    res.status(400).json({ error: "message は必須です。" });
    return;
  }

  // 1) safety precheck（Codex を呼ぶ前に実行）
  const safety = safetyPrecheck(message);
  if (!safety.isSafe) {
    console.log(`[safety] ブロックしました: ${safety.reason}`);
    res.json({ mode, reply: SAFETY_MESSAGE, safety: true });
    return;
  }

  // 2) Codex へ
  try {
    const prompt = buildPrompt(mode, message);
    const reply = await runCodexTurn(prompt);
    res.json({ mode, reply, safety: false });
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    console.error("[chat] Codex 実行エラー:", detail);
    res.status(500).json({
      mode,
      error: "Codex の実行に失敗しました。",
      detail,
    });
  }
});

app.post("/api/chat/stream", async (req: Request, res: Response) => {
  res.status(200);
  res.setHeader("Content-Type", "application/x-ndjson; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  const body = req.body as ChatRequestBody;
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const mode = normalizeMode(body.mode);
  const tone = normalizeBoardTone(body.tone);
  const thread = isBoardThreadLike(body.thread) ? body.thread : undefined;

  const progress = (step: ProgressStep, label: string, detail?: string): void => {
    writeNdjson(res, createProgressEvent(step, label, detail));
  };

  try {
    progress("received", "相談を受け取りました", "ブラウザから /api/chat/stream に本文が届きました。");

    if (!message) {
      writeNdjson(res, { type: "error", message: "message は必須です。" });
      progress("failed", "失敗しました", "本文が空でした。");
      writeNdjson(res, { type: "done" });
      res.end();
      return;
    }

    progress(
      "safety_check",
      "安全チェック中",
      "危険度の高いキーワードが含まれていないか確認しています。"
    );
    const safety = safetyPrecheck(message);
    if (!safety.isSafe) {
      writeNdjson(res, { type: "safety", message: SAFETY_MESSAGE });
      progress("completed", "安全メッセージを表示しました", "通常のCodex回答は行いませんでした。");
      writeNdjson(res, { type: "done" });
      res.end();
      return;
    }

    progress(
      "prompt_build",
      mode === "board"
        ? "掲示板レス用プロンプトを準備中"
        : mode === "board_followup"
          ? "追加レス用プロンプトを準備中"
          : "プロンプトを準備中",
      mode === "board"
        ? "匿名掲示板風の7レスJSONを依頼する形に整えています。"
        : mode === "board_followup"
          ? "既存スレッドと追加コメントを渡して、続きのレスだけを依頼します。"
          : "選択されたモードの指示を作っています。"
    );
    const prompt = buildPromptForMode(mode, message, title || "無題", tone, thread);

    let receivedChars = 0;
    let lastDeltaProgressAt = 0;
    progress(
      "codex_initialize",
      "Codex処理の順番待ち",
      "このミニアプリは同時に1つずつCodex turnを実行します。"
    );
    const reply = await runCodexTurnWithLifecycle(prompt, {
      onInitializeStart: () => {
        progress(
          "codex_initialize",
          "Codex app-server に接続中",
          "初回は起動や設定読み込みに時間がかかることがあります。"
        );
      },
      onThreadStart: () => {
        progress("thread_start", "Codex thread を開始中", "この相談用の新しいthreadを作成しています。");
      },
      onTurnStart: () => {
        progress("turn_start", "Codex が回答を生成中", "turn/completed が返るまで待っています。");
      },
      onDelta: (delta) => {
        writeNdjson(res, createDeltaEvent(delta));
        receivedChars += delta.length;
        const now = Date.now();
        if (now - lastDeltaProgressAt > 800) {
          lastDeltaProgressAt = now;
          progress(
            "codex_delta",
            "Codex が回答を生成中",
            `${receivedChars}文字ぶんの生成を受信しています。`
          );
        }
      },
      onCodexEvent: (event) => {
        if (event.method === "error") {
          progress(
            "failed",
            "Codexからエラー通知を受信しました",
            "詳細はサーバーログを確認してください。"
          );
        }
      },
    });

    if (mode === "board") {
      progress(
        "parse_board_json",
        "掲示板レスJSONを解析中",
        "Codexの応答をスレッド表示用データに変換しています。"
      );
      const parsed = parseBoardThreadFromText(reply);
      if (parsed.ok) {
        writeNdjson(res, { type: "board_thread", thread: parsed.thread });
      } else {
        writeNdjson(res, { type: "reply", reply: parsed.fallbackText });
        writeNdjson(res, {
          type: "error",
          message: "掲示板形式の解析に失敗したため通常表示に戻しました。",
          detail: parsed.error,
        });
      }
    } else if (mode === "board_followup") {
      progress(
        "parse_board_json",
        "追加レスJSONを解析中",
        "Codexの応答を追加レス表示用データに変換しています。"
      );
      const parsed = parseBoardPostsFromText(reply);
      if (parsed.ok) {
        writeNdjson(res, { type: "board_posts", posts: parsed.posts });
      } else {
        writeNdjson(res, { type: "reply", reply: parsed.fallbackText });
        writeNdjson(res, {
          type: "error",
          message: "追加レス形式の解析に失敗したため通常表示に戻しました。",
          detail: parsed.error,
        });
      }
    } else {
      writeNdjson(res, { type: "reply", reply });
    }

    progress("completed", "完了", `mode: ${mode}`);
    writeNdjson(res, { type: "done" });
    res.end();
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    writeNdjson(res, { type: "error", message: "Codex の実行に失敗しました。", detail });
    progress("failed", "失敗しました", detail);
    writeNdjson(res, { type: "done" });
    res.end();
  }
});

app.listen(PORT, HOST, () => {
  console.log(`Guchill を起動しました: http://${HOST}:${PORT}`);
  console.log("Ctrl+C で停止します。");
});

// --- 後始末 -------------------------------------------------------------

function shutdown(): void {
  console.log("\n停止中... app-server を終了します。");
  client.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
