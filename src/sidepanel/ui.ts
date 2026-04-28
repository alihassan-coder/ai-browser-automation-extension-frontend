import type { AgentEvent } from "@/shared/agent-events";

/** Renders agent events into the timeline. Each tool invocation gets a card
 * that's updated in place on tool_end / tool_error (keyed by tool call id). */
export class Timeline {
  private el: HTMLElement;
  private toolCards = new Map<string, HTMLElement>();
  private liveAgentMsg: HTMLElement | null = null;
  private thinkingEl: HTMLElement | null = null;
  private lastAssistantText = "";
  private imageViewer = document.getElementById("imageViewer") as HTMLElement;
  private imageViewerImage = document.getElementById("imageViewerImage") as HTMLImageElement;

  constructor(root: HTMLElement) {
    this.el = root;
    document.getElementById("imageViewerBackdrop")?.addEventListener("click", () => this.closeImageViewer());
    document.getElementById("imageViewerClose")?.addEventListener("click", () => this.closeImageViewer());
  }

  clear(): void {
    this.el.innerHTML = "";
    this.toolCards.clear();
    this.liveAgentMsg = null;
    this.thinkingEl = null;
    this.lastAssistantText = "";
  }

  userMessage(text: string): void {
    document.getElementById("welcome")?.remove();
    const div = this.append("user-msg");
    div.textContent = text;
  }

  handle(event: AgentEvent): void {
    switch (event.type) {
      case "run_start":
        document.getElementById("welcome")?.remove();
        break;

      case "step_start":
        if (event.step > 1) {
          const d = this.append("step-divider");
          d.textContent = `Step ${event.step}`;
        }
        break;

      case "llm_start":
        this.thinkingEl = this.append("thinking");
        this.thinkingEl.innerHTML =
          '<span class="dots"><span></span><span></span><span></span></span><span>Thinking</span>';
        this.liveAgentMsg = null;
        break;

      case "llm_token":
        if (this.thinkingEl) { this.thinkingEl.remove(); this.thinkingEl = null; }
        if (!this.liveAgentMsg) this.liveAgentMsg = this.append("agent-msg");
        this.liveAgentMsg.textContent = (this.liveAgentMsg.textContent ?? "") + event.token;
        this.lastAssistantText = this.liveAgentMsg.textContent ?? "";
        this.scrollEnd();
        break;

      case "llm_end":
        if (this.thinkingEl) { this.thinkingEl.remove(); this.thinkingEl = null; }
        if (!this.liveAgentMsg && event.text.trim()) {
          const msg = this.append("agent-msg");
          msg.textContent = event.text;
          this.lastAssistantText = event.text;
        }
        this.liveAgentMsg = null;
        break;

      case "tool_start": {
        const card = this.append("tool-card running");
        card.innerHTML = `
          <div class="tool-head">
            <span class="spinner"></span>
            <span class="name">${escapeHtml(event.name)}</span>
          </div>
          <div class="tool-args">${escapeHtml(summarizeArgs(event.args))}</div>
        `;
        this.toolCards.set(event.id, card);
        break;
      }

      case "tool_end": {
        const card = this.toolCards.get(event.id);
        if (!card) break;
        card.classList.remove("running");
        card.classList.add("success");
        const head = card.querySelector(".tool-head");
        if (head) head.innerHTML = head.innerHTML.replace(
          /<span class="spinner"><\/span>/,
          '<span class="icon">✓</span>',
        );
        const out = document.createElement("div");
        out.className = "tool-output";
        if (isImageDataUrl(event.output)) {
          out.classList.add("image-output");
          const button = document.createElement("button");
          button.className = "tool-image-button";
          button.type = "button";
          button.textContent = "Open screenshot";
          button.addEventListener("click", () => this.openImageViewer(event.output));

          const image = document.createElement("img");
          image.className = "tool-image-thumb";
          image.src = event.output;
          image.alt = "Tool screenshot preview";
          image.addEventListener("click", () => this.openImageViewer(event.output));

          out.appendChild(button);
          out.appendChild(image);
        } else {
          out.textContent = truncate(event.output, 400);
        }
        card.appendChild(out);
        break;
      }

      case "tool_error": {
        const card = this.toolCards.get(event.id);
        if (!card) break;
        card.classList.remove("running");
        card.classList.add("error");
        const head = card.querySelector(".tool-head");
        if (head) head.innerHTML = head.innerHTML.replace(
          /<span class="spinner"><\/span>/,
          '<span class="icon">✗</span>',
        );
        const out = document.createElement("div");
        out.className = "tool-output error";
        out.textContent = event.error;
        card.appendChild(out);
        break;
      }

      case "agent_message": {
        // Usually already rendered via streaming tokens or llm_end.
        if (!this.liveAgentMsg && event.text.trim() && event.text !== this.lastAssistantText) {
          const msg = this.append("agent-msg");
          msg.textContent = event.text;
          this.lastAssistantText = event.text;
        }
        break;
      }

      case "run_note": {
        const note = this.append("run-note");
        note.textContent = event.text;
        break;
      }

      case "run_end": {
        const end = this.append(`run-end ${event.reason === "error" ? "error" : event.reason === "stopped" ? "stopped" : ""}`);
        end.textContent = endLabel(event.reason) + (event.error ? ` — ${event.error}` : "");
        break;
      }
    }
    this.scrollEnd();
  }

  private append(cls: string): HTMLElement {
    const div = document.createElement("div");
    div.className = `evt ${cls}`;
    this.el.appendChild(div);
    return div;
  }

  private scrollEnd(): void {
    this.el.scrollTop = this.el.scrollHeight;
  }

  private openImageViewer(src: string): void {
    this.imageViewerImage.src = src;
    this.imageViewer.classList.remove("hidden");
  }

  private closeImageViewer(): void {
    this.imageViewer.classList.add("hidden");
    this.imageViewerImage.src = "";
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]!));
}

function summarizeArgs(args: unknown): string {
  if (!args || typeof args !== "object") return "";
  const obj = args as Record<string, unknown>;
  const parts: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    let s = typeof v === "string" ? v : JSON.stringify(v);
    if (s && s.length > 50) s = s.slice(0, 50) + "…";
    parts.push(`${k}: ${s}`);
  }
  return parts.join("  ");
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + "…" : s;
}

function endLabel(reason: string): string {
  switch (reason) {
    case "done": return "Task complete";
    case "stopped": return "Stopped";
    case "max_steps": return "Reached max steps";
    case "error": return "Error";
    default: return reason;
  }
}

function isImageDataUrl(value: string): boolean {
  return value.startsWith("data:image/");
}
