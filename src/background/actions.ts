import type {
  BatchAction,
  BatchActionsParams,
  ClickParams,
  NavigateParams,
  PressKeyParams,
  ScrollParams,
  SelectParams,
  TypeParams,
  WaitParams,
} from "@/shared/protocol";
import { attach, send } from "./debugger";
import { resolveElementId } from "./page-state";

/**
 * Actions target elements by backendNodeId (from the accessibility snapshot).
 * This is more reliable than text matching: the id points at the exact node
 * the agent saw, regardless of duplicates or DOM changes to siblings.
 */

type Point = { x: number; y: number };
export type CancellationContext = { generation: number; getGeneration: () => number };

function throwIfCancelled(context: CancellationContext): void {
  if (context.generation !== context.getGeneration()) {
    throw new Error("Agent run stopped.");
  }
}

async function centerOf(tabId: number, backendNodeId: number): Promise<Point> {
  await send(tabId, "DOM.scrollIntoViewIfNeeded", { backendNodeId });
  const { model } = await send<{ model: { content: number[]; width: number; height: number } }>(
    tabId,
    "DOM.getBoxModel",
    { backendNodeId },
  );
  const [x1, y1, x2, , , y3] = model.content;
  return { x: (x1 + x2) / 2, y: (y1 + y3) / 2 };
}

async function resolveObjectId(tabId: number, backendNodeId: number): Promise<string> {
  const { object } = await send<{ object: { objectId: string } }>(tabId, "DOM.resolveNode", {
    backendNodeId,
  });
  return object.objectId;
}

function requireBackendId(tabId: number, elementId: string): number {
  const id = resolveElementId(tabId, elementId);
  if (!id) {
    throw new Error(
      `Unknown element id "${elementId}". Call read_page first, then use an id from the snapshot.`,
    );
  }
  return id;
}

// ─── Click ─────────────────────────────────────────────────────────────
export async function click(tabId: number, p: ClickParams): Promise<string> {
  await attach(tabId);
  const backendNodeId = requireBackendId(tabId, p.elementId);
  const { x, y } = await centerOf(tabId, backendNodeId);

  await send(tabId, "Input.dispatchMouseEvent", {
    type: "mouseMoved",
    x,
    y,
    button: "none",
  });
  await send(tabId, "Input.dispatchMouseEvent", {
    type: "mousePressed",
    x,
    y,
    button: "left",
    clickCount: 1,
  });
  await send(tabId, "Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x,
    y,
    button: "left",
    clickCount: 1,
  });

  return `clicked ${p.elementId} at (${Math.round(x)}, ${Math.round(y)})`;
}

// ─── Type ──────────────────────────────────────────────────────────────
export async function typeText(tabId: number, p: TypeParams): Promise<string> {
  await attach(tabId);
  const backendNodeId = requireBackendId(tabId, p.elementId);

  await send(tabId, "DOM.scrollIntoViewIfNeeded", { backendNodeId });
  const objectId = await resolveObjectId(tabId, backendNodeId);

  await send(tabId, "Runtime.callFunctionOn", {
    objectId,
    functionDeclaration: "function(){this.focus&&this.focus();}",
    silent: true,
  });

  if (p.clearFirst !== false) {
    await send(tabId, "Runtime.callFunctionOn", {
      objectId,
      functionDeclaration: `function(){
        if (this.isContentEditable) { this.textContent = ''; }
        else if ('value' in this) {
          const setter = Object.getOwnPropertyDescriptor(
            this.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype,
            'value'
          )?.set;
          setter ? setter.call(this, '') : (this.value = '');
          this.dispatchEvent(new Event('input', { bubbles: true }));
        }
      }`,
      silent: true,
    });
  }

  await send(tabId, "Input.insertText", { text: p.text });

  if (p.submit) {
    await dispatchKey(tabId, "Enter");
  }

  return `typed ${JSON.stringify(p.text)} into ${p.elementId}${p.submit ? " + Enter" : ""}`;
}

// ─── Scroll ────────────────────────────────────────────────────────────
export async function scroll(tabId: number, p: ScrollParams): Promise<string> {
  const amount = p.amount ?? 500;
  const [result] = await chrome.scripting.executeScript({
    target: { tabId },
    func: (dir: string, px: number) => {
      switch (dir) {
        case "up": window.scrollBy({ top: -px, behavior: "smooth" }); break;
        case "down": window.scrollBy({ top: px, behavior: "smooth" }); break;
        case "top": window.scrollTo({ top: 0, behavior: "smooth" }); break;
        case "bottom": window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }); break;
      }
      return { y: window.scrollY, max: document.body.scrollHeight };
    },
    args: [p.direction, amount],
  });
  const { y, max } = result.result as { y: number; max: number };
  return `scrolled ${p.direction} → y=${y}/${max}`;
}

