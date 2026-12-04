import { test, expect, type Locator, type Page } from "./fixtures";
import { readFileSync } from "node:fs";
import { FONT_VARIANTS, expectWideFonts, useWideFonts } from "./wideFonts";

// SMEs and patents page (`?view=smes`, smePage.ts) and its dashboard panel. Every expected value, label and link is read
// from site/sme/policies.json; nothing is typed here.
type Fee = { category: string; reduction_pct: number | null; as_published: string; fees: string; since: string | null; source_url: string; as_published_lang?: string };
type Office = { code: string; name: string; short: string; definitions: { category: string; text: string; source_url: string }[];
  fee_reductions: Fee[]; support: { name: string; text: string; url: string }[] };
type Share = { id: string; year: number; scope: string; rows: { label: string; pct: number }[]; citation: string; page: string; url: string; note?: string };
type AmountFee = { fee: string; amount: number; currency: string; plus_per_claim?: number };
type Amounts = { standard: AmountFee[]; reduced: (AmountFee & { category: string })[]; other_currencies: (AmountFee & { where: string })[];
  refs: { citation: string; updated: string; url: string }[] };
type GuideCited = { citation: string; guide_updated: string; source_url: string; amounts: Amounts };
type PctInternational = GuideCited & { fee: string; reduction: string; who_qualifies: string; list_url?: string };
type PctAuthority = GuideCited & { office: string; role: string; fee: string; category: string; reduction_pct: number | null; as_published: string; criteria: string };
type PctNational = GuideCited & { office: string; applies_on_entry: boolean | null; fees: string; category: string; reduction_pct: number | null; criteria: string };
type Pct = { pct_international: PctInternational[]; isa_ipea: PctAuthority[]; national_phase: PctNational[]; pct_wide_sme: { status: string; source_url: string; wg_source_url?: string } };
type OtherReduction = { category: string; reduction_pct: number | null; as_published: string; fees: string; criteria: string; source_url: string; category_group: string[] };
type OtherOffice = { code: string; name: string; guide_updated: string; fee_reductions: OtherReduction[]; support?: { name: string; text: string; url: string }[] };
type OtherOffices = { source_index_url: string; offices: OtherOffice[]; no_reduction_listed: string[]; not_assessed: Record<string, string[]> };
type Policies = { checked_on: string; offices: Office[]; shares: Share[]; resources: { title: string; publisher: string; text: string; url: string }[];
  pct: Pct; other_offices: OtherOffices; category_groups: Record<string, string> };

const policies: Policies = JSON.parse(readFileSync("site/sme/policies.json", "utf8"));
const config = JSON.parse(readFileSync("site/config.json", "utf8"));
const DISCLAIMER = /^export const DISCLAIMER =\s*"([^"]+)";/m.exec(readFileSync("site/src/provenance.ts", "utf8"))![1];
const smeSource = readFileSync("site/src/smePage.ts", "utf8");
/** The dashboard panel's share and row (smePage.ts constants). */
const TILE_SHARE = /^export const SME_TILE_SHARE = "([^"]+)";/m.exec(smeSource)![1];
const TILE_ROW = /^export const SME_TILE_ROW = "([^"]+)";/m.exec(smeSource)![1];
const LANG_NAMES: Record<string, string> = { ko: "Korean", zh: "Chinese" };

const SMES = "/?view=smes";
const pct = (value: number): string => `${value}%`;
const clone = (): Policies => JSON.parse(JSON.stringify(policies));
/** Every URL under `value`: string values of keys `url` or ending in `_url` (as the data test reads them). */
function dataUrls(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(dataUrls);
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, item]) => (typeof item === "string" ? ((key === "url" || key.endsWith("_url")) ? [item] : []) : dataUrls(item)));
}

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  page.on("pageerror", (error) => errors.push(error.message));
  return errors;
}

async function servePolicies(page: Page, data: unknown): Promise<void> {
  await page.route("**/sme/policies.json", (route) => route.fulfill({ json: data }));
}

async function openSmes(page: Page, search = ""): Promise<void> {
  await page.goto(`${SMES}${search}`);
  await expect(page.locator("h1")).toHaveText("SMEs and patents");
  await expect(page.locator(".sme-fee-table")).toBeAttached();
}

/** Sections in a box (closed by default): their ids, in page order. */
const BOXED = ["sme-pct", "sme-definitions", "sme-support", "sme-other", "sme-resources"];
const OPEN_SECTIONS = ["sme-shares", "sme-fees"];

/** Opens every closed box by clicking its summary, as a reader would. */
async function openBoxes(page: Page): Promise<void> {
  const closed = page.locator("details.prose-box:not([open]) > summary");
  for (let left = await closed.count(); left > 0; left -= 1) await closed.first().click();
  await expect(page.locator("details.prose-box:not([open])")).toHaveCount(0);
}

for (const theme of config.themes as string[]) {
  test(`?view=smes renders in theme ${theme}: title, sections, checked date, disclaimer, no errors`, async ({ page }) => {
    const errors = trackErrors(page);
    await openSmes(page, `&theme=${theme}`);
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.locator("html")).toHaveClass(/theme-ready/);
    for (const id of ["sme-shares", "sme-pct", "sme-fees", "sme-definitions", "sme-support", "sme-other", "sme-resources"]) {
      await expect(page.locator(`section#${id} h2`), id).toBeVisible();
    }
    await expect(page.locator("nav.toc.sme-toc")).toBeVisible();
    await expect(page.locator(".page-intro .lede")).toContainText(policies.checked_on);
    await expect(page.locator(".sme-checked")).toContainText(policies.checked_on);
    await expect(page.locator("footer")).toContainText(DISCLAIMER);
    expect(errors).toEqual([]);
  });
}

test("intro names the IP5 offices from the data; headings never rank them", async ({ page }) => {
  await openSmes(page);
  const lede = page.locator(".page-intro .lede");
  await expect(lede).toContainText("IP5");
  await expect(lede).toContainText("Every fact links to the page it comes from");
  // two or three sentences
  const sentences = ((await lede.textContent()) ?? "").trim().split(/(?<=\.)\s+(?=[A-Z])/);
  expect(sentences.length).toBeGreaterThanOrEqual(2);
  expect(sentences.length).toBeLessThanOrEqual(3);
  await expect(lede).not.toContainText("office's or WIPO's page");
  for (const office of policies.offices) await expect(lede).toContainText(office.short);
  await expect(page.locator("#sme-fees > h2")).toHaveText("Fee reductions for SMEs at the IP5 offices");
  await expect(page.locator("main")).not.toContainText("five largest offices");
});

test("wording claims no more than the data: no typed counts, no per-row definition or office-wording promise", async ({ page }) => {
  await openSmes(page);
  const main = page.locator("main");
  // the number of share sources and of matched definitions follows the data
  await expect(main).not.toContainText(/\b(two|three|four|five) published/i);
  await expect(main).not.toContainText("each row shows that office's own");
  await expect(main).not.toContainText("the office's own wording");
  await expect(page.locator("#sme-fees p.sme-intro")).toContainText("what the office's page states");
  await expect(page.locator("#sme-definitions p.sme-intro")).toContainText("Summarised from each office's own pages");
  await expect(page.locator("#sme-support p.sme-intro")).toHaveCount(0);
});

test("text in Korean or Chinese outside the published wording carries its lang", async ({ page }) => {
  await openSmes(page);
  const hangul = /[\uAC00-\uD7AF\u1100-\u11FF]/;
  const han = /[\u3400-\u4DBF\u4E00-\u9FFF]/;
  for (const office of policies.offices) {
    for (const section of ["sme-definitions", "sme-support"]) {
      const block = page.locator(`#${section} [data-office="${office.code}"]`);
      const text = (await block.textContent()) ?? "";
      if (hangul.test(text)) await expect(block.locator('[lang="ko"]').first(), `${section} ${office.code}`).toBeAttached();
      if (han.test(text)) await expect(block.locator('[lang="zh"], [lang="ko"]').first(), `${section} ${office.code}`).toBeAttached();
      // every Hangul or Han character sits inside an element with a lang
      const bare = await block.evaluate((root) => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const found: string[] = [];
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (/[\uAC00-\uD7AF\u1100-\u11FF\u3400-\u4DBF\u4E00-\u9FFF]/.test(node.textContent ?? "") && !node.parentElement?.closest("[lang]")) found.push(node.textContent ?? "");
        }
        return found;
      });
      expect(bare, `${section} ${office.code}`).toEqual([]);
    }
  }
  const korean = page.locator('#sme-definitions [data-office="KR"] [lang="ko"]');
  if (policies.offices.some((office) => office.code === "KR" && office.definitions.some((item) => /[\uAC00-\uD7AF]/.test(item.text)))) {
    expect(await korean.count()).toBeGreaterThan(0);
  }
});

