// "Jump to a chart": a selector above the cards of a page with several charts.
import { h } from "./dom";

/** The selector for `cards` (drawn cards, each with an id and an h2); null when there are fewer than two, or on a
 * rotating screen (an accepted `?rotate=`; an invalid one starts no rotation), which nobody works. Only "Go"
 * moves (focus, then scroll): changing the choice does nothing, so the list can be read through by keyboard. */
export function renderSeriesIndex(cards: HTMLElement[], rotating: boolean): HTMLElement | null {
  if (cards.length < 2 || rotating) return null;
  for (const card of cards) card.tabIndex = -1;
  const select = h("select", { id: "go-chart" },
    cards.map((card) => h("option", { value: card.id }, card.querySelector("h2")?.textContent ?? card.id)));
  const go = h("button", { type: "button" }, "Go");
  go.addEventListener("click", () => {
    const card = cards.find((item) => item.id === select.value);
    card?.focus({ preventScroll: true });
    card?.scrollIntoView();
  });
  return h("div", { class: "series-index" }, h("label", { for: "go-chart" }, "Jump to a chart"), select, go);
}
