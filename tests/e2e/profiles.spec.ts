import { test, expect } from "./fixtures";
import { readFileSync } from "node:fs";

const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const entities: { code: string; label: string; kind: string }[] = json("site/data/entities.json");
const groups: { kind: string }[] = json("site/data/groups.json").items;

const counts = {
  country: entities.filter((entity) => entity.kind !== "regional_office").length,
  office: entities.filter((entity) => entity.kind === "regional_office").length,
  region: groups.filter((group) => group.kind === "region").length,
  continent: groups.filter((group) => group.kind === "continent").length,
};

test("profiles: tab counts follow the data, the office tab lists offices, a country link opens its page", async ({ page }) => {
  await page.goto("/?view=profiles&theme=dark");
  await expect(page.locator("html")).toHaveAttribute("data-route", "profiles");
  const tabs = page.getByRole("group", { name: "Profile types" }).getByRole("button");
  await expect(tabs.locator("span")).toHaveText(Object.values(counts).map(String));
  await expect(page.locator(".directory li")).toHaveCount(counts.country);

  const office = tabs.filter({ hasText: "Regional office profiles" });
  await office.click();
  await expect(office).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".directory h2")).toHaveText(["Regional office profiles"]);
  await expect(page.locator(".directory li")).toHaveCount(counts.office);
  expect(new URL(page.url()).searchParams.get("type")).toBe("office");

  await tabs.filter({ hasText: "Country profiles" }).click();
  await page.locator(".directory a", { hasText: "Japan" }).click();
  await expect(page).toHaveURL(/\?theme=dark&country=JP$/);
  await expect(page.locator("h1")).toContainText("Japan");
});

test("profiles: a code search lists the EPO under the offices; a nonsense query says nothing matches", async ({ page }) => {
  await page.goto("/?view=profiles");
  const search = page.getByLabel("Search all profiles");
  await search.fill("ep");
  const offices = page.locator(".directory section", { has: page.getByRole("heading", { name: "Regional office profiles" }) });
  await expect(offices.getByRole("link", { name: /European Patent Office/ })).toBeVisible();

  await search.fill("qqqqzz");
  await expect(page.getByRole("status").filter({ hasText: "No matching profiles" }))
    .toHaveText("No matching profiles. Try another name, code or profile type.");
  await expect(page.locator(".directory li")).toHaveCount(0);

  // a name listed twice for one page (a region shared with its continent): Enter opens that page
  await search.fill("northern am");
  await search.press("Enter");
  await expect(page).toHaveURL(/continent=northern-america/);
});
