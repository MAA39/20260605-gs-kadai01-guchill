const assert = require("node:assert/strict");
const test = require("node:test");

const {
  buildProgressSteps,
  completionStep,
  errorStep,
  mergeProgressEvent,
} = require("../public/progress");

test("buildProgressSteps describes the request lifecycle for normal mode", () => {
  const steps = buildProgressSteps("normal");

  assert.deepEqual(
    steps.map((step) => step.label),
    [
      "送信しました",
      "安全チェック中",
      "Codex app-server に接続中",
      "Codex が回答を生成中",
    ]
  );
  assert.match(steps[2].detail, /初回は起動に時間/);
});

test("buildProgressSteps describes perspective prompt preparation", () => {
  const steps = buildProgressSteps("perspective");

  assert.equal(steps[2].label, "Perspective プロンプトを準備中");
  assert.match(steps[2].detail, /7つの視点/);
});

test("completion and error steps expose final status labels", () => {
  assert.equal(completionStep("normal", false).label, "完了");
  assert.equal(completionStep("perspective", true).label, "安全メッセージを表示しました");
  assert.equal(errorStep().label, "失敗しました");
});

test("mergeProgressEvent appends unique progress steps", () => {
  const steps = [];
  mergeProgressEvent(steps, {
    type: "progress",
    step: "received",
    label: "相談を受け取りました",
    detail: "x",
  });
  mergeProgressEvent(steps, {
    type: "progress",
    step: "safety_check",
    label: "安全チェック中",
    detail: "y",
  });

  assert.deepEqual(
    steps.map((step) => step.step),
    ["received", "safety_check"]
  );
});

test("mergeProgressEvent updates repeated codex_delta step", () => {
  const steps = [];
  mergeProgressEvent(steps, { type: "progress", step: "codex_delta", label: "生成中", detail: "10文字" });
  mergeProgressEvent(steps, { type: "progress", step: "codex_delta", label: "生成中", detail: "50文字" });

  assert.equal(steps.length, 1);
  assert.equal(steps[0].detail, "50文字");
});
