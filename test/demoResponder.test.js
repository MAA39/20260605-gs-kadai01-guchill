const assert = require("node:assert/strict");
const test = require("node:test");

const { createDemoBoardThread, createDemoFollowupPosts, streamDemoChat } = require("../public/demoResponder");

test("createDemoBoardThread returns a seven-post board thread", () => {
  const thread = createDemoBoardThread({
    title: "職場の相談",
    message: "上司がうるさくて困っています",
    tone: "normal",
  });

  assert.equal(thread.title, "職場の相談");
  assert.equal(thread.tone, "normal");
  assert.equal(thread.posts.length, 7);
  assert.equal(thread.posts[0].no, 1);
  assert.equal(thread.posts[0].name, "相談者");
  assert.match(thread.posts[1].name, /^名無しさん＠/);
  assert.match(thread.posts[2].body, />>1/);
});

test("createDemoFollowupPosts continues from the next number and anchors latest user post", () => {
  const posts = createDemoFollowupPosts({
    message: "追加です。締切が近いです",
    nextNo: 9,
    latestUserPostNo: 8,
  });

  assert.equal(posts.length, 4);
  assert.equal(posts[0].no, 9);
  assert.match(posts[0].name, /^名無しさん＠/);
  assert.match(posts[0].body, />>8/);
});

test("streamDemoChat emits delta and board_thread for board mode", async () => {
  const events = [];
  await streamDemoChat(
    { mode: "board", title: "眠い", message: "眠くて作業が進みません", tone: "normal" },
    (event) => events.push(event),
    { delayMs: 0 }
  );

  assert.equal(events[0].type, "progress");
  assert.ok(events.some((event) => event.type === "delta"));
  assert.ok(events.some((event) => event.type === "board_thread"));
  assert.equal(events.at(-1).type, "done");
});
