import { isBoardRole, isBoardTone, type BoardPost, type BoardThread } from "./boardTypes";

export type ParseBoardResult =
  | { ok: true; thread: BoardThread }
  | { ok: false; fallbackText: string; error: string };

export type ParseBoardPostsResult =
  | { ok: true; posts: BoardPost[] }
  | { ok: false; fallbackText: string; error: string };

function extractJsonCandidate(text: string): string {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) return fenced[1].trim();

  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    return text.slice(start, end + 1);
  }
  return text;
}

function fail(text: string, error: string): ParseBoardResult {
  return { ok: false, fallbackText: text, error };
}

function failPosts(text: string, error: string): ParseBoardPostsResult {
  return { ok: false, fallbackText: text, error };
}

function validatePost(value: unknown, index: number): BoardPost {
  if (!value || typeof value !== "object") {
    throw new Error(`posts[${index}] must be object`);
  }
  const post = value as Record<string, unknown>;
  if (typeof post.no !== "number") throw new Error(`posts[${index}].no must be number`);
  if (typeof post.name !== "string") throw new Error(`posts[${index}].name must be string`);
  if (!isBoardRole(post.role)) throw new Error(`posts[${index}].role is invalid`);
  if (typeof post.body !== "string") throw new Error(`posts[${index}].body must be string`);
  return {
    no: post.no,
    name: post.name,
    role: post.role,
    body: post.body,
  };
}

export function parseBoardThreadFromText(text: string): ParseBoardResult {
  try {
    const candidate = extractJsonCandidate(text);
    const parsed = JSON.parse(candidate) as unknown;
    if (!parsed || typeof parsed !== "object") return fail(text, "JSON root must be object");

    const obj = parsed as Record<string, unknown>;
    if (typeof obj.title !== "string") return fail(text, "title must be string");
    if (!isBoardTone(obj.tone)) return fail(text, "tone is invalid");
    if (!Array.isArray(obj.posts)) return fail(text, "posts must be array");
    if (obj.posts.length === 0) return fail(text, "posts must not be empty");

    const posts = obj.posts.map(validatePost);
    const safetyNote =
      obj.safetyNote === undefined || obj.safetyNote === null
        ? null
        : typeof obj.safetyNote === "string"
          ? obj.safetyNote
          : null;

    return {
      ok: true,
      thread: {
        title: obj.title,
        tone: obj.tone,
        posts,
        safetyNote,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return fail(text, `JSON parse failed: ${message}`);
  }
}

export function parseBoardPostsFromText(text: string): ParseBoardPostsResult {
  try {
    const candidate = extractJsonCandidate(text);
    const parsed = JSON.parse(candidate) as unknown;
    if (!parsed || typeof parsed !== "object") return failPosts(text, "JSON root must be object");

    const obj = parsed as Record<string, unknown>;
    if (!Array.isArray(obj.posts)) return failPosts(text, "posts must be array");
    if (obj.posts.length === 0) return failPosts(text, "posts must not be empty");

    return { ok: true, posts: obj.posts.map(validatePost) };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return failPosts(text, `JSON parse failed: ${message}`);
  }
}
