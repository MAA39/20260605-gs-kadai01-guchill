const assert = require("node:assert/strict");
const test = require("node:test");
const { createDeltaEvent, createProgressEvent, writeNdjson } = require("../dist-test/streamEvents");

test("createProgressEvent adds timestamp and label", () => {
  const event = createProgressEvent("received", "相談を受け取りました", "本文を受信しました");
  assert.equal(event.type, "progress");
  assert.equal(event.step, "received");
  assert.equal(event.label, "相談を受け取りました");
  assert.equal(event.detail, "本文を受信しました");
  assert.match(event.at, /^\d{4}-\d{2}-\d{2}T/);
});

test("writeNdjson writes one JSON object per line", () => {
  const writes = [];
  writeNdjson({ write: (chunk) => writes.push(chunk) }, { type: "done" });
  assert.equal(writes.length, 1);
  assert.equal(writes[0], JSON.stringify({ type: "done" }) + "\n");
});

test("createDeltaEvent wraps streamed assistant text", () => {
  const event = createDeltaEvent("生成中の文字");
  assert.equal(event.type, "delta");
  assert.equal(event.delta, "生成中の文字");
});
