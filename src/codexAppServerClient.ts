/**
 * codexAppServerClient.ts
 *
 * `codex app-server` を child_process で起動し、stdin/stdout 越しに
 * JSON-RPC over stdio (JSONL) でやり取りする最小クライアント。
 *
 * 重要:
 * - メッセージに `jsonrpc: "2.0"` フィールドは付けない（Codex app-server 公式の shape に合わせる）。
 * - protocol の正確な型は `codex app-server generate-ts --out ./schemas` で確認した内容のうち、
 *   このハンズオンに必要な最小限だけをここに self-contained で再定義している。
 * - approval request が来ても自動 accept はしない（ログを出してエラー応答で打ち切る）。
 */

import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import * as readline from "node:readline";

// --- protocol 最小型定義（schema 抜粋） -----------------------------------

/** リクエスト/レスポンスを対応づける id */
type RequestId = number | string;

/** client → server リクエスト（id 付き） */
interface OutgoingRequest {
  id: RequestId;
  method: string;
  params?: unknown;
}

/** client → server 通知（id 無し） */
interface OutgoingNotification {
  method: string;
  params?: unknown;
}

/** server から届くメッセージ。id+result/error=レスポンス、id+method=サーバリクエスト、method のみ=通知 */
interface IncomingMessage {
  id?: RequestId;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

/** thread/start のレスポンス（必要分のみ） */
interface ThreadStartResult {
  thread: { id: string };
}

/** item/completed の item（必要分のみ）。assistant 応答は agentMessage.text に入る */
interface ThreadItemLike {
  type: string;
  text?: string;
}

interface RunTurnOptions {
  /** ストリーミング delta を受け取りたい場合のコールバック（任意） */
  onDelta?: (delta: string) => void;
  /** Codex app-server からの通知を受け取りたい場合のコールバック（任意） */
  onCodexEvent?: (event: { method: string; params?: unknown }) => void;
  /** turn 完了までの待ち時間（ms） */
  timeoutMs?: number;
}

/** 進行中の turn の状態 */
interface ActiveTurn {
  collected: string[];
  resolve: (text: string) => void;
  reject: (err: Error) => void;
  timer: NodeJS.Timeout;
  onDelta?: (delta: string) => void;
  onCodexEvent?: (event: { method: string; params?: unknown }) => void;
}

const DEFAULT_REQUEST_TIMEOUT_MS = 60_000;
const DEFAULT_TURN_TIMEOUT_MS = 180_000;

export class CodexAppServerClient {
  private child: ChildProcessWithoutNullStreams | null = null;
  private rl: readline.Interface | null = null;
  private nextId = 1;
  private initialized = false;

  /** 進行中の request id → resolver */
  private pending = new Map<
    RequestId,
    { resolve: (result: unknown) => void; reject: (err: Error) => void; timer: NodeJS.Timeout }
  >();

  /** 進行中の turn（このハンズオンでは同時に 1 つだけ） */
  private activeTurn: ActiveTurn | null = null;

  // --- プロセス起動 -------------------------------------------------------

