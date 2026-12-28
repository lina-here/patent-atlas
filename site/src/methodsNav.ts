// Methods page reading aids: find a topic in the contents list, open or close every box, move focus to the section a
// contents link names, and keep old addresses landing. The find box filters the list only, never the text.

import { hashId, openTo } from "./boxes";
import { h } from "./dom";

/** Anchors of removed sections that old links still name, and where they land now. */
const OLD_ANCHORS: Record<string, string> = { dashboard: "key-figures-embed" };

/** Focus without scrolling: the fragment navigation or openTo does the one scroll. */
function focusTarget(id: string): void {
  const target = document.getElementById(id);
  if (!target) return;
  target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
}

function followOldAnchor(): void {
  const id = OLD_ANCHORS[hashId(location.hash)];
  if (!id) return;
  history.replaceState(null, "", `#${id}`);
  openTo(id, true);
  focusTarget(id);
}

/** Call once the boxes are drawn and listened to. */
export function followOldAnchors(): void {
  window.addEventListener("hashchange", followOldAnchor);
  followOldAnchor();
}

function matchText(query: string, count: number): string {
  if (!query) return "";
  if (!count) return "No headings match. Try another word.";
  return `${count} matching ${count === 1 ? "topic" : "topics"}`;
}

/** The contents column: find box, result line, list of section links. */
export function contentsNav(entries: { id: string; title: string }[]): HTMLElement {
  const items = entries.map((entry) => h("li", {}, h("a", { href: `#${entry.id}` }, entry.title)));
  const field = h("input", { id: "find-topic", type: "search", placeholder: "Search headings", autocomplete: "off" });
  const status = h("p", { class: "match", role: "status" });
  const list = h("ul", {}, items);
  const scroller = h("div", { class: "toc-scroll", role: "region", "aria-label": "Topics" }, list);
  // a tab stop only while the list scrolls in its own box (narrow screens), so a keyboard can scroll it
  const markScrollable = (): void => {
    if (scroller.scrollHeight > scroller.clientHeight) scroller.tabIndex = 0;
    else scroller.removeAttribute("tabindex");
  };
  const observer = new ResizeObserver(markScrollable);
  observer.observe(scroller);
  observer.observe(list);
  const nav = h("nav", { class: "toc", "aria-label": "On this page" },
    h("label", { class: "find-label", for: "find-topic" }, "Find a topic"),
    field,
    status,
    scroller);
  const filter = (): void => {
    const query = field.value.trim().toLowerCase();
    for (const item of items) item.hidden = !(item.textContent ?? "").toLowerCase().includes(query);
    status.textContent = matchText(query, items.filter((item) => !item.hidden).length);
  };
  field.addEventListener("input", filter);
  field.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      field.value = "";
      filter();
    } else if (event.key === "Enter" && field.value.trim()) {
      event.preventDefault();
      items.find((item) => !item.hidden)?.querySelector("a")?.click();
    }
  });
  nav.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest("a") : null;
    // a modified click opens another tab: this one keeps its focus
    if (!link || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const id = hashId(link.getAttribute("href") ?? "#");
    openTo(id, false);
    focusTarget(id);
  });
  return nav;
}

/** "Expand all", or "Collapse all" while every box is open; follows boxes opened or closed by any other means. */
export function expandButton(boxes: HTMLDetailsElement[]): HTMLButtonElement {
  const button = h("button", { type: "button", class: "expand" });
  const sync = (): void => {
    button.textContent = boxes.every((box) => box.open) ? "Collapse all" : "Expand all";
  };
  button.addEventListener("click", () => {
    const open = boxes.some((box) => !box.open);
    for (const box of boxes) box.open = open;
    sync();
  });
  for (const box of boxes) box.addEventListener("toggle", sync);
  sync();
  return button;
}
