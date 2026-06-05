// public/app.js
// 匿名掲示板風のスレッドUI。/api/chat/stream のNDJSONを読み、初回レスと追加レスを表示する。

const titleEl = document.getElementById("title");
const messageEl = document.getElementById("message");
const toneEl = document.getElementById("tone");
const sendBtn = document.getElementById("send");
const followupSendBtn = document.getElementById("followup-send");
const newThreadBtn = document.getElementById("new-thread");
const followupMessageEl = document.getElementById("followup-message");
const followupPanelEl = document.getElementById("followup-panel");
const savedThreadListEl = document.getElementById("saved-thread-list");
const savedThreadSearchEl = document.getElementById("saved-thread-search");
const savedThreadSortEl = document.getElementById("saved-thread-sort");
const savedThreadExportBtn = document.getElementById("saved-thread-export");
const emptyThreadEl = document.getElementById("empty-thread");
const statusEl = document.getElementById("status");
const runtimeModeEl = document.getElementById("runtime-mode");
const responseEl = document.getElementById("response");
const progressEl = document.getElementById("progress");
const streamPreviewEl = document.getElementById("stream-preview");
const streamPreviewBodyEl = document.getElementById("stream-preview-body");
const followupStreamPreviewEl = document.getElementById("followup-stream-preview");
const followupStreamPreviewBodyEl = document.getElementById("followup-stream-preview-body");
const boardThreadEl = document.getElementById("board-thread");

let streamingProgressSteps = [];
let currentThread = null;
let hasStreamError = false;
let streamedText = "";
let activePreview = "initial";
const threadStore = window.ThreadStore.createThreadStore(window.localStorage);