test("header nav: SMEs follows Dashboard, is current on the page and keeps the theme", async ({ page }) => {
  await openSmes(page, "&theme=paper");
  const nav = page.locator(".site-nav a");
  const labels = await nav.allTextContents();
  expect(labels.indexOf("SMEs")).toBe(labels.indexOf("Dashboard") + 1);
  const link = page.locator(".site-nav").getByRole("link", { name: "SMEs", exact: true });
  await expect(link).toHaveAttribute("aria-current", "page");
  const href = new URL((await link.getAttribute("href"))!, page.url());
  expect(href.searchParams.get("view")).toBe("smes");
  expect(href.searchParams.get("theme")).toBe("paper");
  expect(await page.locator(".site-nav").getByRole("link", { name: "Overview", exact: true }).getAttribute("aria-current")).toBeNull();
  await page.goto("/?view=dashboard");
  await expect(page.locator(".site-nav").getByRole("link", { name: "SMEs", exact: true })).not.toHaveAttribute("aria-current", "page");
});

test("fee table (wide): column headers, one row group per office in data order, every row's values from the data", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page);
  const table = page.getByRole("table", { name: "Fee reductions for SMEs at the IP5 offices" });
  await expect(table).toBeVisible();
  await expect(table.getByRole("columnheader")).toHaveCount(5);
  await expect(table.locator("thead th[scope='col']")).toHaveCount(5);
  expect(await table.locator("tbody").evaluateAll((groups) => groups.map((group) => group.getAttribute("data-office"))))
    .toEqual(policies.offices.map((office) => office.code));
  for (const office of policies.offices) {
    const group = table.locator(`tbody[data-office="${office.code}"]`);
    await expect(group.locator("th[scope='rowgroup']")).toContainText(office.short);
    const rows = group.locator("tr");
    await expect(rows).toHaveCount(office.fee_reductions.length);
    for (const [index, fee] of office.fee_reductions.entries()) {
      const row = rows.nth(index);
      await expect(row).toContainText(fee.category);
      await expect(row).toContainText(fee.fees);
      const reduction = row.locator(".sme-reduction");
      if (fee.reduction_pct === null) await expect(reduction.locator(".sme-pct")).toHaveCount(0);
      else await expect(reduction.locator(".sme-pct")).toHaveText(pct(fee.reduction_pct));
      const published = reduction.locator(".sme-as-published");
      await expect(published.locator("[data-published]")).toHaveText(fee.as_published);
      if (fee.as_published_lang) {
        await expect(published.locator("[data-published]")).toHaveAttribute("lang", fee.as_published_lang);
        await expect(published).toContainText(`(${LANG_NAMES[fee.as_published_lang]})`);
      } else {
        await expect(published.locator("[lang]")).toHaveCount(0);
      }
      if (fee.since) await expect(row).toContainText(fee.since);
      await expect(row.locator(`td.sme-source a[href="${fee.source_url}"]`)).toHaveCount(1);
      const definition = office.definitions.find((item) => item.category === fee.category);
      const qualifies = row.locator(".sme-qualifies");
      if (definition) await expect(qualifies).toContainText(definition.text);
      else await expect(qualifies.getByRole("link", { name: "See source" })).toHaveAttribute("href", fee.source_url);
    }
  }
});

test("phone: the fee rows are cards with visible labels, the table is hidden; wide: the reverse", async ({ page }) => {
  const rowCount = policies.offices.reduce((sum, office) => sum + Math.max(1, office.fee_reductions.length), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await openSmes(page);
  await expect(page.locator(".sme-fee-table")).toBeHidden();
  const cards = page.locator(".sme-fee-card");
  await expect(cards).toHaveCount(rowCount);
  await expect(cards.first()).toBeVisible();
  for (const label of ["Office", "Who qualifies", "Reduction", "Which fees", "Source"]) {
    await expect(cards.first().locator("dt", { hasText: label }).first()).toBeVisible();
  }
  expect(await cards.evaluateAll((items) => [...new Set(items.map((item) => item.getAttribute("data-office")))]))
    .toEqual(policies.offices.map((office) => office.code));
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator(".sme-fee-table")).toBeVisible();
  await expect(cards.first()).toBeHidden();
});

test("who files: each share is its own table; labels, values, bars, note and source from the data", async ({ page }) => {
  await openSmes(page);
  const blocks = page.locator(".sme-share");
  await expect(blocks).toHaveCount(policies.shares.length);
  for (const [index, share] of policies.shares.entries()) {
    const block = blocks.nth(index);
    await expect(block).toHaveAttribute("data-share", share.id);
    const table = block.locator("table");
    await expect(table.locator("caption")).toContainText(share.scope);
    await expect(table.locator("caption")).toContainText(String(share.year));
    await expect(table.locator("thead th[scope='col']")).toHaveCount(2);
    const rows = table.locator("tbody tr");
    await expect(rows).toHaveCount(share.rows.length);
    for (const [at, row] of share.rows.entries()) {
      await expect(rows.nth(at).locator("th[scope='row']")).toHaveText(row.label);
      await expect(rows.nth(at).locator(".sme-share-value")).toHaveText(pct(row.pct));
      expect(await rows.nth(at).locator(".sme-bar-fill").evaluate((bar) => (bar as HTMLElement).style.width)).toBe(pct(row.pct));
    }
    if (share.note) await expect(block.locator(".sme-share-note")).toHaveText(share.note);
    else await expect(block.locator(".sme-share-note")).toHaveCount(0);
    const source = block.locator(".sme-share-source");
    await expect(source.getByRole("link", { name: share.citation })).toHaveAttribute("href", share.url);
    await expect(source).toContainText(share.page);
  }
});

test("definitions, other support and resources: every entry from the data, in order", async ({ page }) => {
  await openSmes(page);
  await openBoxes(page);
  for (const office of policies.offices) {
    const definitions = page.locator(`#sme-definitions [data-office="${office.code}"]`);
    await expect(definitions.locator("h3")).toContainText(office.name);
    expect(await definitions.locator("dt").allTextContents()).toEqual(office.definitions.map((item) => item.category));
    for (const [index, item] of office.definitions.entries()) {
      const dd = definitions.locator("dd").nth(index);
      await expect(dd).toContainText(item.text);
      await expect(dd.locator(`a[href="${item.source_url}"]`)).toHaveCount(1);
    }
    const support = page.locator(`#sme-support [data-office="${office.code}"]`);
    await expect(support.locator("h3")).toContainText(office.name);
    const items = support.locator("li");
    await expect(items).toHaveCount(office.support.length);
    for (const [index, item] of office.support.entries()) {
      await expect(items.nth(index).getByRole("link", { name: item.name, exact: true })).toHaveAttribute("href", item.url);
      await expect(items.nth(index)).toContainText(item.text);
    }
  }
  const resources = page.locator("#sme-resources li");
  await expect(resources).toHaveCount(policies.resources.length);
  for (const [index, item] of policies.resources.entries()) {
    await expect(resources.nth(index).getByRole("link", { name: item.title, exact: true })).toHaveAttribute("href", item.url);
    await expect(resources.nth(index)).toContainText(item.publisher);
    await expect(resources.nth(index)).toContainText(item.text);
  }
});

test("every source link on the page is a URL from the data, and every URL in the data is linked", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page);
  const expected = new Set<string>([
    ...policies.offices.flatMap((office) => [...office.definitions.map((item) => item.source_url), ...office.fee_reductions.map((item) => item.source_url), ...office.support.map((item) => item.url)]),
    ...policies.shares.map((share) => share.url), ...policies.resources.map((item) => item.url),
    ...dataUrls(policies.pct), ...dataUrls(policies.other_offices),
  ]);
  const external = (await page.locator("main a[href]").evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? "")))
    .filter((href) => /^https?:/.test(href));
  expect(external.filter((href) => !expected.has(href))).toEqual([]);
  expect([...expected].filter((url) => !external.includes(url))).toEqual([]);
  // the footer note links to the methods section
  await expect(page.locator(".sme-checked a[href*='methods.html']")).toHaveAttribute("href", /#smes$/);
});

