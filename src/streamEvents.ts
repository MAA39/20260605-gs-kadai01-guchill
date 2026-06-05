import type { Response } from "express";

export type ProgressStep =
  | "received"
  | "safety_check"
  | "prompt_build"
  | "codex_initialize"
  | "thread_start"
  | "turn_start"
  | "codex_delta"
  | "parse_board_json"
  | "completed"
  | "failed";

export type ChatStreamEvent =
  | { type: "progress"; step: ProgressStep; label: string; detail?: string; at: string }
  | { type: "delta"; delta: string }
  | { type: "reply"; reply: string }
  | { type: "board_thread"; thread: unknown }
  | { type: "board_posts"; posts: unknown }
  | { type: "safety"; message: string }
  | { type: "error"; message: string; detail?: string }
  | { type: "done" };

export interface ResponseLike {
  write(chunk: string): unknown;
}

export function createProgressEvent(
  step: ProgressStep,
  label: string,
  detail?: string
): ChatStreamEvent {
  return {
    type: "progress",
    step,
    label,
    detail,
    at: new Date().toISOString(),
  };
}

export function createDeltaEvent(delta: string): ChatStreamEvent {
  return { type: "delta", delta };
}

export function writeNdjson(res: ResponseLike | Response, event: ChatStreamEvent): void {
  res.write(JSON.stringify(event) + "\n");
}