function formatSavedThreadDate(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("ja-JP", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function saveCurrentThread() {
  if (!currentThread) return;
  currentThread = threadStore.saveThread({
    ...currentThread,
    updatedAt: new Date().toISOString(),
  });
  renderSavedThreads();
}

function renderSavedThreads() {
  const allThreads = threadStore.listThreads();
  const filtered = window.ThreadStore.filterThreads(allThreads, savedThreadSearchEl.value);
  const threads = window.ThreadStore.sortThreads(filtered, savedThreadSortEl.value);
  savedThreadListEl.innerHTML = "";

  if (!threads.length) {
    const empty = document.createElement("div");
    empty.className = "saved-thread-empty";
    empty.textContent = allThreads.length
      ? "検索条件に一致するスレはありません。"
      : "まだ保存済みスレはありません。";
    savedThreadListEl.append(empty);
    return;
  }

  for (const thread of threads) {
    const item = document.createElement("div");
    item.className = "saved-thread-item";

    const open = document.createElement("button");
    open.type = "button";
    open.className = "saved-thread-open";
    open.disabled = Boolean(currentThread && currentThread.id === thread.id);
    open.addEventListener("click", () => openSavedThread(thread.id));

    const name = document.createElement("span");
    name.className = "saved-thread-name";
    name.textContent = thread.title || "無題";

    const meta = document.createElement("span");
    meta.className = "saved-thread-meta";
    const postCount = Array.isArray(thread.posts) ? thread.posts.length : 0;
    meta.textContent = `${postCount}レス / 更新 ${formatSavedThreadDate(thread.updatedAt) || "不明"}`;
    open.append(name, meta);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "saved-thread-delete";
    remove.textContent = "削除";
    remove.addEventListener("click", () => deleteSavedThread(thread.id));

    item.append(open, remove);
    savedThreadListEl.append(item);
  }
}

function openSavedThread(id) {
  const thread = threadStore.getThread(id);
  if (!thread) {
    statusEl.textContent = "保存済みスレが見つかりません。";
    renderSavedThreads();
    return;
  }
  resetProgress();
  statusEl.textContent = "保存済みスレを開きました。";
  renderBoardThread(thread, { persist: false });
  renderSavedThreads();
}

function deleteSavedThread(id) {
  const thread = threadStore.getThread(id);
  const title = thread?.title || "このスレ";
  if (!window.confirm(`「${title}」を削除しますか？`)) return;

  threadStore.deleteThread(id);
  if (currentThread && currentThread.id === id) {
    resetThread();
  }
  renderSavedThreads();
  statusEl.textContent = "保存済みスレを削除しました。";
}

function exportSavedThreads() {
  const threads = threadStore.listThreads();
  if (!threads.length) {
    statusEl.textContent = "エクスポートできる保存済みスレがありません。";
    return;
  }

  const payload = window.ThreadStore.exportThreads(threads);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `guchill-threads-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  statusEl.textContent = "保存済みスレをエクスポートしました。";
}

function setBusy(isBusy) {
  sendBtn.disabled = isBusy;
  followupSendBtn.disabled = isBusy || !currentThread;
}

function renderStreamingProgress(state = "active") {
  progressEl.className = state;
  progressEl.innerHTML = "";
  if (!streamingProgressSteps.length) return;

  const title = document.createElement("p");
  title.className = "progress-title";
  title.textContent = "進行状況";

  const list = document.createElement("ol");
  list.className = "progress-list";

  streamingProgressSteps.forEach((step, index) => {
    const item = document.createElement("li");
    item.className = "progress-step";
    if (state === "success" || index < streamingProgressSteps.length - 1) {
      item.classList.add("done");
    } else if (state === "error") {
      item.classList.add("error");
    } else {
      item.classList.add("current");
    }

    const body = document.createElement("span");
    const label = document.createElement("span");
    label.className = "progress-label";
    label.textContent = step.label;
    const detail = document.createElement("span");
    detail.className = "progress-detail";
    detail.textContent = step.detail || "";
    body.append(label, detail);
    item.append(body);
    list.append(item);
  });

  progressEl.append(title, list);
}

function resetProgress() {
  streamingProgressSteps = [];
  hasStreamError = false;
  streamedText = "";
  progressEl.className = "";
  progressEl.innerHTML = "";
  hideStreamPreviews();
}

function previewElements() {
  if (activePreview === "followup") {
    return { container: followupStreamPreviewEl, body: followupStreamPreviewBodyEl };
  }
  return { container: streamPreviewEl, body: streamPreviewBodyEl };
}

function hideStreamPreviews() {
  streamPreviewEl.hidden = true;
  streamPreviewEl.classList.remove("waiting");
  streamPreviewBodyEl.textContent = "";
  followupStreamPreviewEl.hidden = true;
  followupStreamPreviewEl.classList.remove("waiting");
  followupStreamPreviewBodyEl.textContent = "";
}

function showWaitingPreview(kind) {
  activePreview = kind;
  streamedText = "";
  hideStreamPreviews();
  const { container, body } = previewElements();
  container.hidden = false;
  container.classList.add("waiting");
  body.textContent = kind === "followup" ? "住民がレスを作成中..." : "スレを作成中...";
}

function appendStreamDelta(delta) {
  streamedText += delta || "";
  const { container, body } = previewElements();
  container.classList.remove("waiting");
  body.textContent = streamedText;
  container.hidden = false;
  body.scrollTop = body.scrollHeight;
}

function showTextResponse(text, safety = false) {
  emptyThreadEl.hidden = true;
  boardThreadEl.hidden = true;
  followupPanelEl.hidden = true;
  hideStreamPreviews();
  responseEl.hidden = false;
  responseEl.classList.toggle("safety", safety);
  responseEl.textContent = text || "(応答が空でした)";
}

function createPostElement(post) {
  const article = document.createElement("article");
  article.className = `board-post board-post-${post.role || "system"}`;
  article.id = `post-${post.no}`;
  article.dataset.postNo = String(post.no);

  const meta = document.createElement("div");
  meta.className = "board-post-meta";
  meta.textContent = `${post.no} 名前: ${post.name}`;

  const body = document.createElement("div");
  body.className = "board-post-body";
  renderPostBody(body, post.body || "");

  article.append(meta, body);
  return article;
}

function renderPostBody(container, text) {
  container.textContent = "";
  const parts = window.BoardText.splitBoardAnchors(text);

  for (const part of parts) {
    if (part.type === "anchor") {
      const anchor = document.createElement("a");
      anchor.className = "reply-anchor";
      anchor.href = `#post-${part.no}`;
      anchor.dataset.targetPostNo = String(part.no);
      anchor.textContent = part.text;
      anchor.addEventListener("click", (event) => {
        event.preventDefault();
        jumpToPost(part.no);
      });
      container.append(anchor);
    } else {
      container.append(document.createTextNode(part.text));
    }
  }
}