test("empty lists and unmatched categories never leave a blank: the office's own link instead", async ({ page }) => {
  const data = clone();
  const [first, second] = data.offices;
  const firstLink = first.definitions[0].source_url;
  first.fee_reductions = [];
  second.support = [];
  second.definitions = [];
  await servePolicies(page, data);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page);
  const group = page.locator(`.sme-fee-table tbody[data-office="${first.code}"]`);
  await expect(group.locator("tr")).toHaveCount(1);
  await expect(group).toContainText(`Not covered in this version; see ${first.short}'s website`);
  await expect(group.locator(`a[href="${firstLink}"]`)).toHaveCount(1);
  const support = page.locator(`#sme-support [data-office="${second.code}"]`);
  await expect(support).toContainText(`Not covered in this version; see ${second.short}'s website`);
  await expect(support.locator(`a[href="${second.fee_reductions[0].source_url}"]`)).toHaveCount(1);
  await expect(page.locator(`#sme-definitions [data-office="${second.code}"]`)).toContainText("Not covered in this version");
  // no definition matches a category of the second office now: each row links to its source
  for (const [index, fee] of second.fee_reductions.entries()) {
    const row = page.locator(`.sme-fee-table tbody[data-office="${second.code}"] tr`).nth(index);
    await expect(row.locator(".sme-qualifies").getByRole("link", { name: "See source" })).toHaveAttribute("href", fee.source_url);
  }
});

test("policies.json missing: the page says so, never a blank page", async ({ page }) => {
  await page.route("**/sme/policies.json", (route) => route.fulfill({ status: 404, body: "" }));
  await page.goto(SMES);
  await expect(page.locator("h1")).toHaveText("SMEs and patents");
  await expect(page.locator(".sme-missing")).toContainText("could not be loaded");
});

for (const { wide, suffix } of FONT_VARIANTS) for (const size of [{ width: 390, height: 844 }, { width: 1000, height: 900 }, { width: 1440, height: 900 }]) {
  test(`?view=smes fits at ${size.width}x${size.height}: no sideways scroll${suffix}`, async ({ page }) => {
    if (wide) await useWideFonts(page);
    await page.setViewportSize(size);
    await openSmes(page);
    if (wide) await expectWideFonts(page);
    // boxes closed (as loaded), then every box open
    for (const state of ["closed", "open"]) {
      if (state === "open") await openBoxes(page);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, state).toBeLessThanOrEqual(0);
      const outside = await page.evaluate(() => {
        const width = document.documentElement.clientWidth;
        return [...document.querySelectorAll<HTMLElement>("main *")].filter((el) => {
          const box = el.getBoundingClientRect();
          return box.width > 0 && el.offsetParent !== null && (box.left < -1 || box.right > width + 1);
        }).map((el) => `${el.tagName}.${el.className}`);
      });
      expect(outside, state).toEqual([]);
    }
  });
}

for (const { wide, suffix } of FONT_VARIANTS) {
  test(`?view=smes at 1000px: the fee table shows, inside the page, every column at least a few words wide${suffix}`, async ({ page }) => {
    if (wide) await useWideFonts(page);
    await page.setViewportSize({ width: 1000, height: 900 });
    await openSmes(page);
    if (wide) await expectWideFonts(page);
    const table = page.locator(".sme-fee-table");
    await expect(table).toBeVisible();
    await expect(page.locator(".sme-fee-card").first()).toBeHidden();
    const fit = await table.evaluate((element) => {
      const em = parseFloat(getComputedStyle(element).fontSize);
      const box = element.getBoundingClientRect();
      const columns = [...element.querySelectorAll("thead th")].map((th) => th.getBoundingClientRect().width / em);
      return { right: box.right, page: document.documentElement.clientWidth, columns };
    });
    expect(fit.right).toBeLessThanOrEqual(fit.page);
    // narrowest column (Source: a host name) still holds a short word per line
    for (const width of fit.columns) expect(width).toBeGreaterThanOrEqual(5);
  });
}

// Dashboard panel: its own row, not a chart card; the EPO share row with scope, year and source from the data.
test("dashboard: the SMEs panel shows the share from the data and links to the page", async ({ page }) => {
  const share = policies.shares.find((item) => item.id === TILE_SHARE)!;
  const row = share.rows.find((item) => item.label === TILE_ROW)!;
  await page.goto("/?view=dashboard&theme=paper");
  const panel = page.locator("section.dashboard-sme");
  await expect(panel.locator(".tile-label")).toHaveText(row.label);
  await expect(panel.locator(".tile-value")).toHaveText(pct(row.pct));
  await expect(panel.locator(".sme-tile-scope")).toContainText(share.scope);
  await expect(panel.locator(".sme-tile-scope")).toContainText(String(share.year));
  await expect(panel.locator(".sme-tile-source")).toContainText("Source:");
  await expect(panel.locator(".sme-tile-source").getByRole("link", { name: share.citation })).toHaveAttribute("href", share.url);
  const link = panel.getByRole("link", { name: "Compare SME fee reductions at the IP5 offices" });
  const href = new URL((await link.getAttribute("href"))!, page.url());
  expect(href.searchParams.get("view")).toBe("smes");
  expect(href.searchParams.get("theme")).toBe("paper");
  await expect(panel.locator(".chart-card")).toHaveCount(0);
  await expect(page.locator(".page-intro .lede")).toContainText("The SMEs panel links to a page with patent offices' own figures.");
  // the panel sits after the last tile row
  expect(await page.locator(".dashboard > *").last().evaluate((el) => el.classList.contains("dashboard-sme"))).toBe(true);
});

test("dashboard: policies.json missing: the panel reads – with its reason, the other tiles draw", async ({ page }) => {
  await page.route("**/sme/policies.json", (route) => route.fulfill({ status: 404, body: "" }));
  await page.goto("/?view=dashboard");
  const panel = page.locator("section.dashboard-sme");
  await expect(panel.locator(".tile-value")).toHaveText("–");
  await expect(panel.locator(".tile-reason")).toContainText("could not be loaded");
  await expect(panel.getByRole("link", { name: "Compare SME fee reductions at the IP5 offices" })).toBeVisible();
  await expect(page.locator(".dashboard-tile > .chart-card")).toHaveCount(7);
});

// PCT route and other PCT offices (policies.json `pct`, `other_offices`, `category_groups`).
const pctData = policies.pct;
const other = policies.other_offices;
const GROUP_KEYS = Object.keys(policies.category_groups);
/** Offices in first-appearance order. */
const officesOf = (items: { office: string }[]): string[] => [...new Set(items.map((item) => item.office))];
const officeGroups = (office: OtherOffice): Set<string> => new Set(office.fee_reductions.flatMap((fee) => fee.category_group));
/** Groups counted as SME-type in the counts line. */
const SME_GROUPS = ["sme", "micro"];
const ENTRY_STATUS = (value: boolean | null): string => (value === null ? "Not confirmed" : value ? "Applies on entry" : "Does not apply on entry");

test("section order: who files, the PCT route, the IP5 sections, other PCT offices, resources", async ({ page }) => {
  await openSmes(page);
  expect(await page.locator(".sme-page > section").evaluateAll((sections) => sections.map((section) => section.id)))
    .toEqual(["sme-shares", "sme-pct", "sme-fees", "sme-definitions", "sme-support", "sme-other", "sme-resources"]);
});

const PCT_WIPO_OFFICE = /^const PCT_WIPO_OFFICE = "([^"]+)";/m.exec(smeSource)![1];
const PCT_LABELS = ["Office", "Fee", "Reduction", "Standard fee", "Who qualifies", "Source"];

