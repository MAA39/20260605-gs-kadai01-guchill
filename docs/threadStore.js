(function (root) {
  const STORAGE_KEY = "guchill:threads";

  function nowIso() {
    return new Date().toISOString();
  }

  function createThreadId() {
    const random =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
    return `thread_${Date.now().toString(36)}_${random}`;
  }

  function normalizeThread(thread, existing) {
    const now = nowIso();
    return {
      id: typeof thread.id === "string" && thread.id ? thread.id : createThreadId(),
      title: typeof thread.title === "string" && thread.title ? thread.title : "無題",
      tone: typeof thread.tone === "string" ? thread.tone : "normal",
      posts: Array.isArray(thread.posts) ? thread.posts : [],
      safetyNote: thread.safetyNote || null,
      createdAt: thread.createdAt || existing?.createdAt || now,
      updatedAt: thread.updatedAt || now,
    };
  }

  function normalizeSearchText(value) {
    return String(value || "").trim().toLowerCase();
  }

  function filterThreads(threads, query) {
    const needle = normalizeSearchText(query);
    if (!needle) return threads.slice();

    return threads.filter((thread) => {
      const title = normalizeSearchText(thread.title);
      const posts = Array.isArray(thread.posts) ? thread.posts : [];
      const postText = posts.map((post) => normalizeSearchText(post.body)).join("\n");
      return title.includes(needle) || postText.includes(needle);
    });
  }

  function sortThreads(threads, sortKey) {
    const next = threads.slice();
    if (sortKey === "created_desc") {
      return next.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    }
    if (sortKey === "posts_desc") {
      return next.sort((a, b) => {
        const bCount = Array.isArray(b.posts) ? b.posts.length : 0;
        const aCount = Array.isArray(a.posts) ? a.posts.length : 0;
        return bCount - aCount;
      });
    }
    return next.sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
  }

  function exportThreads(threads) {
    return {
      app: "guchill",
      version: 1,
      exportedAt: nowIso(),
      threads: Array.isArray(threads) ? threads : [],
    };
  }

  function createThreadStore(storage) {
    function readThreads() {
      try {
        const raw = storage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    }

    function writeThreads(threads) {
      storage.setItem(STORAGE_KEY, JSON.stringify(threads));
    }

    function listThreads() {
      return sortThreads(readThreads(), "updated_desc");
    }

    function getThread(id) {
      return readThreads().find((thread) => thread.id === id) || null;
    }

    function saveThread(thread) {
      const threads = readThreads();
      const existingIndex = threads.findIndex((item) => item.id === thread.id);
      const existing = existingIndex === -1 ? null : threads[existingIndex];
      const normalized = normalizeThread(thread, existing);

      if (existingIndex === -1) {
        threads.push(normalized);
      } else {
        threads[existingIndex] = normalized;
      }

      writeThreads(threads);
      return normalized;
    }

    function deleteThread(id) {
      writeThreads(readThreads().filter((thread) => thread.id !== id));
    }

    return { listThreads, getThread, saveThread, deleteThread };
  }

  const api = {
    STORAGE_KEY,
    createThreadId,
    createThreadStore,
    filterThreads,
    sortThreads,
    exportThreads,
  };
  root.ThreadStore = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