  /** `codex app-server` を spawn し、stdout の readline と stderr ログを配線する */
  spawn(): void {
    if (this.child) return;

    const child = spawn("codex", ["app-server"], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    this.child = child;

    this.rl = readline.createInterface({ input: child.stdout });
    this.rl.on("line", (line) => this.handleLine(line));

    child.stderr.on("data", (chunk: Buffer) => {
      const text = chunk.toString().trimEnd();
      if (text) console.error("[codex stderr]", text);
    });

    child.on("exit", (code, signal) => {
      console.error(`[codex] app-server が終了しました (code=${code}, signal=${signal})`);
      this.failAll(new Error(`codex app-server exited (code=${code}, signal=${signal})`));
    });

    child.on("error", (err) => {
      console.error("[codex] spawn エラー:", err);
      this.failAll(err instanceof Error ? err : new Error(String(err)));
    });
  }

  // --- 受信ハンドリング ---------------------------------------------------

  private handleLine(line: string): void {
    const trimmed = line.trim();
    if (!trimmed) return;

    let msg: IncomingMessage;
    try {
      msg = JSON.parse(trimmed) as IncomingMessage;
    } catch {
      // JSON でない行（人間向けログ等）はそのまま流す
      console.error("[codex] 非JSON行:", trimmed);
      return;
    }

    // 1) レスポンス: id があり result または error を持つ
    if (msg.id !== undefined && (msg.result !== undefined || msg.error !== undefined)) {
      this.handleResponse(msg);
      return;
    }

    // 2) サーバリクエスト: id があり method を持つ（approval など）
    if (msg.id !== undefined && msg.method) {
      this.handleServerRequest(msg.id, msg.method, msg.params);
      return;
    }

    // 3) 通知: method のみ
    if (msg.method) {
      this.handleNotification(msg.method, msg.params);
      return;
    }

    console.error("[codex] 解釈できないメッセージ:", trimmed);
  }

  private handleResponse(msg: IncomingMessage): void {
    const entry = this.pending.get(msg.id as RequestId);
    if (!entry) {
      console.error("[codex] 未知の id へのレスポンス:", msg.id);
      return;
    }
    this.pending.delete(msg.id as RequestId);
    clearTimeout(entry.timer);
    if (msg.error) {
      entry.reject(new Error(`app-server error ${msg.error.code}: ${msg.error.message}`));
    } else {
      entry.resolve(msg.result);
    }
  }

  /**
   * サーバ起点リクエスト（approval 等）の処理。
   * MVP の方針: 自動 accept しない。ログを出し、エラー応答で打ち切る（ハングを避ける）。
   */
  private handleServerRequest(id: RequestId, method: string, _params: unknown): void {
    console.error(
      `[codex] サーバリクエスト '${method}' を受信しました。自動承認はしません（拒否で応答）。`
    );
    this.sendRaw({
      id,
      error: {
        code: -32001,
        message: "このハンズオンでは承認リクエストを自動 accept しません。",
      },
    });
  }

  private handleNotification(method: string, params: unknown): void {
    const turn = this.activeTurn;
    turn?.onCodexEvent?.({ method, params });

    switch (method) {
      case "item/agentMessage/delta": {
        const p = params as { delta?: string } | undefined;
        if (turn && typeof p?.delta === "string") {
          turn.onDelta?.(p.delta);
        }
        break;
      }
      case "item/completed": {
        const p = params as { item?: ThreadItemLike } | undefined;
        const item = p?.item;
        if (turn && item?.type === "agentMessage" && typeof item.text === "string") {
          turn.collected.push(item.text);
        }
        break;
      }
      case "turn/completed": {
        if (turn) {
          clearTimeout(turn.timer);
          this.activeTurn = null;
          turn.resolve(turn.collected.join("\n\n").trim());
        }
        break;
      }
      case "error": {
        // ErrorNotification = { error: { message, additionalDetails }, willRetry, ... }
        const p = params as
          | { error?: { message?: string; additionalDetails?: string | null } }
          | undefined;
        const message = p?.error?.message ?? "unknown";
        const details = p?.error?.additionalDetails ? ` (${p.error.additionalDetails})` : "";
        const err = new Error(`app-server notification error: ${message}${details}`);
        if (turn) {
          clearTimeout(turn.timer);
          this.activeTurn = null;
          turn.reject(err);
        } else {
          console.error("[codex]", err.message);
        }
        break;
      }
      default:
        // それ以外の通知（thread/started, turn/started, item/started, token usage 等）は無視
        break;
    }
  }

  // --- 送信 ---------------------------------------------------------------

  /** 生メッセージを 1 行 JSON として stdin へ書き込む */
  private sendRaw(obj: unknown): void {
    if (!this.child) throw new Error("app-server が起動していません（spawn を先に呼んでください）");
    this.child.stdin.write(JSON.stringify(obj) + "\n");
  }

  /** id 付きリクエストを送り、レスポンスを待つ */
  private sendRequest<T = unknown>(
    method: string,
    params?: unknown,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS
  ): Promise<T> {
    const id = this.nextId++;
    const req: OutgoingRequest = { id, method, params };
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`リクエスト '${method}' がタイムアウトしました (${timeoutMs}ms)`));
      }, timeoutMs);
      this.pending.set(id, {
        resolve: (result) => resolve(result as T),
        reject,
        timer,
      });
      this.sendRaw(req);
    });
  }

  /** id 無し通知を送る */
  private sendNotification(method: string, params?: unknown): void {
    const note: OutgoingNotification = { method, params };
    this.sendRaw(note);
  }

  // --- 高レベル API -------------------------------------------------------

  /** initialize リクエスト → initialized 通知。1 度だけ実行する */
  async initialize(): Promise<void> {
    if (this.initialized) return;
    if (!this.child) this.spawn();

    await this.sendRequest("initialize", {
      clientInfo: {
        name: "guchill",
        title: "Guchill",
        version: "0.1.0",
      },
      capabilities: null,
    });
    this.sendNotification("initialized");
    this.initialized = true;
  }

  /** thread/start を送り、thread id を返す。MVP は read-only / approval never */
  async startThread(cwd: string = process.cwd()): Promise<string> {
    const result = await this.sendRequest<ThreadStartResult>("thread/start", {
      cwd,
      approvalPolicy: "never",
      sandbox: "read-only",
    });
    return result.thread.id;
  }

  /**
   * turn/start を送り、`turn/completed` までに集まった assistant テキストを返す。
   * ストリーミング表示はしない（delta は onDelta があれば渡すだけ）。
   */
  runTurn(threadId: string, prompt: string, options: RunTurnOptions = {}): Promise<string> {
    if (this.activeTurn) {
      return Promise.reject(new Error("別の turn が進行中です（このハンズオンは同時 1 turn のみ）"));
    }
    const timeoutMs = options.timeoutMs ?? DEFAULT_TURN_TIMEOUT_MS;

    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.activeTurn = null;
        reject(new Error(`turn が ${timeoutMs}ms 以内に完了しませんでした`));
      }, timeoutMs);

      this.activeTurn = {
        collected: [],
        resolve,
        reject,
        timer,
        onDelta: options.onDelta,
        onCodexEvent: options.onCodexEvent,
      };

      // turn/start は通知で完了を受けるが、リクエスト自体のエラーも拾えるよう catch する
      this.sendRequest("turn/start", {
        threadId,
        input: [{ type: "text", text: prompt, text_elements: [] }],
        approvalPolicy: "never",
        sandboxPolicy: { type: "readOnly", networkAccess: false },
      }).catch((err: Error) => {
        if (this.activeTurn) {
          clearTimeout(this.activeTurn.timer);
          this.activeTurn = null;
          reject(err);
        }
      });
    });
  }

  // --- 後始末 -------------------------------------------------------------

  /** 全 pending / 進行中 turn を失敗させる */
  private failAll(err: Error): void {
    for (const [, entry] of this.pending) {
      clearTimeout(entry.timer);
      entry.reject(err);
    }
    this.pending.clear();
    if (this.activeTurn) {
      clearTimeout(this.activeTurn.timer);
      this.activeTurn.reject(err);
      this.activeTurn = null;
    }
  }

  /** app-server プロセスを終了する */
  close(): void {
    this.rl?.close();
    this.rl = null;
    if (this.child) {
      this.child.kill();
      this.child = null;
    }
    this.initialized = false;
  }
}
