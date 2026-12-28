// The overview's chart sections: a head before each section's first card, and the index that links them.
import { h } from "./dom";

const CHAPTERS = [
  { id: "map", label: "World map", charts: ["world-map"] },
  { id: "trends", label: "Global trends", charts: ["world-trend", "pct-world-trend"] },
  { id: "origins", label: "Origin rankings", charts: ["top-origins", "fastest-growers", "rank-race", "continent-share"] },
  { id: "shares", label: "Shares and growth", charts: ["treemap", "share-shift", "size-growth"] },
  { id: "monthly", label: "Monthly PCT filings", charts: ["pct-monthly"] },
];
const INDEX_ID = "chart-index";

/** Decoration: the section's number is left out of the link and heading names. */
const numberMark = (position: number): HTMLElement => h("span", { "aria-hidden": "true" }, String(position + 1).padStart(2, "0"));

/** For a grid with its cards drawn: adds the section heads and, before the grid, the index; cards and heads can take
 * focus as link targets. A section with no card gets neither head nor link. */
export function addChapters(grid: HTMLElement): void {
  const cards = [...grid.querySelectorAll<HTMLElement>(":scope > [data-chart]")];
  for (const card of cards) card.tabIndex = -1;
  const links = CHAPTERS.flatMap(({ id, label, charts }, position) => {
    const first = cards.find((card) => charts.includes(card.dataset.chart ?? ""));
    if (!first) return [];
    first.before(h("div", { id, class: "chapter", tabindex: "-1" },
      h("h2", {}, numberMark(position), label),
      h("a", { href: `#${INDEX_ID}` }, "Chart index")));
    return [h("a", { href: `#${id}` }, numberMark(position), label)];
  });
  if (links.length === 0) return;
  grid.before(h("nav", { id: INDEX_ID, class: "chart-index", "aria-label": "Chart index", tabindex: "-1" }, links));
}
