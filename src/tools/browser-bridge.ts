import type { BgRequest, BgResponse } from "@/shared/protocol";

/**
 * Send a typed request to the background service worker and unwrap the response.
 * Tools call this — never chrome.runtime.sendMessage directly — so error
 * handling and typing stay in one place.
 */
export async function call<T>(request: BgRequest, signal?: AbortSignal): Promise<T> {
  if (signal?.aborted) {
    throw new Error("Agent run stopped.");
  }

  const response = await new Promise<BgResponse<T>>((resolve) => {
    const handleAbort = () => {
      resolve({ ok: false, error: "Agent run stopped." });
    };

    signal?.addEventListener("abort", handleAbort, { once: true });
    chrome.runtime.sendMessage(request, (r) => {
      signal?.removeEventListener("abort", handleAbort);
      if (chrome.runtime.lastError) {
        resolve({ ok: false, error: chrome.runtime.lastError.message ?? "runtime error" });
      } else {
        resolve(r);
      }
    });
  });

  if (!response.ok) throw new Error(response.error);
  return response.data;
}
