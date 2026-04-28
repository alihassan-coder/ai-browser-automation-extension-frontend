/**
 * Content script: draws a brief visual overlay over elements the agent is
 * about to act on. Coordinates come pre-computed from the background via CDP,
 * so there's no DOM querying or text matching here.
 */

type HighlightMsg = {
  type: "HIGHLIGHT_BOX";
  x: number; y: number; width: number; height: number;
  label: string;
};

chrome.runtime.onMessage.addListener((message: HighlightMsg, _sender, sendResponse) => {
  if (message?.type === "HIGHLIGHT_BOX") {
    highlightBox(message);
    sendResponse({ ok: true });
  }
  return true;
});

function highlightBox({ x, y, width, height, label }: HighlightMsg): void {
  document.querySelectorAll(".__ai-agent-highlight__").forEach((el) => el.remove());

  const scrollX = window.scrollX;
  const scrollY = window.scrollY;

  const overlay = document.createElement("div");
  overlay.className = "__ai-agent-highlight__";
  Object.assign(overlay.style, <Partial<CSSStyleDeclaration>>{
    position: "absolute",
    top: `${y + scrollY - 3}px`,
    left: `${x + scrollX - 3}px`,
    width: `${width + 6}px`,
    height: `${height + 6}px`,
    border: "3px solid #f97316",
    borderRadius: "6px",
    background: "rgba(249, 115, 22, 0.14)",
    zIndex: "2147483647",
    pointerEvents: "none",
    boxShadow: "0 0 14px rgba(249, 115, 22, 0.55)",
    transition: "opacity 0.25s ease",
    opacity: "1",
  });

  const tag = document.createElement("div");
  tag.textContent = label;
  Object.assign(tag.style, <Partial<CSSStyleDeclaration>>{
    position: "absolute",
    top: "-22px",
    left: "0",
    background: "#f97316",
    color: "#fff",
    font: "600 11px/1 system-ui, sans-serif",
    padding: "3px 7px",
    borderRadius: "4px",
    whiteSpace: "nowrap",
    letterSpacing: "0.02em",
  });
  overlay.appendChild(tag);
  document.body.appendChild(overlay);

  setTimeout(() => {
    overlay.style.opacity = "0";
    setTimeout(() => overlay.remove(), 250);
  }, 1600);
}
