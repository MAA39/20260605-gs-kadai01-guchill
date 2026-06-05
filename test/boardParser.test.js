const assert = require("node:assert/strict");
const test = require("node:test");
const { parseBoardThreadFromText } = require("../dist-test/boardParser");

const validThread = {
  title: "眠い",
  tone: "normal",
  posts: [
    { no: 1, name: "相談者", role: "user", body: "眠いです" },
    { no: 2, name: "名無しさん＠共感中", role: "empathy", body: "それはしんどいな" },
  ],
  safetyNote: null,
};

test("parseBoardThreadFromText parses plain JSON", () => {
  const result = parseBoardThreadFromText(JSON.stringify(validThread));
  assert.equal(result.ok, true);
  assert.equal(result.thread.title, "眠い");
});

test("parseBoardThreadFromText parses fenced JSON", () => {
  const result = parseBoardThreadFromText("```json\n" + JSON.stringify(validThread) + "\n```");
  assert.equal(result.ok, true);
  assert.equal(result.thread.posts.length, 2);
});

test("parseBoardThreadFromText parses JSON embedded in prose", () => {
  const result = parseBoardThreadFromText("こちらです。\n" + JSON.stringify(validThread) + "\n以上です。");
  assert.equal(result.ok, true);
  assert.equal(result.thread.tone, "normal");
});

test("parseBoardThreadFromText falls back for broken JSON", () => {
  const result = parseBoardThreadFromText("{ broken");
  assert.equal(result.ok, false);
  assert.equal(result.fallbackText, "{ broken");
  assert.match(result.error, /JSON/);
});

test("parseBoardThreadFromText falls back for invalid role", () => {
  const invalid = structuredClone(validThread);
  invalid.posts[1].role = "insult";
  const result = parseBoardThreadFromText(JSON.stringify(invalid));
  assert.equal(result.ok, false);
  assert.match(result.error, /role/);
});

test("parseBoardThreadFromText falls back for empty posts", () => {
  const invalid = { title: "x", tone: "normal", posts: [] };
  const result = parseBoardThreadFromText(JSON.stringify(invalid));
  assert.equal(result.ok, false);
  assert.match(result.error, /posts/);
});

test("parseBoardPostsFromText parses follow-up posts", () => {
  const { parseBoardPostsFromText } = require("../dist-test/boardParser");
  const result = parseBoardPostsFromText(
    JSON.stringify({
      posts: [
        { no: 9, name: "睡眠確認ニキ", role: "reality_check", body: "睡眠不足は関係ありそう。" },
        { no: 10, name: "行動提案マン", role: "action", body: "今日は寝る準備を10分早めよう。" },
      ],
    })
  );

  assert.equal(result.ok, true);
  assert.equal(result.posts.length, 2);
  assert.equal(result.posts[0].no, 9);
});

test("parseBoardPostsFromText falls back for invalid follow-up posts", () => {
  const { parseBoardPostsFromText } = require("../dist-test/boardParser");
  const text = JSON.stringify({ posts: [{ no: 9, name: "x", role: "bad", body: "x" }] });
  const result = parseBoardPostsFromText(text);

  assert.equal(result.ok, false);
  assert.equal(result.fallbackText, text);
  assert.match(result.error, /role/);
});