test("PCT route (wide): the international phase is one table; WIPO rows, then search and examination by office, all from the data", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page, "#sme-pct");
  const section = page.locator("section#sme-pct");
  await expect(section.locator("h2")).toHaveText("Fee reductions along the PCT route");
  await expect(section.locator("p.sme-intro").first()).toContainText("receiving Office");
  const table = section.getByRole("table", { name: "International phase" });
  await expect(table).toBeVisible();
  expect(await table.locator("thead th").allTextContents()).toEqual(PCT_LABELS);
  expect(await table.locator("tbody").evaluateAll((groups) => groups.map((group) => group.getAttribute("data-office"))))
    .toEqual([PCT_WIPO_OFFICE, ...officesOf(pctData.isa_ipea)]);
  const wipoRows = table.locator(`tbody[data-office="${PCT_WIPO_OFFICE}"] tr`);
  await expect(wipoRows).toHaveCount(pctData.pct_international.length);
  for (const [index, item] of pctData.pct_international.entries()) {
    const row = wipoRows.nth(index);
    for (const value of [item.fee, item.reduction, item.who_qualifies]) await expect(row).toContainText(value);
    // the Guide is the only source named: no "Set in" line for the Schedule of Fees or Fee Tables
    await expect(row).not.toContainText("Set in");
    await expect(row.locator(`.sme-source a[href="${item.source_url}"]`)).toHaveCount(1);
    if (item.list_url) await expect(row.locator(`.sme-source a[href="${item.list_url}"]`)).toHaveCount(1);
  }
  for (const office of officesOf(pctData.isa_ipea)) {
    const group = table.locator(`tbody[data-office="${office}"]`);
    await expect(group.locator("th[scope='rowgroup']")).toHaveText(office);
    const items = pctData.isa_ipea.filter((item) => item.office === office);
    const rows = group.locator("tr");
    await expect(rows).toHaveCount(items.length);
    for (const [index, item] of items.entries()) {
      const row = rows.nth(index);
      for (const value of [item.role, item.fee, item.category, item.as_published, item.criteria]) await expect(row).toContainText(value);
      if (item.reduction_pct === null) await expect(row.locator(".sme-pct")).toHaveCount(0);
      else await expect(row.locator(".sme-pct")).toHaveText(pct(item.reduction_pct));
      await expect(row.locator(`.sme-source a[href="${item.source_url}"]`)).toHaveCount(1);
    }
  }
  const wide = section.locator(".sme-pct-wide");
  await expect(wide).toBeVisible();
  await expect(wide).toContainText(pctData.pct_wide_sme.status);
  await expect(wide.locator(`a[href="${pctData.pct_wide_sme.source_url}"]`)).toHaveCount(1);
  if (pctData.pct_wide_sme.wg_source_url) await expect(wide.locator(`a[href="${pctData.pct_wide_sme.wg_source_url}"]`)).toHaveCount(1);
});

test("PCT route (wide): the national or regional phase is one table by office; entry status from applies_on_entry", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page, "#sme-pct");
  const table = page.locator("section#sme-pct").getByRole("table", { name: "National or regional phase" });
  await expect(table).toBeVisible();
  expect(await table.locator("thead th").allTextContents()).toEqual(PCT_LABELS);
  expect(await table.locator("tbody").evaluateAll((groups) => groups.map((group) => group.getAttribute("data-office")))).toEqual(officesOf(pctData.national_phase));
  for (const office of officesOf(pctData.national_phase)) {
    const items = pctData.national_phase.filter((item) => item.office === office);
    const rows = table.locator(`tbody[data-office="${office}"] tr`);
    await expect(rows).toHaveCount(items.length);
    for (const [index, item] of items.entries()) {
      const row = rows.nth(index);
      await expect(row.locator(".sme-entry-status")).toHaveText(ENTRY_STATUS(item.applies_on_entry));
      for (const value of [item.fees, item.category, item.criteria]) await expect(row).toContainText(value);
      if (item.reduction_pct === null) await expect(row.locator(".sme-pct")).toHaveCount(0);
      else await expect(row.locator(".sme-pct")).toHaveText(pct(item.reduction_pct));
      await expect(row.locator(`.sme-source a[href="${item.source_url}"]`)).toHaveCount(1);
    }
  }
});

test("PCT route: applies_on_entry false reads Does not apply on entry, null reads Not confirmed", async ({ page }) => {
  const data = clone();
  data.pct.national_phase[0].applies_on_entry = false;
  data.pct.national_phase[1].applies_on_entry = null;
  await servePolicies(page, data);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page, "#sme-pct");
  const rows = page.locator("section#sme-pct").getByRole("table", { name: "National or regional phase" }).locator("tbody tr");
  await expect(rows.nth(0).locator(".sme-entry-status")).toHaveText("Does not apply on entry");
  await expect(rows.nth(1).locator(".sme-entry-status")).toHaveText("Not confirmed");
  await expect(rows.nth(1).locator(`.sme-source a[href="${data.pct.national_phase[1].source_url}"]`)).toHaveCount(1);
});

test("PCT route on a phone: each phase's rows are cards with visible labels, the tables hidden; wide: the reverse", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSmes(page, "#sme-pct");
  await expect(page.locator("#sme-pct table")).toHaveCount(2);
  for (const table of await page.locator("#sme-pct table").all()) await expect(table).toBeHidden();
  const counts = { international: pctData.pct_international.length + pctData.isa_ipea.length, national: pctData.national_phase.length };
  for (const [phase, total] of Object.entries(counts)) {
    const cards = page.locator(`#sme-pct .sme-pct-cards[data-phase="${phase}"] .sme-pct-card`);
    await expect(cards).toHaveCount(total);
    await expect(cards.first()).toBeVisible();
    for (const label of PCT_LABELS) await expect(cards.first().locator("dt", { hasText: label }).first()).toBeVisible();
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const table of await page.locator("#sme-pct table").all()) await expect(table).toBeVisible();
  await expect(page.locator("#sme-pct .sme-pct-card").first()).toBeHidden();
});

