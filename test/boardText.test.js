const assert = require("node:assert/strict");
const test = require("node:test");

const { splitBoardAnchors } = require("../public/boardText");

test("splitBoardAnchors separates reply anchors from text", () => {
  const parts = splitBoardAnchors(">>5 まとめると、>>12 も関係ありそう");

  assert.deepEqual(parts, [
    { type: "anchor", text: ">>5", no: 5 },
    { type: "text", text: " まとめると、" },
    { type: "anchor", text: ">>12", no: 12 },
    { type: "text", text: " も関係ありそう" },
  ]);
});

test("splitBoardAnchors leaves ordinary text intact", () => {
  assert.deepEqual(splitBoardAnchors("アンカーなし"), [{ type: "text", text: "アンカーなし" }]);
});
