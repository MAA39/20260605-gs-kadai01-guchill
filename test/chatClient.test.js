const assert = require("node:assert/strict");
const test = require("node:test");

const { detectRuntimeMode } = require("../public/chatClient");

test("detectRuntimeMode uses codex on localhost", () => {
  assert.equal(detectRuntimeMode({ hostname: "127.0.0.1", protocol: "http:" }), "codex");
  assert.equal(detectRuntimeMode({ hostname: "localhost", protocol: "http:" }), "codex");
});

test("detectRuntimeMode uses demo on GitHub Pages and file protocol", () => {
  assert.equal(detectRuntimeMode({ hostname: "maa.github.io", protocol: "https:" }), "demo");
  assert.equal(detectRuntimeMode({ hostname: "", protocol: "file:" }), "demo");
});