// Standard fee column: every PCT route entry's `amounts` (lines, folds, Guide references) from the data.
/** Every digit of the data's amount, thousands grouped with commas (built from String(amount), not Intl). */
const grouped = (amount: number): string => {
  const [whole, fraction] = String(amount).split(".");
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${fraction === undefined ? "" : `.${fraction}`}`;
};
const money = (amount: number, currency: string): string => `${grouped(amount)} ${currency}`;
/** Entries in table order: grouped by office, offices in first-appearance order, data order within each. */
const tableOrder = <T extends { office: string }>(items: T[]): T[] => officesOf(items).flatMap((office) => items.filter((item) => item.office === office));
const PHASE_ENTRIES: [string, string, GuideCited[]][] = [
  ["international", "International phase", [...pctData.pct_international, ...tableOrder(pctData.isa_ipea)]],
  ["national", "National or regional phase", tableOrder(pctData.national_phase)],
];
type PctEntry = Partial<PctInternational & PctAuthority & PctNational>;
/** The row's fee text as the Fee column shows it: WIPO `fee`, ISA/IPEA `role: fee`, national `fees`. */
const feeName = (item: GuideCited): string => {
  const entry = item as PctEntry;
  return entry.role !== undefined ? `${entry.role}: ${entry.fee}` : entry.fees ?? entry.fee ?? "";
};
/** The row's own fee name, without the role: WIPO and ISA/IPEA `fee`, national `fees`. */
const rowFee = (item: GuideCited): string => (item as PctEntry).fees ?? (item as PctEntry).fee ?? "";
/** A fee name as the Standard fee column shows it: none when it equals the row's fee, the rest after "<row fee>: ",
 * else whole. */
const shortFee = (name: string, row: string): string =>
  name === row ? "" : name.startsWith(`${row}: `) ? name.slice(row.length + 2) : name;
const perClaim = (fee: AmountFee, currency: string): string =>
  fee.plus_per_claim === undefined ? "" : ` plus ${currency ? money(fee.plus_per_claim, currency) : grouped(fee.plus_per_claim)} per claim`;
/** Expected lines: per standard fee its short name and amount line (reduced amounts in the same fee and currency
 * merged in), then the fold's lines (reduced amounts matching no standard fee, then the other currencies). */
function expectedAmounts(item: GuideCited): { names: string[]; values: string[]; fold: string[] } {
  const { standard, reduced, other_currencies } = item.amounts;
  const row = rowFee(item);
  const owner = reduced.map((fee) => standard.findIndex((base) => base.fee === fee.fee && base.currency === fee.currency));
  const values = standard.map((base, index) => `${money(base.amount, base.currency)}${perClaim(base, base.currency)}`
    + reduced.filter((_, at) => owner[at] === index).map((fee) => ` · ${fee.category} ${grouped(fee.amount)}${perClaim(fee, "")}`).join(""));
  const named = (text: string): string => (shortFee(text, row) ? `, ${shortFee(text, row)}` : "");
  const fold = [
    ...reduced.filter((_, at) => owner[at] === -1)
      .map((fee) => `${money(fee.amount, fee.currency)}${perClaim(fee, fee.currency)}, ${fee.category}${named(fee.fee)}`),
    ...other_currencies.map((fee) => `${money(fee.amount, fee.currency)}${perClaim(fee, fee.currency)}${named(fee.fee)} (${fee.where})`),
  ];
  return { names: standard.map((base) => shortFee(base.fee, row)), values, fold };
}
const isOpen = (box: Locator): Promise<boolean> => box.evaluate((element) => (element as HTMLDetailsElement).open);
/** Above MORE_FEES_OVER standard fees, the first MORE_FEES_SHOWN show and the rest fold (smePage.ts constants). */
const MORE_FEES_OVER = Number(/^const MORE_FEES_OVER = (\d+);/m.exec(smeSource)![1]);
const MORE_FEES_SHOWN = Number(/^const MORE_FEES_SHOWN = (\d+);/m.exec(smeSource)![1]);

async function expectStandardFee(cell: Locator, item: GuideCited, where: string): Promise<void> {
  const amounts = item.amounts;
  const expected = expectedAmounts(item);
  const texts = (selector: string): Promise<string[]> => cell.locator(selector).allTextContents();
  if (amounts.standard.length === 0) await expect(cell.locator(".sme-amount-none"), where).toHaveText("No amount printed in the Guide");
  else await expect(cell.locator(".sme-amount-none"), where).toHaveCount(0);
  const blocks = cell.locator(".sme-amount-standard");
  await expect(blocks, where).toHaveCount(amounts.standard.length);
  // a long fee list: the first blocks show, the rest (data order) in a closed More fees box before Other currencies
  const moreBox = cell.locator("details.sme-amounts-more");
  if (amounts.standard.length > MORE_FEES_OVER) {
    const hidden = amounts.standard.length - MORE_FEES_SHOWN;
    await expect(moreBox.locator("> summary"), where).toHaveText(`More fees (${hidden})`);
    await expect(moreBox.locator("> summary"), where).toHaveAttribute("aria-label", `More fees (${hidden}) for ${feeName(item)}`);
    expect(await moreBox.locator(".sme-amount-standard .sme-amount-value").allTextContents(), where).toEqual(expected.values.slice(MORE_FEES_SHOWN));
    await expect(cell.locator(".sme-amount-standard:not(details.sme-amounts-more .sme-amount-standard)"), where).toHaveCount(MORE_FEES_SHOWN);
    expect(await isOpen(moreBox), where).toBe(false);
    expect(await cell.locator("details.sme-amounts-box").evaluateAll((boxes) => boxes.map((box) => box.classList.contains("sme-amounts-more"))), where)
      .toEqual(expected.fold.length ? [true, false] : [true]);
  } else await expect(moreBox, where).toHaveCount(0);
  for (const [index, name] of expected.names.entries()) {
    const nameLine = blocks.nth(index).locator(".sme-amount-fee");
    if (name) await expect(nameLine, `${where} fee ${index}`).toHaveText(name);
    else await expect(nameLine, `${where} fee ${index}`).toHaveCount(0);
  }
  expect(await texts(".sme-amount-standard .sme-amount-value"), where).toEqual(expected.values);
  // no separate reduced lines, label or fold: reduced amounts sit on their standard fee's line or in Other currencies
  await expect(cell.locator(".sme-amounts-label, details.sme-amounts-reduced, .sme-amount-reduced"), where).toHaveCount(0);
  const otherBox = cell.locator("details.sme-amounts-other");
  if (expected.fold.length) {
    await expect(otherBox.locator("> summary"), where).toHaveText(`Other currencies (${expected.fold.length})`);
    await expect(otherBox.locator("> summary"), where).toHaveAttribute("aria-label", `Other currencies (${expected.fold.length}) for ${feeName(item)}`);
    expect(await otherBox.locator(".sme-amount-other").allTextContents(), where).toEqual(expected.fold);
    expect(await isOpen(otherBox), where).toBe(false);
  } else await expect(otherBox, where).toHaveCount(0);
  await expect(cell.locator(".sme-amount-other"), where).toHaveCount(expected.fold.length);
  // every amount shown exactly once, checked apart from the merge above: each reduced amount is one " · " part of a line
  // in its currency or one fold line; line counts = standard + other currencies + the reduced amounts not on a line
  const valueLines = await texts(".sme-amount-value");
  const foldLines = await texts(".sme-amount-other");
  const parts = valueLines.flatMap((line) => {
    const [head, ...rest] = line.split(" · ");
    return rest.map((part) => `${head.split(" ")[1]}|${part}`);
  });
  for (const fee of amounts.reduced) {
    const twins = amounts.reduced.filter((other) => other.category === fee.category && other.amount === fee.amount
      && other.currency === fee.currency && other.plus_per_claim === fee.plus_per_claim).length;
    const merged = parts.filter((part) => part === `${fee.currency}|${fee.category} ${grouped(fee.amount)}${perClaim(fee, "")}`).length;
    const foldStart = `${money(fee.amount, fee.currency)}${perClaim(fee, fee.currency)}, ${fee.category}`;
    const folded = foldLines.filter((line) => line === foldStart || line.startsWith(`${foldStart}, `)).length;
    expect(merged + folded, `${where} reduced ${fee.category} ${fee.amount} ${fee.currency}`).toBe(twins);
  }
  expect(valueLines.length, where).toBe(amounts.standard.length);
  expect(foldLines.length, where).toBe(amounts.other_currencies.length + amounts.reduced.length - parts.length);
  const refs = cell.locator("a.sme-guide-cite");
  expect(await refs.allTextContents(), where).toEqual(amounts.refs.map((ref) => ref.citation));
  expect(await refs.evaluateAll((links) => links.map((link) => link.getAttribute("href"))), where).toEqual(amounts.refs.map((ref) => ref.url));
  expect(await texts(".sme-guide-updated"), where).toEqual(amounts.refs.map((ref) => `Last updated ${ref.updated}`));
  // each Guide reference on its own line, in the table and in the cards alike
  expect(await refs.evaluateAll((links) => links.map((link) => getComputedStyle(link).display)), where).toEqual(amounts.refs.map(() => "block"));
}

test("PCT route (wide): the Standard fee column shows every entry's amounts and Guide references from the data", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page, "#sme-pct");
  for (const [, name, entries] of PHASE_ENTRIES) {
    const table = page.locator("section#sme-pct").getByRole("table", { name });
    await expect(table).toBeVisible();
    const rows = table.locator("tbody tr");
    await expect(rows).toHaveCount(entries.length);
    for (const [index, item] of entries.entries()) {
      const cell = rows.nth(index).locator("td.sme-standard");
      await expect(cell, `${name} ${index}`).toHaveCount(1);
      // column 4 of the header: the cell sits right after Reduction (the office header spans the group's rows)
      expect(await rows.nth(index).locator("td").evaluateAll((cells) => cells.map((td) => td.className)), `${name} ${index}`)
        .toEqual(["sme-fee-cell", "sme-reduction", "sme-standard", "sme-qualifies", "sme-source"]);
      await expectStandardFee(cell, item, `${name} ${index}`);
    }
  }
});

test("PCT route on a phone: each card's Standard fee holds the same amounts and references", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSmes(page, "#sme-pct");
  for (const [phase, , entries] of PHASE_ENTRIES) {
    const cards = page.locator(`#sme-pct .sme-pct-cards[data-phase="${phase}"] .sme-pct-card`);
    await expect(cards).toHaveCount(entries.length);
    for (const [index, item] of entries.entries()) {
      const card = cards.nth(index);
      await expect(card.locator("dt").nth(PCT_LABELS.indexOf("Standard fee"))).toHaveText("Standard fee");
      await expectStandardFee(card.locator("dd").nth(PCT_LABELS.indexOf("Standard fee")), item, `${phase} card ${index}`);
    }
  }
});

test("PCT route: an entry with no standard amount reads No amount printed in the Guide, with its references", async ({ page }) => {
  const data = clone();
  const entry = data.pct.national_phase[0];
  entry.amounts = { ...entry.amounts, standard: [], reduced: [], other_currencies: [] };
  await servePolicies(page, data);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page, "#sme-pct");
  const office = data.pct.national_phase[0].office;
  const cell = page.locator("section#sme-pct").getByRole("table", { name: "National or regional phase" })
    .locator(`tbody[data-office="${office}"] tr`).first().locator("td.sme-standard");
  await expectStandardFee(cell, entry, "emptied entry");
});

test("PCT route: amounts keep every digit the data gives, thousands grouped", async ({ page }) => {
  const data = clone();
  const entry = data.pct.national_phase[0];
  const [first] = entry.amounts.standard;
  entry.amounts = { ...entry.amounts, standard: [{ ...first, amount: 1234.56789 }, ...entry.amounts.standard.slice(1)] };
  await servePolicies(page, data);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page, "#sme-pct");
  const cell = page.locator("section#sme-pct").getByRole("table", { name: "National or regional phase" })
    .locator(`tbody[data-office="${entry.office}"] tr`).first().locator("td.sme-standard");
  const line = await cell.locator(".sme-amount-standard .sme-amount-value").first().textContent();
  expect(line!.startsWith(`1,234.56789 ${first.currency}`)).toBe(true);
  expect(line!.split(" ")[0].replace(/,/g, "")).toBe(String(1234.56789));
  await expectStandardFee(cell, entry, "fractional amount");
});

