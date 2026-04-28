/**
 * Wire protocol between sidepanel (agent) and background (executor).
 * All browser actions flow: tool → chrome.runtime.sendMessage → background.
 */

export type PageNode = {
  id: string;
  backendNodeId: number;
  role: string;
  name?: string;
  value?: string;
  description?: string;
  disabled?: boolean;
  checked?: boolean | "mixed";
  expanded?: boolean;
  selected?: boolean;
  focused?: boolean;
  required?: boolean;
};

export type PageState = {
  url: string;
  title: string;
  nodes: PageNode[];
  timestamp: number;
};

export type ClickParams = { elementId: string };
export type TypeParams = { elementId: string; text: string; clearFirst?: boolean; submit?: boolean };
export type ScrollParams = { direction: "up" | "down" | "top" | "bottom"; amount?: number };
export type NavigateParams = { url: string };
export type PressKeyParams = { key: string };
export type SelectParams = { elementId: string; value: string };
export type WaitParams = { ms?: number };
export type BatchAction =
  | ({ type: "type" } & TypeParams)
  | ({ type: "click" } & ClickParams)
  | ({ type: "select" } & SelectParams)
  | ({ type: "press_key" } & PressKeyParams)
  | ({ type: "wait" } & WaitParams);
export type BatchActionsParams = { actions: BatchAction[] };

export type ActionResult =
  | { ok: true; detail?: string }
  | { ok: false; error: string };

export type BgRequest =
  | { type: "GET_ACTIVE_TAB" }
  | { type: "GET_PAGE_STATE"; tabId: number }
  | { type: "TAKE_SCREENSHOT"; tabId: number }
  | { type: "CANCEL_ACTIVE_ACTIONS" }
  | { type: "CLICK"; tabId: number; params: ClickParams }
  | { type: "TYPE"; tabId: number; params: TypeParams }
  | { type: "SCROLL"; tabId: number; params: ScrollParams }
  | { type: "NAVIGATE"; tabId: number; params: NavigateParams }
  | { type: "PRESS_KEY"; tabId: number; params: PressKeyParams }
  | { type: "SELECT"; tabId: number; params: SelectParams }
  | { type: "BATCH_ACTIONS"; tabId: number; params: BatchActionsParams }
  | { type: "WAIT"; params: WaitParams }
  | { type: "HIGHLIGHT"; tabId: number; elementId: string };

export type BgResponse<T = unknown> = { ok: true; data: T } | { ok: false; error: string };
