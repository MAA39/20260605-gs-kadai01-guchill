(function (root) {
  const BASE_STEPS = [
    {
      label: "送信しました",
      detail: "ブラウザから /api/chat に相談内容を送っています。",
    },
    {
      label: "安全チェック中",
      detail: "危険度の高いキーワードが含まれていないか、サーバー側で先に確認しています。",
    },
  ];

  const CODEX_CONNECT_STEP = {
    label: "Codex app-server に接続中",
    detail: "初回は起動に時間がかかることがあります。Codex の子プロセスを準備しています。",
  };

  const PERSPECTIVE_PROMPT_STEP = {
    label: "Perspective プロンプトを準備中",
    detail: "相談内容を7つの視点で整理するための指示に包んでいます。",
  };

  const GENERATING_STEP = {
    label: "Codex が回答を生成中",
    detail: "turn/completed が返るまで待っています。このミニアプリは途中の文章をまだストリーミング表示しません。",
  };

  function buildProgressSteps(mode) {
    const steps = BASE_STEPS.slice();
    steps.push(mode === "perspective" ? PERSPECTIVE_PROMPT_STEP : CODEX_CONNECT_STEP);
    steps.push(GENERATING_STEP);
    return steps;
  }

  function completionStep(mode, safety) {
    if (safety) {
      return {
        label: "安全メッセージを表示しました",
        detail: "通常のCodex回答は行わず、固定の案内文を表示しました。",
      };
    }
    return {
      label: "完了",
      detail: `Codex から応答が返りました。mode: ${mode}`,
    };
  }

  function errorStep() {
    return {
      label: "失敗しました",
      detail: "通信、Codex app-server、またはMCP連携のどこかでエラーになりました。",
    };
  }

  function mergeProgressEvent(steps, event) {
    if (!event || event.type !== "progress") return steps;
    const existingIndex = steps.findIndex((step) => step.step === event.step);
    const next = {
      step: event.step,
      label: event.label,
      detail: event.detail || "",
      at: event.at || "",
    };
    if (existingIndex === -1) {
      steps.push(next);
    } else {
      steps[existingIndex] = next;
    }
    return steps;
  }

  const api = { buildProgressSteps, completionStep, errorStep, mergeProgressEvent };
  root.ProgressTimeline = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