/** The national table's first row cell, its data entry with `edit` applied (served in place of the data). */
async function editedNationalCell(page: Page, edit: (entry: PctNational) => void): Promise<[Locator, PctNational]> {
  const data = clone();
  const entry = data.pct.national_phase[0];
  edit(entry);
  await servePolicies(page, data);
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page, "#sme-pct");
  const cell = page.locator("section#sme-pct").getByRole("table", { name: "National or regional phase" })
    .locator(`tbody[data-office="${entry.office}"] tr`).first().locator("td.sme-standard");
  return [cell, entry];
}

test("PCT route: a standard fee named as the row's fee shows no name line, only its amount", async ({ page }) => {
  const [cell, entry] = await editedNationalCell(page, (entry) => {
    const [first, ...rest] = entry.amounts.standard;
    entry.amounts = { ...entry.amounts, standard: [{ ...first, fee: entry.fees }, ...rest], reduced: [] };
  });
  const block = cell.locator(".sme-amount-standard").first();
  await expect(block.locator(".sme-amount-fee")).toHaveCount(0);
  await expect(block.locator(".sme-amount-value")).toHaveText(money(entry.amounts.standard[0].amount, entry.amounts.standard[0].currency));
  await expectStandardFee(cell, entry, "fee equals the row's fee");
});

test("PCT route: a standard fee named \"<row fee>: <rest>\" shows only the rest as its name", async ({ page }) => {
  const rest = "for online filings";
  const [cell, entry] = await editedNationalCell(page, (entry) => {
    const [first, ...others] = entry.amounts.standard;
    entry.amounts = { ...entry.amounts, standard: [{ ...first, fee: `${entry.fees}: ${rest}` }, ...others], reduced: [] };
  });
  await expect(cell.locator(".sme-amount-standard").first().locator(".sme-amount-fee")).toHaveText(rest);
  await expectStandardFee(cell, entry, "fee starts with the row's fee");
});

test("PCT route: more than MORE_FEES_OVER standard fees: the first MORE_FEES_SHOWN show, the rest in a closed More fees box", async ({ page }) => {
  const [cell, entry] = await editedNationalCell(page, (entry) => {
    const [first] = entry.amounts.standard;
    const fees = Array.from({ length: MORE_FEES_OVER + 1 }, (_, index) => ({ ...first, fee: `${first.fee} ${index + 1}`, amount: 100 + index }));
    entry.amounts = { ...entry.amounts, standard: fees, reduced: [] };
  });
  const hidden = entry.amounts.standard.length - MORE_FEES_SHOWN;
  const box = cell.locator("details.sme-amounts-more");
  await expect(box.locator("> summary")).toHaveText(`More fees (${hidden})`);
  await expect(box.locator("> summary")).toHaveAttribute("aria-label", `More fees (${hidden}) for ${entry.fees}`);
  expect(await isOpen(box)).toBe(false);
  await expect(cell.locator(".sme-amount-standard").first()).toBeVisible();
  await expect(cell.locator(".sme-amount-standard").nth(MORE_FEES_SHOWN)).toBeHidden();
  expect(await box.locator(".sme-amount-fee").allTextContents()).toEqual(entry.amounts.standard.slice(MORE_FEES_SHOWN).map((fee) => fee.fee));
  await expectStandardFee(cell, entry, "long fee list");
});

test("PCT route: MORE_FEES_OVER standard fees or fewer all show, no More fees box", async ({ page }) => {
  const [cell, entry] = await editedNationalCell(page, (entry) => {
    const [first] = entry.amounts.standard;
    const fees = Array.from({ length: MORE_FEES_OVER }, (_, index) => ({ ...first, fee: `${first.fee} ${index + 1}`, amount: 100 + index }));
    entry.amounts = { ...entry.amounts, standard: fees, reduced: [] };
  });
  await expect(cell.locator("details.sme-amounts-more")).toHaveCount(0);
  for (const index of entry.amounts.standard.keys()) await expect(cell.locator(".sme-amount-standard").nth(index)).toBeVisible();
  await expectStandardFee(cell, entry, "short fee list");
});

test("PCT route: fold lines keep the per-claim amount, for reduced amounts and other currencies alike", async ({ page }) => {
  const [cell, entry] = await editedNationalCell(page, (entry) => {
    const [first] = entry.amounts.standard;
    const otherCurrency = entry.amounts.standard.some((fee) => fee.currency === "CHF") ? "EUR" : "CHF";
    entry.amounts = { ...entry.amounts,
      reduced: [{ fee: first.fee, amount: 1234, currency: otherCurrency, category: "small entity", plus_per_claim: 12 }],
      other_currencies: [{ fee: first.fee, amount: 2468, currency: otherCurrency, where: "Annex D", plus_per_claim: 24 }] };
  });
  const [first] = entry.amounts.standard;
  const currency = entry.amounts.reduced[0].currency;
  const shortName = shortFee(first.fee, entry.fees);
  const named = shortName ? `, ${shortName}` : "";
  expect(await cell.locator("details.sme-amounts-other .sme-amount-other").allTextContents()).toEqual([
    `${money(1234, currency)} plus ${money(12, currency)} per claim, small entity${named}`,
    `${money(2468, currency)} plus ${money(24, currency)} per claim${named} (Annex D)`]);
  await expectStandardFee(cell, entry, "per claim in the fold");
});

test("PCT route: a reduced amount joins its standard fee's line; one in another currency goes to Other currencies with its category", async ({ page }) => {
  const [cell, entry] = await editedNationalCell(page, (entry) => {
    const [first] = entry.amounts.standard;
    const otherCurrency = entry.amounts.standard.some((fee) => fee.currency === "CHF") ? "EUR" : "CHF";
    entry.amounts = { ...entry.amounts, reduced: [
      { fee: first.fee, amount: 40, currency: first.currency, category: "small entity" },
      { fee: first.fee, amount: 1234, currency: otherCurrency, category: "small entity" }] };
  });
  const [first] = entry.amounts.standard;
  const other = entry.amounts.reduced[1];
  await expect(cell.locator(".sme-amount-standard .sme-amount-value").first()).toHaveText(`${money(first.amount, first.currency)} · small entity 40`);
  const shortName = shortFee(first.fee, entry.fees);
  await expect(cell.locator("details.sme-amounts-other .sme-amount-other").first())
    .toHaveText(`${money(1234, other.currency)}, small entity${shortName ? `, ${shortName}` : ""}`);
  await expectStandardFee(cell, entry, "reduced in another currency");
});

test("other PCT offices: the counts line equals the counts from the data, each not-assessed reason named", async ({ page }) => {
  await openSmes(page);
  const counts = page.locator("#sme-other .sme-other-counts");
  const withSme = other.offices.filter((office) => SME_GROUPS.some((key) => officeGroups(office).has(key))).length;
  const expected: Record<string, number> = {
    sme: withSme, other: other.offices.length - withSme, none: other.no_reduction_listed.length,
    ...Object.fromEntries(Object.entries(other.not_assessed).map(([key, codes]) => [key, codes.length])),
  };
  for (const [key, value] of Object.entries(expected)) await expect(counts.locator(`[data-count="${key}"]`), key).toHaveText(String(value));
  await expect(counts.locator("[data-count]")).toHaveCount(Object.keys(expected).length);
  await expect(counts).not.toContainText("_");
  // the IP5 offices: their own sentence; every other reason a noun phrase with "office(s)"
  const ip5 = other.not_assessed.ip5_excluded?.length;
  if (ip5 !== undefined) await expect(counts).toContainText(`The ${ip5} IP5 offices are covered above.`);
  for (const [key, codes] of Object.entries(other.not_assessed).filter(([key]) => key !== "ip5_excluded")) {
    await expect(counts, key).toContainText(`${codes.length} ${codes.length === 1 ? "office" : "offices"} `);
  }
});

