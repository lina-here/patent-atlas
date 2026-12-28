// Profiles directory (`?view=profiles`): every country, regional office, region and continent page, listed by kind,
// with one search over all of them.
import type { GroupItem } from "./atlas";
import type { Config, Entities } from "./data";
import { h } from "./dom";
import { groupPageTarget } from "./map";
import { PROFILE_KINDS, addressParams, targetLink, withParams, type Params, type ProfileKind } from "./params";
import { SEARCH_ALIASES, fold } from "./picker";

export const PROFILES_VIEW = "profiles";

/** Tab and section title, and the status line while the tab shows with an empty search box. */
const KINDS: Record<ProfileKind, { title: string; idle: string }> = {
  country: { title: "Country profiles", idle: "Countries, territories and former entities, listed by WIPO name." },
  office: { title: "Regional office profiles",
    idle: "Regional patent offices are listed here. National office figures appear in country profiles." },
  region: { title: "Region profiles",
    idle: "Regions follow the UN M49 groupings. Where a region and continent have the same members, use the continent profile." },
  continent: { title: "Continent profiles", idle: "Select a continent to compare its member countries and regions." },
};

/** One profile. `code` = shown and searched (WIPO code, M49 region code); empty for a continent, which has none. */
type Row = { kind: ProfileKind; label: string; code: string; note?: string; href: string };

type Context = { cfg: Config; params: Params; entities: Entities; groups: GroupItem[] | null };

/** Every profile, by name. `groups` null (groups.json not loaded): countries and offices only. */
function profileRows({ cfg, params, entities, groups }: Context): Row[] {
  const rows: Row[] = entities.map((entity) => {
    const kind = entity.kind === "regional_office" ? "office" : "country";
    return { kind, label: entity.label, code: entity.code, href: targetLink(cfg, params, { [kind]: entity.code }),
      note: entity.kind === "historical" ? "Former entity" : undefined };
  });
  for (const group of groups ?? []) {
    const target = groupPageTarget(groups ?? [], group);
    const continent = groups?.find((item) => item.kind === "continent" && item.id === group.continent);
    rows.push({
      kind: group.kind, label: group.label, code: group.kind === "region" ? group.id : "",
      note: group.kind === "continent" ? undefined : target.kind === "continent" ? "Shared with continent profile" : continent?.label,
      href: targetLink(cfg, params, { [target.kind]: target.id }),
    });
  }
  return rows.sort((a, b) => a.label.localeCompare(b.label, "en"));
}

function entry(row: Row): HTMLElement {
  return h("li", {}, h("a", { href: row.href },
    h("span", {}, row.label, row.note ? h("small", {}, row.note) : null),
    row.kind === "continent" ? h("b", { "aria-hidden": "true" }, "→") : h("b", {}, row.code)));
}

export function renderProfilesPage(app: HTMLElement, context: Context): void {
  const { cfg, params } = context;
  document.title = `Profiles – ${cfg.siteName}`;
  const rows = profileRows(context);
  const kinds = PROFILE_KINDS.filter((kind) => rows.some((row) => row.kind === kind));
  /** Tab clicked during a search: narrows the matches to its kind until the query changes. */
  let narrowed: ProfileKind | null = null;

  const field = h("input", { id: "directory-search", type: "search", autocomplete: "off", spellcheck: "false",
    placeholder: "Name or code, e.g. Japan, JP, EP" });
  const tabs = kinds.map((kind) => {
    const count = h("span");
    const button = h("button", { type: "button", "data-kind": kind }, `${KINDS[kind].title} `, count);
    button.addEventListener("click", () => {
      narrowed = kind;
      params.type = kind; // the theme switch and the address keep the tab
      history.replaceState(history.state, "", withParams(addressParams(cfg, params)));
      paint();
    });
    return { kind, button, count };
  });
  const status = h("div", { class: "dir-status", role: "status" });
  const results = h("div", { class: "directory" });

  const paint = (): void => {
    const query = fold(field.value.trim());
    const matches = query
      ? rows.filter((row) => [row.label, ...(SEARCH_ALIASES[row.code] ?? [])].some((name) => fold(name).includes(query)) || fold(row.code).startsWith(query))
      : rows;
    const tab = kinds.find((kind) => kind === params.type) ?? "country";
    const active = query ? narrowed : tab;
    for (const { kind, button, count } of tabs) {
      button.setAttribute("aria-pressed", String(kind === active));
      count.textContent = String(matches.filter((row) => row.kind === kind).length);
    }
    const shown = matches.filter((row) => active === null || row.kind === active);
    results.replaceChildren(...kinds.flatMap((kind) => {
      const listed = shown.filter((row) => row.kind === kind);
      return listed.length ? [h("section", {}, h("h2", {}, KINDS[kind].title), h("ul", {}, listed.map(entry)))] : [];
    }));
    if (!shown.length) status.textContent = "No matching profiles. Try another name, code or profile type.";
    else if (query) status.textContent = `${shown.length} matching ${shown.length === 1 ? "profile" : "profiles"}`;
    else status.textContent = KINDS[tab].idle;
  };

  const search = (): void => {
    narrowed = null;
    paint();
  };
  field.addEventListener("input", search);
  field.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      field.value = "";
      search();
    } else if (event.key === "Enter" && !event.isComposing) {
      // one page, even when listed twice (a region shared with its continent)
      const links = [...results.querySelectorAll("a")];
      if (links.length > 0 && new Set(links.map((link) => link.href)).size === 1) links[0].click();
    }
  });

  app.replaceChildren(
    h("header", { class: "directory-intro" },
      h("div", {}, h("div", { class: "kicker" }, "Patent and PCT statistics"), h("h1", {}, "Profiles")),
      h("div", {}, h("label", { for: field.id }, "Search all profiles"), field),
    ),
    h("div", { class: "kinds", role: "group", "aria-label": "Profile types" }, tabs.map(({ button }) => button)),
    status,
    results,
  );
  paint();
}