function jumpToPost(no) {
  const target = document.getElementById(`post-${no}`);
  if (!target) {
    statusEl.textContent = `${no}番のレスはこのスレッド内に見つかりません。`;
    return;
  }

  target.scrollIntoView({ behavior: "smooth", block: "center" });
  target.classList.remove("highlight");
  window.requestAnimationFrame(() => {
    target.classList.add("highlight");
  });
  window.setTimeout(() => {
    target.classList.remove("highlight");
  }, 1900);
}

function appendBoardPost(post) {
  if (!currentThread) return;
  currentThread.posts.push(post);
  boardThreadEl.append(createPostElement(post));
  saveCurrentThread();
}

function nextPostNo() {
  if (!currentThread || !Array.isArray(currentThread.posts)) return 1;
  return currentThread.posts.reduce((max, post) => Math.max(max, post.no || 0), 0) + 1;
}

function appendSystemPost(body) {
  if (!currentThread) {
    showTextResponse(body, false);
    return;
  }
  appendBoardPost({
    no: nextPostNo(),
    name: "システム",
    role: "system",
    body,
  });
}

function renderBoardThread(thread, options = { persist: true }) {
  const now = new Date().toISOString();
  currentThread = {
    id: thread.id || window.ThreadStore.createThreadId(),
    title: thread.title || "無題",
    tone: thread.tone || toneEl.value,
    posts: Array.isArray(thread.posts) ? thread.posts.slice() : [],
    safetyNote: thread.safetyNote || null,
    createdAt: thread.createdAt || now,
    updatedAt: thread.updatedAt || now,
  };

  responseEl.hidden = true;
  responseEl.textContent = "";
  responseEl.classList.remove("safety");
  hideStreamPreviews();
  emptyThreadEl.hidden = true;
  boardThreadEl.hidden = false;
  followupPanelEl.hidden = false;
  followupSendBtn.disabled = false;
  boardThreadEl.innerHTML = "";

  const title = document.createElement("h2");
  title.className = "board-title";
  title.textContent = currentThread.title;
  boardThreadEl.append(title);

  for (const post of currentThread.posts) {
    boardThreadEl.append(createPostElement(post));
  }

  if (options.persist) {
    saveCurrentThread();
  }
}

function handleStreamEvent(event) {
  if (event.type === "progress") {
    window.ProgressTimeline.mergeProgressEvent(streamingProgressSteps, event);
    renderStreamingProgress(event.step === "failed" ? "error" : "active");
    if (event.step === "failed") hasStreamError = true;
    return;
  }
  if (event.type === "delta") {
    appendStreamDelta(event.delta);
    return;
  }
  if (event.type === "safety") {
    if (currentThread) {
      appendSystemPost(event.message);
    } else {
      showTextResponse(event.message, true);
    }
    statusEl.textContent = "セーフティチェックにより通常回答を行いませんでした。";
    return;
  }
  if (event.type === "reply") {
    if (currentThread) {
      appendSystemPost(event.reply);
    } else {
      showTextResponse(event.reply, false);
    }
    return;
  }
  if (event.type === "board_thread") {
    hideStreamPreviews();
    renderBoardThread(event.thread);
    return;
  }
  if (event.type === "board_posts") {
    hideStreamPreviews();
    const posts = Array.isArray(event.posts) ? event.posts : [];
    posts.forEach(appendBoardPost);
    return;
  }
  if (event.type === "error") {
    hideStreamPreviews();
    const message = event.detail ? `${event.message}\n\n${event.detail}` : event.message;
    appendSystemPost(message);
    renderStreamingProgress("error");
    statusEl.textContent = "エラー";
    hasStreamError = true;
    return;
  }
  if (event.type === "done") {
    setBusy(false);
    if (!hasStreamError && statusEl.textContent !== "エラー") statusEl.textContent = "完了";
    renderStreamingProgress(hasStreamError ? "error" : "success");
  }
}