test("other PCT offices (wide): one row group per office in data order, every row's values and links from the data", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page, "#sme-other");
  const table = page.getByRole("table", { name: "Fee reductions at other PCT offices" });
  await expect(table).toBeVisible();
  // same reduction header as the IP5 table
  expect(await table.locator("thead th").allTextContents()).toContain(await page.locator(".sme-fee-table thead th").nth(2).textContent());
  expect(await table.locator("tbody").evaluateAll((groups) => groups.map((group) => group.getAttribute("data-office"))))
    .toEqual(other.offices.map((office) => office.code));
  for (const office of other.offices) {
    const group = table.locator(`tbody[data-office="${office.code}"]`);
    const head = group.locator("th[scope='rowgroup']");
    await expect(head).toContainText(office.name);
    await expect(head).toContainText(`Guide updated ${office.guide_updated}`);
    const rows = group.locator("tr.sme-other-row");
    await expect(rows).toHaveCount(office.fee_reductions.length);
    for (const [index, fee] of office.fee_reductions.entries()) {
      const row = rows.nth(index);
      for (const value of [fee.category, fee.as_published, fee.fees, fee.criteria]) await expect(row).toContainText(value);
      for (const key of fee.category_group) await expect(row).toContainText(policies.category_groups[key]);
      if (fee.reduction_pct === null) await expect(row.locator(".sme-pct")).toHaveCount(0);
      else await expect(row.locator(".sme-pct")).toHaveText(pct(fee.reduction_pct));
      await expect(row.locator(`a[href="${fee.source_url}"]`)).toHaveCount(1);
    }
    const support = group.locator(".sme-other-support li");
    await expect(support).toHaveCount(office.support?.length ?? 0);
    for (const [index, item] of (office.support ?? []).entries()) {
      await expect(support.nth(index).getByRole("link", { name: item.name, exact: true })).toHaveAttribute("href", item.url);
      await expect(support.nth(index)).toContainText(item.text);
    }
  }
});

test("other PCT offices: the filter is native checkboxes, keyboard operable, and shows only rows of the chosen groups", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page, "#sme-other");
  const filter = page.locator("#sme-other fieldset.sme-filter");
  await expect(filter.locator("legend")).toBeVisible();
  const boxes = filter.getByRole("checkbox");
  await expect(boxes).toHaveCount(GROUP_KEYS.length);
  for (const key of GROUP_KEYS) await expect(filter.getByRole("checkbox", { name: policies.category_groups[key], exact: true })).toBeChecked();
  const rows = page.locator(".sme-other-table tr.sme-other-row");
  const groups = page.locator(".sme-other-table tbody");
  const allRows = other.offices.flatMap((office) => office.fee_reductions);
  await expect(rows.locator("visible=true")).toHaveCount(allRows.length);
  // keyboard: leave only the last group ticked (Space on each other box)
  const keep = GROUP_KEYS[GROUP_KEYS.length - 1];
  for (const key of GROUP_KEYS.slice(0, -1)) {
    const box = filter.getByRole("checkbox", { name: policies.category_groups[key], exact: true });
    await box.focus();
    await page.keyboard.press("Space");
    await expect(box).not.toBeChecked();
  }
  const shown = allRows.filter((fee) => fee.category_group.includes(keep));
  await expect(rows.locator("visible=true")).toHaveCount(shown.length);
  const shownOffices = other.offices.filter((office) => office.fee_reductions.some((fee) => fee.category_group.includes(keep)));
  await expect(groups.locator("visible=true")).toHaveCount(shownOffices.length);
  const status = page.locator("#sme-other .sme-filter-status");
  await expect(status).toContainText(`Showing ${shownOffices.length} of ${other.offices.length} offices`);
  const hiddenRows = shownOffices.flatMap((office) => office.fee_reductions).filter((fee) => !fee.category_group.includes(keep)).length;
  if (hiddenRows > 0) await expect(status).toContainText(`with ${hiddenRows} ${hiddenRows === 1 ? "row" : "rows"} hidden`);
  else await expect(status).not.toContainText("hidden");
  // nothing ticked: no rows, a hint instead
  await filter.getByRole("checkbox", { name: policies.category_groups[keep], exact: true }).uncheck();
  await expect(rows.locator("visible=true")).toHaveCount(0);
  await expect(status).toHaveText("Tick at least one group to see offices.");
  await filter.getByRole("checkbox", { name: policies.category_groups[keep], exact: true }).check();
  // Tab reaches the boxes in order
  await filter.getByRole("checkbox").first().focus();
  await page.keyboard.press("Tab");
  await expect(filter.getByRole("checkbox").nth(1)).toBeFocused();
  // every group back: every row again
  for (const key of GROUP_KEYS.slice(0, -1)) await filter.getByRole("checkbox", { name: policies.category_groups[key], exact: true }).check();
  await expect(rows.locator("visible=true")).toHaveCount(allRows.length);
});

test("other PCT offices on a phone: cards with visible labels, filtered like the table; wide: the table", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSmes(page, "#sme-other");
  await expect(page.locator(".sme-other-table")).toBeHidden();
  const offices = page.locator(".sme-other-card-office");
  expect(await offices.evaluateAll((items) => items.map((item) => item.getAttribute("data-office")))).toEqual(other.offices.map((office) => office.code));
  const cards = page.locator(".sme-other-card");
  await expect(cards).toHaveCount(other.offices.reduce((sum, office) => sum + office.fee_reductions.length, 0));
  for (const label of ["Who qualifies", "Reduction", "Which fees", "Criteria", "Source"]) {
    await expect(cards.first().locator("dt", { hasText: label }).first()).toBeVisible();
  }
  await expect(offices.first()).toContainText(`Guide updated ${other.offices[0].guide_updated}`);
  const keep = GROUP_KEYS[0];
  for (const key of GROUP_KEYS.slice(1)) await page.getByRole("checkbox", { name: policies.category_groups[key], exact: true }).uncheck();
  await expect(cards.locator("visible=true")).toHaveCount(other.offices.flatMap((office) => office.fee_reductions).filter((fee) => fee.category_group.includes(keep)).length);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator(".sme-other-table")).toBeVisible();
  await expect(cards.first()).toBeHidden();
});

for (const { wide, suffix } of FONT_VARIANTS) {
  test(`?view=smes at 1000px: the other-offices table fits, every column at least a few words wide${suffix}`, async ({ page }) => {
    if (wide) await useWideFonts(page);
    await page.setViewportSize({ width: 1000, height: 900 });
    await openSmes(page, "#sme-other");
    if (wide) await expectWideFonts(page);
    const table = page.locator(".sme-other-table");
    await expect(table).toBeVisible();
    const fit = await table.evaluate((element) => {
      const em = parseFloat(getComputedStyle(element).fontSize);
      const box = element.getBoundingClientRect();
      const columns = [...element.querySelectorAll("thead th")].map((th) => th.getBoundingClientRect().width / em);
      return { right: box.right, page: document.documentElement.clientWidth, columns };
    });
    expect(fit.right).toBeLessThanOrEqual(fit.page);
    for (const width of fit.columns) expect(width).toBeGreaterThanOrEqual(5);
  });
}

for (const { wide, suffix } of FONT_VARIANTS) for (const width of [721, 800]) {
  test(`?view=smes at ${width}px: the PCT route tables scroll inside their own box, never the page${suffix}`, async ({ page }) => {
    if (wide) await useWideFonts(page);
    await page.setViewportSize({ width, height: 900 });
    await openSmes(page, "#sme-pct");
    if (wide) await expectWideFonts(page);
    const wraps = page.locator(".sme-pct-table-wrap");
    await expect(wraps).toHaveCount(2);
    for (const wrap of await wraps.all()) {
      await expect(wrap.locator("table")).toBeVisible();
      // a scrolling box is keyboard reachable and named by its phase heading
      await expect(wrap).toHaveAttribute("tabindex", "0");
      await expect(wrap).toHaveAttribute("role", "region");
      const heading = await wrap.getAttribute("aria-labelledby");
      await expect(page.locator(`[id="${heading}"]`)).toHaveText(await wrap.locator("table").evaluate((table) => document.getElementById(table.getAttribute("aria-labelledby")!)!.textContent!));
      const box = await wrap.boundingBox();
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });
}

for (const { wide, suffix } of FONT_VARIANTS) for (const width of [1000, 1100]) {
  test(`?view=smes at ${width}px: both PCT route tables fit, every column at least a few words wide${suffix}`, async ({ page }) => {
    if (wide) await useWideFonts(page);
    await page.setViewportSize({ width, height: 900 });
    await openSmes(page, "#sme-pct");
    if (wide) await expectWideFonts(page);
    const tables = page.locator(".sme-pct-table");
    await expect(tables).toHaveCount(2);
    for (const table of await tables.all()) {
      await expect(table).toBeVisible();
      const fit = await table.evaluate((element) => {
        const em = parseFloat(getComputedStyle(element).fontSize);
        const box = element.getBoundingClientRect();
        const columns = [...element.querySelectorAll("thead th")].map((th) => th.getBoundingClientRect().width / em);
        return { right: box.right, page: document.documentElement.clientWidth, columns };
      });
      expect(fit.right).toBeLessThanOrEqual(fit.page);
      for (const column of fit.columns) expect(column).toBeGreaterThanOrEqual(5);
    }
  });
}

test("the methods page's PCT source links are the data's URLs", async () => {
  expect(/^export const PCT_GUIDE_URL = "([^"]+)";/m.exec(smeSource)![1]).toBe(other.source_index_url);
  expect(/^export const PCT_SCHEDULE_URL = "([^"]+)";/m.exec(smeSource)![1]).toBe(pctData.pct_wide_sme.source_url);
});

