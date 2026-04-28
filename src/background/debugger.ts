/**
 * Thin promise wrapper around chrome.debugger. One debugger session per tab,
 * reused across CDP calls. Auto-detaches when the tab closes.
 */

const attached = new Set<number>();

chrome.tabs.onRemoved.addListener((tabId) => attached.delete(tabId));
chrome.debugger.onDetach.addListener((source) => {
  if (source.tabId !== undefined) attached.delete(source.tabId);
});

export async function attach(tabId: number): Promise<void> {
  if (attached.has(tabId)) return;
  await new Promise<void>((resolve, reject) => {
    chrome.debugger.attach({ tabId }, "1.3", () => {
      const err = chrome.runtime.lastError;
      if (err) return reject(new Error(err.message));
      attached.add(tabId);
      resolve();
    });
  });
  await send(tabId, "DOM.enable");
  await send(tabId, "Accessibility.enable");
  await send(tabId, "Runtime.enable");
}

export async function detach(tabId: number): Promise<void> {
  if (!attached.has(tabId)) return;
  await new Promise<void>((resolve) => {
    chrome.debugger.detach({ tabId }, () => {
      attached.delete(tabId);
      resolve();
    });
  });
}

export function send<T = unknown>(
  tabId: number,
  method: string,
  params: Record<string, unknown> = {},
): Promise<T> {
  return new Promise((resolve, reject) => {
    chrome.debugger.sendCommand({ tabId }, method, params, (result) => {
      const err = chrome.runtime.lastError;
      if (err) return reject(new Error(`${method}: ${err.message}`));
      resolve(result as T);
    });
  });
}
