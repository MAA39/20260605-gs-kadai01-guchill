(function (root) {
  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function normalizeTone(tone) {
    return ["normal", "soft", "spicy_safe"].includes(tone) ? tone : "normal";
  }

  function nextPostNo(thread) {
    const posts = Array.isArray(thread?.posts) ? thread.posts : [];
    return posts.reduce((max, post) => Math.max(max, Number(post.no) || 0), 0) + 1;
  }

  function latestUserPostNo(thread) {
    const posts = Array.isArray(thread?.posts) ? thread.posts : [];
    return (
      posts
        .filter((post) => post.role === "user")
        .reduce((max, post) => Math.max(max, Number(post.no) || 0), 0) || 1
    );
  }

  function createDemoBoardThread(input) {
    const title = input.title || "無題";
    const message = input.message || "";
    const tone = normalizeTone(input.tone);
    return {
      title,
      tone,
      posts: [
        { no: 1, name: "相談者", role: "user", body: message },
        {
          no: 2,
          name: "名無しさん＠共感中",
          role: "empathy",
          body: "それはしんどいですね。まず困っていることを言葉にできている時点で、少し整理は始まっています。",
        },
        {
          no: 3,
          name: "名無しさん＠整理班",
          role: "cbt",
          body: ">>1 事実と解釈を分けると、今ある事実は「困っている」「対応を考えたい」です。自分を責める結論までは急がなくてよさそうです。",
        },
        {
          no: 4,
          name: "名無しさん＠現実確認",
          role: "reality_check",
          body: "確認できること、まだ分からないこと、今すぐ決めなくていいことを分けると動きやすくなります。",
        },
        {
          no: 5,
          name: "名無しさん＠行動提案",
          role: "action",
          body: ">>3 今日できる小さい一歩は、困っている場面を1つだけメモして、次に相談できる相手か行動を1つ決めることです。",
        },
        {
          no: 6,
          name: "名無しさん＠慎重派",
          role: "caution",
          body: "勢いで大きな決断をするより、記録を残して、休める時間や相談先を確保する方が安全です。",
        },
        {
          no: 7,
          name: "名無しさん＠まとめ中",
          role: "summary",
          body: "まとめると、問題を全部一気に解決しようとせず、今見えている範囲を小さく分けるのがよさそうです。",
        },
      ],
      safetyNote: null,
    };
  }

  function createDemoFollowupPosts(input) {
    const start = Number(input.nextNo) || 1;
    const anchor = Number(input.latestUserPostNo) || 1;
    const message = input.message || "";
    return [
      {
        no: start,
        name: "名無しさん＠整理班",
        role: "planning",
        body: `>>${anchor} 補足を見ると、焦点は「${message.slice(0, 24) || "追加の相談"}」っぽいですね。まず何が一番困るのかを1つに絞ると扱いやすいです。`,
      },
      {
        no: start + 1,
        name: "名無しさん＠共感中",
        role: "empathy",
        body: "追加で書いてくれた内容を見ると、かなり消耗している感じがあります。無理に平気なふりをしなくていいと思います。",
      },
      {
        no: start + 2,
        name: "名無しさん＠行動提案",
        role: "action",
        body: "今日できる小さい一歩は、次に取る行動を1つだけ決めることです。メモ、相談、休憩、確認のどれかで十分です。",
      },
      {
        no: start + 3,
        name: "名無しさん＠まとめ中",
        role: "summary",
        body: `>>${anchor} への返答としては、今すぐ完璧な答えを出すより、状況を見える化して選択肢を増やすのがよさそうです。`,
      },
    ];
  }

  function eventsForPayload(payload) {
    if (payload.mode === "board_followup") {
      const thread = payload.thread || { posts: [] };
      const posts = createDemoFollowupPosts({
        message: payload.message,
        nextNo: nextPostNo(thread),
        latestUserPostNo: latestUserPostNo(thread),
      });
      return {
        preview: JSON.stringify({ posts }),
        finalEvent: { type: "board_posts", posts },
      };
    }

    const thread = createDemoBoardThread({
      title: payload.title,
      message: payload.message,
      tone: payload.tone,
    });
    return {
      preview: JSON.stringify(thread),
      finalEvent: { type: "board_thread", thread },
    };
  }

  async function streamDemoChat(payload, onEvent, options = {}) {
    const delayMs = options.delayMs ?? 35;
    onEvent({
      type: "progress",
      step: "received",
      label: "相談を受け取りました",
      detail: "Demo Modeで処理します。",
      at: new Date().toISOString(),
    });
    onEvent({
      type: "progress",
      step: "safety_check",
      label: "安全チェック中",
      detail: "Demo Modeの簡易チェックです。",
      at: new Date().toISOString(),
    });
    onEvent({
      type: "progress",
      step: "prompt_build",
      label: "デモレスを準備中",
      detail: "Codexなしでサンプル応答を作成しています。",
      at: new Date().toISOString(),
    });
    onEvent({
      type: "progress",
      step: "turn_start",
      label: "住民が回答を作成中",
      detail: "GitHub Pages用のデモ応答です。",
      at: new Date().toISOString(),
    });

    const { preview, finalEvent } = eventsForPayload(payload);
    for (let index = 0; index < preview.length; index += 24) {
      onEvent({ type: "delta", delta: preview.slice(index, index + 24) });
      if (delayMs > 0) await wait(delayMs);
    }
    onEvent(finalEvent);
    onEvent({
      type: "progress",
      step: "completed",
      label: "完了",
      detail: "Demo Mode",
      at: new Date().toISOString(),
    });
    onEvent({ type: "done" });
  }

  const api = { createDemoBoardThread, createDemoFollowupPosts, streamDemoChat };
  root.DemoResponder = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