async function sendStreamingChat(payload) {
  await window.ChatClient.streamChat(payload, handleStreamEvent);
}

async function sendInitialThread() {
  const message = messageEl.value.trim();
  if (!message) {
    statusEl.textContent = "相談内容を入力してください。";
    return;
  }

  currentThread = null;
  resetProgress();
  setBusy(true);
  statusEl.textContent = "処理中";
  responseEl.hidden = true;
  responseEl.textContent = "";
  responseEl.classList.remove("safety");
  showWaitingPreview("initial");
  emptyThreadEl.hidden = true;
  followupPanelEl.hidden = true;
  boardThreadEl.hidden = true;
  boardThreadEl.innerHTML = "";

  try {
    await sendStreamingChat({
      title: titleEl.value.trim(),
      message,
      mode: "board",
      tone: toneEl.value,
    });
  } catch (err) {
    statusEl.textContent = "通信エラー";
    showTextResponse(String(err), false);
    renderStreamingProgress("error");
    setBusy(false);
  }
}

async function sendFollowup() {
  const message = followupMessageEl.value.trim();
  if (!message || !currentThread) {
    statusEl.textContent = currentThread ? "追加コメントを入力してください。" : "先にスレを立ててください。";
    return;
  }

  appendBoardPost({
    no: nextPostNo(),
    name: "相談者",
    role: "user",
    body: message,
  });
  followupMessageEl.value = "";
  resetProgress();
  showWaitingPreview("followup");
  setBusy(true);
  statusEl.textContent = "処理中";

  try {
    await sendStreamingChat({
      message,
      mode: "board_followup",
      tone: currentThread.tone || toneEl.value,
      thread: currentThread,
    });
  } catch (err) {
    statusEl.textContent = "通信エラー";
    appendSystemPost(String(err));
    renderStreamingProgress("error");
    setBusy(false);
  }
}

function resetThread() {
  currentThread = null;
  resetProgress();
  statusEl.textContent = "";
  responseEl.hidden = true;
  responseEl.textContent = "";
  responseEl.classList.remove("safety");
  hideStreamPreviews();
  boardThreadEl.hidden = true;
  boardThreadEl.innerHTML = "";
  followupPanelEl.hidden = true;
  followupMessageEl.value = "";
  emptyThreadEl.hidden = false;
  setBusy(false);
  messageEl.focus();
  renderSavedThreads();
}

sendBtn.addEventListener("click", sendInitialThread);
followupSendBtn.addEventListener("click", sendFollowup);
newThreadBtn.addEventListener("click", resetThread);

messageEl.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
    sendInitialThread();
  }
});

followupMessageEl.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
    sendFollowup();
  }
});

savedThreadSearchEl.addEventListener("input", renderSavedThreads);
savedThreadSortEl.addEventListener("change", renderSavedThreads);
savedThreadExportBtn.addEventListener("click", exportSavedThreads);

function renderRuntimeMode() {
  const mode = window.ChatClient.getRuntimeMode();
  runtimeModeEl.textContent = mode === "demo" ? "Demoモード" : "AIモード";
}

renderRuntimeMode();
renderSavedThreads();
