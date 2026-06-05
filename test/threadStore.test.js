const assert = require("node:assert/strict");
const test = require("node:test");

const { createThreadId, createThreadStore } = require("../public/threadStore");

function memoryStorage(initial = {}) {
  const values = { ...initial };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(values, key) ? values[key] : null;
    },
    setItem(key, value) {
      values[key] = String(value);
    },
    removeItem(key) {
      delete values[key];
    },
  };
}

test("createThreadId creates a thread-prefixed id", () => {
  assert.match(createThreadId(), /^thread_[a-z0-9]+_/);
});

test("threadStore saves and lists threads by updatedAt desc", () => {
  const store = createThreadStore(memoryStorage());
  store.saveThread({ id: "old", title: "古い相談", posts: [], tone: "normal", updatedAt: "2026-01-01T00:00:00.000Z" });
  store.saveThread({ id: "new", title: "新しい相談", posts: [], tone: "normal", updatedAt: "2026-01-02T00:00:00.000Z" });

  assert.deepEqual(store.listThreads().map((thread) => thread.id), ["new", "old"]);
});

test("threadStore updates an existing thread", () => {
  const store = createThreadStore(memoryStorage());
  store.saveThread({ id: "a", title: "相談", posts: [], tone: "normal" });
  store.saveThread({ id: "a", title: "相談更新", posts: [{ no: 1 }], tone: "soft" });

  const thread = store.getThread("a");
  assert.equal(thread.title, "相談更新");
  assert.equal(thread.posts.length, 1);
  assert.equal(store.listThreads().length, 1);
});

test("threadStore deletes a thread", () => {
  const store = createThreadStore(memoryStorage());
  store.saveThread({ id: "a", title: "相談", posts: [], tone: "normal" });
  store.deleteThread("a");

  assert.equal(store.getThread("a"), null);
  assert.deepEqual(store.listThreads(), []);
});

test("threadStore falls back to an empty list for broken JSON", () => {
  const store = createThreadStore(memoryStorage({ "guchill:threads": "not-json" }));
  assert.deepEqual(store.listThreads(), []);
});

test("filterThreads matches title and post body", () => {
  const { filterThreads } = require("../public/threadStore");
  const threads = [
    { id: "a", title: "職場の相談", posts: [{ body: "上司がうるさい" }] },
    { id: "b", title: "眠気", posts: [{ body: "作業が進まない" }] },
  ];

  assert.deepEqual(filterThreads(threads, "上司").map((thread) => thread.id), ["a"]);
  assert.deepEqual(filterThreads(threads, "眠気").map((thread) => thread.id), ["b"]);
  assert.deepEqual(filterThreads(threads, "").map((thread) => thread.id), ["a", "b"]);
});

test("sortThreads supports updatedAt and createdAt desc", () => {
  const { sortThreads } = require("../public/threadStore");
  const threads = [
    { id: "old", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-03T00:00:00.000Z", posts: [] },
    { id: "new", createdAt: "2026-01-02T00:00:00.000Z", updatedAt: "2026-01-04T00:00:00.000Z", posts: [] },
  ];

  assert.deepEqual(sortThreads(threads, "updated_desc").map((thread) => thread.id), ["new", "old"]);
  assert.deepEqual(sortThreads(threads, "created_desc").map((thread) => thread.id), ["new", "old"]);
});

test("sortThreads supports post count desc", () => {
  const { sortThreads } = require("../public/threadStore");
  const threads = [
    { id: "few", posts: [{ no: 1 }] },
    { id: "many", posts: [{ no: 1 }, { no: 2 }] },
  ];

  assert.deepEqual(sortThreads(threads, "posts_desc").map((thread) => thread.id), ["many", "few"]);
});

test("exportThreads returns a versioned payload", () => {
  const { exportThreads } = require("../public/threadStore");
  const payload = exportThreads([{ id: "a", title: "相談", posts: [] }]);

  assert.equal(payload.version, 1);
  assert.equal(payload.app, "guchill");
  assert.equal(payload.threads.length, 1);
  assert.match(payload.exportedAt, /^\d{4}-\d{2}-\d{2}T/);
});
