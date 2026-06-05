const assert = require("node:assert/strict");
const test = require("node:test");
const { buildBoardPrompt } = require("../dist-test/boardPrompt");

test("buildBoardPrompt requests strict JSON and seven posts", () => {
  const prompt = buildBoardPrompt({
    title: "最近やる気が出ない",
    body: "仕事も趣味も手につかない",
    tone: "normal",
  });

  assert.match(prompt, /JSONだけ/);
  assert.match(prompt, /postsは必ず7件/);
  assert.match(prompt, /noは1から7/);
});

test("buildBoardPrompt includes safety and tone constraints", () => {
  const prompt = buildBoardPrompt({
    title: "眠い",
    body: "若干眠くて困っています",
    tone: "spicy_safe",
  });

  assert.match(prompt, /spicy_safe/);
  assert.match(prompt, /罵倒/);
  assert.match(prompt, /煽り/);
  assert.match(prompt, /診断/);
  assert.match(prompt, /薬/);
  assert.match(prompt, /今日できる小さい一歩/);
});

test("buildBoardPrompt requests nanashi names and occasional reply anchors", () => {
  const prompt = buildBoardPrompt({
    title: "眠い",
    body: "少し眠くて困っています",
    tone: "normal",
  });

  assert.match(prompt, /AI住民のnameは必ず「名無しさん＠XXXX」形式/);
  assert.match(prompt, /初回7レス中2〜3件/);
  assert.match(prompt, />>1/);
  assert.match(prompt, />>3/);
  assert.match(prompt, /全レスにアンカーを付けない/);
});

test("buildBoardFollowupPrompt requests continuation posts only", () => {
  const { buildBoardFollowupPrompt } = require("../dist-test/boardPrompt");
  const prompt = buildBoardFollowupPrompt({
    thread: {
      title: "やる気が出ない",
      tone: "normal",
      posts: [
        { no: 1, name: "相談者", role: "user", body: "やる気が出ません" },
        { no: 2, name: "整理班", role: "cbt", body: "事実と解釈を分けよう" },
      ],
    },
    message: "補足です。睡眠も足りていません。",
    nextNo: 4,
    latestUserPostNo: 1,
  });

  assert.match(prompt, /追加レス/);
  assert.match(prompt, /3〜5件/);
  assert.match(prompt, /既存レスの繰り返しは禁止/);
  assert.match(prompt, /補足です。睡眠も足りていません。/);
  assert.match(prompt, /"posts"/);
});

test("buildBoardFollowupPrompt requests nanashi names and limited reply anchors", () => {
  const { buildBoardFollowupPrompt } = require("../dist-test/boardPrompt");
  const prompt = buildBoardFollowupPrompt({
    thread: {
      title: "やる気が出ない",
      tone: "normal",
      posts: [
        { no: 1, name: "相談者", role: "user", body: "やる気が出ません" },
        { no: 2, name: "名無しさん＠整理班", role: "cbt", body: "事実と解釈を分けよう" },
        { no: 3, name: "相談者", role: "user", body: "睡眠も足りていません" },
      ],
    },
    message: "補足です。締切も近いです。",
    nextNo: 4,
    latestUserPostNo: 3,
  });

  assert.match(prompt, /AI住民のnameは必ず「名無しさん＠XXXX」形式/);
  assert.match(prompt, /追加レス3〜5件中1〜2件/);
  assert.match(prompt, />>1/);
  assert.match(prompt, />>3/);
  assert.match(prompt, /AI住民同士の補強/);
});

test("buildBoardFollowupPrompt prioritizes the latest user post anchor", () => {
  const { buildBoardFollowupPrompt } = require("../dist-test/boardPrompt");
  const prompt = buildBoardFollowupPrompt({
    thread: {
      title: "職場の相談",
      tone: "normal",
      posts: [
        { no: 1, name: "相談者", role: "user", body: "最初の相談です" },
        { no: 2, name: "名無しさん＠共感中", role: "empathy", body: "それは大変そう" },
        { no: 8, name: "相談者", role: "user", body: "追加です。上司がうるさいです" },
      ],
    },
    message: "追加です。上司がうるさいです",
    nextNo: 9,
    latestUserPostNo: 8,
  });

  assert.match(prompt, /最新の相談者レスは >>8/);
  assert.match(prompt, />>8 を優先/);
  assert.doesNotMatch(prompt, /"body": ">>1 追加レス"/);
});
