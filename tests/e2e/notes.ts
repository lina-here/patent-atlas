import type { Locator } from "@playwright/test";

/** Opens the card's "Notes and sources" details (closed by default) so its lines can be asserted visible. */
export async function openNotes(card: Locator): Promise<void> {
  const details = card.locator("details.card-details");
  if (!(await details.evaluate((element: HTMLDetailsElement) => element.open))) await details.locator("> summary").click();
}