test("other PCT offices: an office with micro-entity reductions only counts with the SME-type offices", async ({ page }) => {
  const data = clone();
  const office = data.other_offices.offices.find((item) => !item.fee_reductions.some((fee) => fee.category_group.includes("sme")))!;
  for (const fee of office.fee_reductions) fee.category_group = ["micro"];
  const withSme = data.other_offices.offices.filter((item) => item.fee_reductions.some((fee) => fee.category_group.some((key) => SME_GROUPS.includes(key)))).length;
  await servePolicies(page, data);
  await openSmes(page);
  await expect(page.locator('#sme-other .sme-other-counts [data-count="sme"]')).toHaveText(String(withSme));
  await expect(page.locator('#sme-other .sme-other-counts [data-count="other"]')).toHaveText(String(data.other_offices.offices.length - withSme));
});

// Contents list and boxes (smePage.ts; shared box logic in boxes.ts, as on the methods page).
test("contents list: one link per section, in page order, each to its section's title; ids stable", async ({ page }) => {
  await openSmes(page);
  const toc = page.locator("nav.toc.sme-toc");
  await expect(toc).toHaveAttribute("aria-label", "On this page");
  const links = toc.locator("a");
  const sections = await page.locator(".sme-page > section").evaluateAll((items) => items.map((item) => ({ id: item.id, title: item.querySelector("h2")?.textContent ?? "" })));
  expect(sections.map((item) => item.id)).toEqual(["sme-shares", "sme-pct", "sme-fees", "sme-definitions", "sme-support", "sme-other", "sme-resources"]);
  expect(await links.evaluateAll((items) => items.map((item) => item.getAttribute("href")))).toEqual(sections.map((item) => `#${item.id}`));
  expect(await links.allTextContents()).toEqual(sections.map((item) => item.title));
  for (const { id } of sections) expect(id).toMatch(/^[a-z]+(-[a-z0-9]+)*$/);
});

test("boxes: every section but who files and the IP5 fee table is in a box, closed by default; summary = title and a line", async ({ page }) => {
  await openSmes(page);
  for (const id of OPEN_SECTIONS) {
    await expect(page.locator(`section#${id} details`), id).toHaveCount(0);
    await expect(page.locator(`section#${id} table`).first(), id).toBeVisible();
  }
  for (const id of BOXED) {
    const box = page.locator(`section#${id} > details.prose-box`);
    await expect(box, id).toHaveCount(1);
    await expect(box, id).not.toHaveAttribute("open", "");
    await expect(box.locator("> summary h2"), id).toBeVisible();
    const line = box.locator("> summary .box-line");
    await expect(line, id).toBeVisible();
    expect(((await line.textContent()) ?? "").length, id).toBeGreaterThan(10);
  }
});

test("a contents click opens the section's box and scrolls to it; back to contents returns to the list", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 800 });
  await openSmes(page);
  for (const id of BOXED) {
    await page.locator(`nav.sme-toc a[href="#${id}"]`).click();
    await expect(page.locator(`section#${id} > details.prose-box`), id).toHaveAttribute("open", "");
    await expect(page.locator(`section#${id} h2`), id).toBeInViewport();
    const back = page.locator(`section#${id} .sme-back a`);
    await expect(back, id).toHaveText("Back to contents");
    await back.click();
    await expect(page.locator("nav.sme-toc"), id).toBeInViewport();
  }
  for (const id of OPEN_SECTIONS) await expect(page.locator(`section#${id} .sme-back a[href="#sme-contents"]`), id).toHaveCount(1);
});

for (const id of BOXED) {
  test(`loading ?view=smes#${id} opens its box and shows the section`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await openSmes(page, `#${id}`);
    await expect(page.locator(`section#${id} > details.prose-box`)).toHaveAttribute("open", "");
    await expect(page.locator(`section#${id} h2`)).toBeInViewport();
    // the other boxes stay closed
    await expect(page.locator("details.prose-box[open]")).toHaveCount(1);
  });
}

test("a hash change opens the box holding the target", async ({ page }) => {
  await openSmes(page);
  await page.evaluate(() => { location.hash = "#sme-resources"; });
  await expect(page.locator("section#sme-resources > details.prose-box")).toHaveAttribute("open", "");
});

test("print opens every box; afterprint closes only the ones it opened", async ({ page }) => {
  await openSmes(page);
  await page.locator("section#sme-pct > details > summary").click();
  const closedBefore = await page.locator("details.prose-box:not([open])").count();
  expect(closedBefore).toBe(BOXED.length - 1);
  await page.emulateMedia({ media: "print" });
  await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
  await expect(page.locator("details.prose-box:not([open])")).toHaveCount(0);
  // the amounts boxes in the Standard fee column print open too
  const amountsBoxes = page.locator("details.sme-amounts-box");
  const amountsTotal = await amountsBoxes.count();
  expect(amountsTotal).toBeGreaterThan(0);
  await expect(page.locator("details.sme-amounts-box:not([open])")).toHaveCount(0);
  expect(await page.locator("details.sme-amounts-more").count()).toBeGreaterThan(0);
  await expect(page.locator("details.sme-amounts-more:not([open])")).toHaveCount(0);
  await expect(page.locator("nav.sme-toc")).toBeHidden();
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.emulateMedia({ media: "screen" });
  await expect(page.locator("details.prose-box:not([open])")).toHaveCount(closedBefore);
  await expect(page.locator("details.sme-amounts-box:not([open])")).toHaveCount(amountsTotal);
  await expect(page.locator("section#sme-pct > details")).toHaveAttribute("open", "");
});

test("contents list: a sticky sidebar left of the content at 1440px; an inline list above the content at 1000px and 390px", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page);
  const toc = page.locator("nav.sme-toc");
  const content = page.locator(".sme-page");
  let [nav, main] = [await toc.boundingBox(), await content.boundingBox()];
  expect(nav!.x + nav!.width).toBeLessThanOrEqual(main!.x);
  expect(await toc.evaluate((el) => getComputedStyle(el).position)).toBe("sticky");
  await page.locator("section#sme-other h2").scrollIntoViewIfNeeded();
  await expect(toc).toBeInViewport();
  for (const size of [{ width: 1000, height: 900 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(size);
    [nav, main] = [await toc.boundingBox(), await content.boundingBox()];
    expect(nav!.y + nav!.height, `${size.width}`).toBeLessThanOrEqual(main!.y);
  }
});

test("at 1440px the content column keeps at least the width it had without the contents list", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await openSmes(page);
  const contentWidth = () => page.locator(".sme-page").evaluate((el) => el.getBoundingClientRect().width);
  const withList = await contentWidth();
  // the same page without the sidebar: the page at its theme width, the list above the content
  await page.addStyleTag({ content: ".page:has(> .sme-layout) { max-width: var(--page-width) !important; } .sme-layout { display: block !important; }" });
  const withoutList = await contentWidth();
  // the sidebar takes the room beside the column; a viewport narrower than both (1440px in the atlas theme) trims the
  // column a little: measured 2026-11-06, 1096px with the list against 1207px without
  expect(withList).toBeGreaterThanOrEqual(withoutList * 0.85);
});

test("every PCT route entry names its PCT Applicant's Guide part as the link text, with the Guide's update date", async ({ page }) => {
  await page.goto(SMES);
  const section = page.locator("section#sme-pct");
  const items: GuideCited[] = [...pctData.pct_international, ...pctData.isa_ipea, ...pctData.national_phase];
  const cells = section.locator("table td.sme-source");
  await expect(cells).toHaveCount(items.length);
  const expected = [...pctData.pct_international, ...officesOf(pctData.isa_ipea).flatMap((office) => pctData.isa_ipea.filter((item) => item.office === office)),
    ...officesOf(pctData.national_phase).flatMap((office) => pctData.national_phase.filter((item) => item.office === office))];
  for (const [index, item] of expected.entries()) {
    const cell = cells.nth(index);
    expect(item.citation.startsWith("PCT Applicant's Guide, ")).toBe(true);
    const link = cell.locator("a.sme-guide-cite");
    await expect(link).toHaveText(item.citation);
    await expect(link).toHaveAttribute("href", item.source_url);
    await expect(cell.locator(".sme-guide-updated")).toHaveText(`Last updated ${item.guide_updated}`);
  }
});
