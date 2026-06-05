(function (root) {
  function detectRuntimeMode(locationLike) {
    if (locationLike.protocol === "file:") return "demo";
    if (locationLike.hostname === "localhost" || locationLike.hostname === "127.0.0.1") return "codex";
    return "demo";
  }

  function getRuntimeMode() {
    return detectRuntimeMode(root.location || { hostname: "", protocol: "file:" });
  }

  async function streamCodexChat(payload, onEvent) {
    const response = await fetch("/api/chat/stream", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!response.body) throw new Error("Streaming response body is not available.");

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (!line.trim()) continue;
        onEvent(JSON.parse(line));
      }
    }

    if (buffer.trim()) {
      onEvent(JSON.parse(buffer));
    }
  }

  async function streamChat(payload, onEvent) {
    if (getRuntimeMode() === "demo") {
      return root.DemoResponder.streamDemoChat(payload, onEvent);
    }
    return streamCodexChat(payload, onEvent);
  }

  const api = { detectRuntimeMode, getRuntimeMode, streamChat };
  root.ChatClient = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