// ─── Navigate ──────────────────────────────────────────────────────────
export async function navigate(tabId: number, p: NavigateParams): Promise<string> {
  const url = /^https?:\/\//i.test(p.url) ? p.url : `https://${p.url}`;
  await chrome.tabs.update(tabId, { url });

  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      chrome.tabs.onUpdated.removeListener(listener);
      resolve();
    }, 15000);
    const listener = (id: number, info: chrome.tabs.TabChangeInfo) => {
      if (id === tabId && info.status === "complete") {
        clearTimeout(timer);
        chrome.tabs.onUpdated.removeListener(listener);
        resolve();
      }
    };
    chrome.tabs.onUpdated.addListener(listener);
  });

  return `navigated to ${url}`;
}

// ─── Press Key ─────────────────────────────────────────────────────────
export async function pressKey(tabId: number, p: PressKeyParams): Promise<string> {
  await attach(tabId);
  await dispatchKey(tabId, p.key);
  return `pressed ${p.key}`;
}

async function dispatchKey(tabId: number, key: string): Promise<void> {
  const meta = keyMeta(key);
  await send(tabId, "Input.dispatchKeyEvent", {
    type: "keyDown",
    key: meta.key,
    code: meta.code,
    windowsVirtualKeyCode: meta.keyCode,
    nativeVirtualKeyCode: meta.keyCode,
    text: meta.text,
    unmodifiedText: meta.text,
  });
  await send(tabId, "Input.dispatchKeyEvent", {
    type: "keyUp",
    key: meta.key,
    code: meta.code,
    windowsVirtualKeyCode: meta.keyCode,
    nativeVirtualKeyCode: meta.keyCode,
  });
}

function keyMeta(key: string): { key: string; code: string; keyCode: number; text: string } {
  const map: Record<string, { code: string; keyCode: number; text: string }> = {
    Enter: { code: "Enter", keyCode: 13, text: "\r" },
    Tab: { code: "Tab", keyCode: 9, text: "" },
    Escape: { code: "Escape", keyCode: 27, text: "" },
    Backspace: { code: "Backspace", keyCode: 8, text: "" },
    Delete: { code: "Delete", keyCode: 46, text: "" },
    ArrowUp: { code: "ArrowUp", keyCode: 38, text: "" },
    ArrowDown: { code: "ArrowDown", keyCode: 40, text: "" },
    ArrowLeft: { code: "ArrowLeft", keyCode: 37, text: "" },
    ArrowRight: { code: "ArrowRight", keyCode: 39, text: "" },
    Space: { code: "Space", keyCode: 32, text: " " },
  };
  const meta = map[key] ?? { code: `Key${key.toUpperCase()}`, keyCode: key.toUpperCase().charCodeAt(0), text: key };
  return { key, ...meta };
}

// ─── Select ────────────────────────────────────────────────────────────
export async function selectOption(tabId: number, p: SelectParams): Promise<string> {
  await attach(tabId);
  const backendNodeId = requireBackendId(tabId, p.elementId);
  const objectId = await resolveObjectId(tabId, backendNodeId);

  await send(tabId, "Runtime.callFunctionOn", {
    objectId,
    functionDeclaration: `function(v){
      this.value = v;
      this.dispatchEvent(new Event('input', { bubbles: true }));
      this.dispatchEvent(new Event('change', { bubbles: true }));
    }`,
    arguments: [{ value: p.value }],
    silent: true,
  });

  return `selected ${JSON.stringify(p.value)} in ${p.elementId}`;
}

// ─── Wait ──────────────────────────────────────────────────────────────
export async function wait(p: WaitParams): Promise<string> {
  const ms = Math.min(p.ms ?? 1500, 10000);
  await new Promise((r) => setTimeout(r, ms));
  return `waited ${ms}ms`;
}

export async function waitWithCancellation(
  p: WaitParams,
  context: CancellationContext,
): Promise<string> {
  const ms = Math.min(p.ms ?? 1500, 10000);
  const startedAt = Date.now();

  while (Date.now() - startedAt < ms) {
    throwIfCancelled(context);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }

  throwIfCancelled(context);
  return `waited ${ms}ms`;
}

export async function batchActions(
  tabId: number,
  p: BatchActionsParams,
  context: CancellationContext,
): Promise<string> {
  const results: string[] = [];

  for (const action of p.actions) {
    throwIfCancelled(context);
    results.push(await executeBatchAction(tabId, action, context));
  }

  return `batch executed ${p.actions.length} action(s): ${results.join(" | ")}`;
}

async function executeBatchAction(
  tabId: number,
  action: BatchAction,
  context: CancellationContext,
): Promise<string> {
  throwIfCancelled(context);

  switch (action.type) {
    case "type":
      return await typeText(tabId, action);
    case "click":
      return await click(tabId, action);
    case "select":
      return await selectOption(tabId, action);
    case "press_key":
      return await pressKey(tabId, action);
    case "wait":
      return await waitWithCancellation(action, context);
    default: {
      const exhaustiveCheck: never = action;
      return exhaustiveCheck;
    }
  }
}

// ─── Screenshot ────────────────────────────────────────────────────────
export async function screenshot(): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    chrome.tabs.captureVisibleTab({ format: "jpeg", quality: 60 }, (dataUrl) => {
      const err = chrome.runtime.lastError;
      if (err || !dataUrl) return reject(new Error(err?.message ?? "screenshot failed"));
      resolve(dataUrl);
    });
  });
}
