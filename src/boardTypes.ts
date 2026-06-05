export const BOARD_TONES = ["normal", "soft", "spicy_safe"] as const;
export type BoardTone = (typeof BOARD_TONES)[number];

export const BOARD_ROLES = [
  "user",
  "empathy",
  "cbt",
  "reality_check",
  "action",
  "caution",
  "summary",
  "support",
  "planning",
  "system",
] as const;
export type BoardRole = (typeof BOARD_ROLES)[number];

export interface BoardPost {
  no: number;
  name: string;
  role: BoardRole;
  body: string;
}

export interface BoardThread {
  title: string;
  tone: BoardTone;
  posts: BoardPost[];
  safetyNote?: string | null;
}

export interface BoardGenerateInput {
  title: string;
  body: string;
  tone: BoardTone;
}

export interface BoardFollowupInput {
  thread: BoardThread;
  message: string;
  nextNo: number;
  latestUserPostNo: number;
}

export function isBoardTone(value: unknown): value is BoardTone {
  return typeof value === "string" && (BOARD_TONES as readonly string[]).includes(value);
}

export function isBoardRole(value: unknown): value is BoardRole {
  return typeof value === "string" && (BOARD_ROLES as readonly string[]).includes(value);
}

export function normalizeBoardTone(value: unknown): BoardTone {
  return isBoardTone(value) ? value : "normal";
}
