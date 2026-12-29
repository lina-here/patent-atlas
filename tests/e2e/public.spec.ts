import { test, expect } from "./fixtures";
import { readFileSync } from "node:fs";

// Going public (j63, Lina's rules): the WIPO citation and disclaimer on every page; the methods line verbatim; credit
// "Lina" only; no download buttons or links to raw data files.

const provenance = readFileSync("site/src/provenance.ts", "utf8");
const DISCLAIMER = /^export const DISCLAIMER =\s*"([^"]+)";/m.exec(provenance)![1];
// Lina's wording, verbatim: the test holds its own copy so a change to the site text fails here
const METHODS_LINE = "Built with the help of AI coding tools. No AI runs on this site or produces its figures; every figure comes from WIPO, the World Bank or a patent office's own publication, is linked to its source, and the WIPO figures are checked against WIPO's published values.";

const PAGES = ["/", "/methods.html", "/about.html", "/methods.html#versions", "/embed.html?chart=world-trend", "/?view=wallboard", "/embed.html?chart=treemap", "/?view=smes"];
/** Pages whose figures are not WIPO Statistics Database figures, each with the element that shows it has drawn: they cite
 * their own sources (the SMEs page: offices' and WIPO's publications, each linked), so the database is not named there. */
const NOT_DATABASE_PAGES: Record<string, string> = { "/?view=smes": ".sme-checked" };

for (const path of PAGES) {
  test(`${path}: names the WIPO Statistics Database and carries WIPO's disclaimer; no download or raw-data link`, async ({ page }) => {
    await page.goto(path);
    if (Object.hasOwn(NOT_DATABASE_PAGES, path)) await expect(page.locator(NOT_DATABASE_PAGES[path])).toBeVisible();
    else await expect(page.locator("body")).toContainText("WIPO Statistics Database");
    await expect(page.locator("body")).toContainText(DISCLAIMER);
    expect(await page.locator("a[download]").count()).toBe(0);
    const hrefs = await page.locator("a[href]").evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
    expect(hrefs.filter((href) => /(^|\/)data\/.*\.json|^blob:|^data:/.test(href))).toEqual([]);
  });
}

/** Tools not yet public (owner decision): no same-origin link may reach them. Checked on the resolved URL, so an outside
 * office's fee page passes. Path fragments joined at run time. */
const UNPUBLISHED_PATH = new RegExp(
  ["calculator", ["cost", "map"].join("[-_]?"), "costs", "map\\.html", "view=(fees|costs|calculator)"].join("|"),
);

for (const path of PAGES) {
  test(`${path}: no link to unpublished tools; the header fee label is plain text`, async ({ page }) => {
    await page.goto(path);
    if (Object.hasOwn(NOT_DATABASE_PAGES, path)) await expect(page.locator(NOT_DATABASE_PAGES[path])).toBeVisible();
    else await expect(page.locator("body")).toContainText("WIPO Statistics Database");
    const origin = new URL(page.url()).origin;
    const urls = await page.locator("a[href]").evaluateAll((links) =>
      links.map((link) => new URL(link.getAttribute("href") ?? "", document.baseURI).href));
    const internal = urls.map((url) => new URL(url)).filter((url) => url.origin === origin);
    expect(internal.filter((url) => UNPUBLISHED_PATH.test(`${url.pathname}${url.search}`.toLowerCase())).map((url) => url.href)).toEqual([]);
    const status = page.locator(".fee-status");
    if (await page.locator(".site-nav").count()) await expect(status).toHaveCount(1);
    for (const element of await status.all()) {
      await expect(element).toHaveAttribute("href", "https://lina-here.github.io/patent-fee-calculator/");
      await expect(element.locator("small")).toHaveText("Under development");
    }
  });
}

test("methods page shows the AI methods line verbatim", async ({ page }) => {
  await page.goto("/methods.html");
  await expect(page.locator(".methods-made")).toHaveText(METHODS_LINE);
});

test("the site credits Lina only", async ({ page }) => {
  await page.goto("/about.html");
  await expect(page.locator("#author")).toContainText("Developed and maintained by Lina.");
  await expect(page.locator("body")).not.toContainText("Na Li");
  await expect(page.locator("a[href^='mailto:']")).toHaveCount(0);
});
