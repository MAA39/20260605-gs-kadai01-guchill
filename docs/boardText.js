(function (root) {
  function splitBoardAnchors(text) {
    const source = String(text || "");
    const parts = [];
    const pattern = />>(\d+)/g;
    let lastIndex = 0;
    let match;

    while ((match = pattern.exec(source)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: "text", text: source.slice(lastIndex, match.index) });
      }
      parts.push({ type: "anchor", text: match[0], no: Number(match[1]) });
      lastIndex = pattern.lastIndex;
    }

    if (lastIndex < source.length) {
      parts.push({ type: "text", text: source.slice(lastIndex) });
    }

    return parts.length ? parts : [{ type: "text", text: source }];
  }

  const api = { splitBoardAnchors };
  root.BoardText = api;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
