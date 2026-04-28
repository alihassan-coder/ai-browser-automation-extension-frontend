import type { PageNode, PageState } from "@/shared/protocol";
import { attach, send } from "./debugger";

/**
 * Per-tab mapping of stable element id (e0, e1, ...) → CDP backendNodeId.
 * Refreshed every time getPageState runs, so ids are only valid for the
 * most recent snapshot — the agent always acts on the freshest page.
 */
const tabIdMaps = new Map<number, Map<string, number>>();

const SKIP_ROLES = new Set([
  "none",
  "generic",
  "GenericContainer",
  "InlineTextBox",
  "StaticText",
  "LineBreak",
  "paragraph",
  "Section",
  "group",
  "LayoutTableCell",
  "LayoutTableRow",
  "LayoutTable",
]);

const KEEP_ROLES = new Set([
  "button",
  "link",
  "textbox",
  "searchbox",
  "checkbox",
  "radio",
  "combobox",
  "menuitem",
  "tab",
  "switch",
  "slider",
  "spinbutton",
  "option",
  "menuitemcheckbox",
  "menuitemradio",
  "heading",
  "img",
  "navigation",
  "main",
  "form",
  "listitem",
  "row",
  "cell",
  "dialog",
  "alert",
  "toolbar",
  "menu",
  "tree",
  "treeitem",
]);

type AXProperty = { name: string; value?: { value?: unknown } };
type AXNode = {
  nodeId: string;
  backendDOMNodeId?: number;
  role?: { value?: string };
  name?: { value?: string };
  value?: { value?: unknown };
  description?: { value?: string };
  properties?: AXProperty[];
};

export async function getPageState(tabId: number): Promise<PageState> {
  await attach(tabId);

  const { nodes } = await send<{ nodes: AXNode[] }>(tabId, "Accessibility.getFullAXTree", {
    depth: -1,
  });

  const tab = await chrome.tabs.get(tabId);
  const { simplified, idMap } = simplify(nodes);
  tabIdMaps.set(tabId, idMap);

  return {
    url: tab.url ?? "",
    title: tab.title ?? "",
    nodes: simplified,
    timestamp: Date.now(),
  };
}

export function resolveElementId(tabId: number, elementId: string): number | undefined {
  return tabIdMaps.get(tabId)?.get(elementId);
}

function simplify(nodes: AXNode[]): { simplified: PageNode[]; idMap: Map<string, number> } {
  const simplified: PageNode[] = [];
  const idMap = new Map<string, number>();
  let index = 0;

  for (const node of nodes) {
    const role = node.role?.value ?? "";
    const name = str(node.name?.value);
    const value = str(node.value?.value);
    const description = str(node.description?.value);
    const backendNodeId = node.backendDOMNodeId;

    if (!backendNodeId) continue;
    if (SKIP_ROLES.has(role)) continue;
    if (!KEEP_ROLES.has(role) && !name && !value) continue;

    const id = `e${index++}`;
    const entry: PageNode = { id, backendNodeId, role };
    if (name) entry.name = truncate(name, 120);
    if (value) entry.value = truncate(value, 120);
    if (description) entry.description = truncate(description, 120);

    if (node.properties) {
      for (const p of node.properties) {
        const v = p.value?.value;
        switch (p.name) {
          case "disabled": if (v) entry.disabled = true; break;
          case "checked": if (v !== undefined) entry.checked = v as boolean | "mixed"; break;
          case "expanded": if (v !== undefined) entry.expanded = Boolean(v); break;
          case "selected": if (v !== undefined) entry.selected = Boolean(v); break;
          case "focused": if (v) entry.focused = true; break;
          case "required": if (v) entry.required = true; break;
        }
      }
    }

    simplified.push(entry);
    idMap.set(id, backendNodeId);
  }

  return { simplified, idMap };
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function truncate(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + "…" : s;
}
