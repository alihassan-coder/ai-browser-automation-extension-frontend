import type { BgRequest, BgResponse } from "@/shared/protocol";
import { getPageState, resolveElementId } from "./page-state";
import { attach, send } from "./debugger";
import {
  batchActions,
  type CancellationContext,
  click,
  navigate,
  pressKey,
  screenshot,
  scroll,
  selectOption,
  typeText,
  waitWithCancellation,
} from "./actions";

let actionGeneration = 0;

chrome.action.onClicked.addListener((tab) => {
  if (tab.id !== undefined) chrome.sidePanel.open({ tabId: tab.id });
});

chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(() => { /* older Chrome versions — ignore */ });

chrome.runtime.onMessage.addListener(
  (message: BgRequest, _sender, sendResponse: (r: BgResponse) => void) => {
    handle(message)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err: Error) => sendResponse({ ok: false, error: err.message }));
    return true; // keep the channel open for the async reply
  },
);

async function handle(msg: BgRequest): Promise<unknown> {
  const context: CancellationContext = {
    generation: actionGeneration,
    getGeneration: () => actionGeneration,
  };

  switch (msg.type) {
    case "GET_ACTIVE_TAB": {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab?.id) throw new Error("No active tab");
      return { tabId: tab.id, url: tab.url, title: tab.title };
    }
    case "CANCEL_ACTIVE_ACTIONS":
      actionGeneration += 1;
      return { cancelled: true };
    case "GET_PAGE_STATE":
      return await getPageState(msg.tabId);
    case "TAKE_SCREENSHOT":
      return { dataUrl: await screenshot() };
    case "CLICK":
      return { detail: await click(msg.tabId, msg.params) };
    case "TYPE":
      return { detail: await typeText(msg.tabId, msg.params) };
    case "SCROLL":
      return { detail: await scroll(msg.tabId, msg.params) };
    case "NAVIGATE":
      return { detail: await navigate(msg.tabId, msg.params) };
    case "PRESS_KEY":
      return { detail: await pressKey(msg.tabId, msg.params) };
    case "SELECT":
      return { detail: await selectOption(msg.tabId, msg.params) };
    case "BATCH_ACTIONS":
      return { detail: await batchActions(msg.tabId, msg.params, context) };
    case "WAIT":
      return { detail: await waitWithCancellation(msg.params, context) };
    case "HIGHLIGHT": {
      const backendNodeId = resolveElementId(msg.tabId, msg.elementId);
      if (!backendNodeId) return { ok: true };
      try {
        await attach(msg.tabId);
        const { model } = await send<{ model: { content: number[] } }>(
          msg.tabId, "DOM.getBoxModel", { backendNodeId },
        );
        const [x1, y1, x2, , , y3] = model.content;
        await chrome.tabs.sendMessage(msg.tabId, {
          type: "HIGHLIGHT_BOX",
          x: x1, y: y1, width: x2 - x1, height: y3 - y1,
          label: msg.elementId,
        }).catch(() => { /* may not be loaded on some pages */ });
      } catch { /* box model unavailable — skip */ }
      return { ok: true };
    }
  }
}
