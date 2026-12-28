// Single entry for every page (esbuild bundles this file only). The page kind comes from
// <body data-page="overview|methods|about|embed">; index.html shows the overview, a country / office page
// for `?country=` / `?office=`, a region / continent page for `?region=` / `?continent=` (regionPage.ts), or the
// women-inventors page for `?view=women-inventors` (womenPage.ts),
// or the SMEs page for `?view=smes` (smePage.ts), or the profiles directory for `?view=profiles` (profilesPage.ts);
// an old address (the retired `?view=dashboard` included; `?view=releases` leaves for methods.html#versions) is
// rewritten first (legacyAddress.ts);
// embed.html shows one chart card (embed.ts). `?view=wallboard` = the conference wallboard (wallboard.ts): its own branch in
// start(), with no header, footer or office rotation.
import { renderAbout } from "./aboutPage";
import { loadAtlas, missingGroupsNotice, lazyMetricsFor, type Atlas, type GroupsFile } from "./atlas";
import { loadFresh, loadJson, setFetchTimeout, type Config, type Entities, type EntityFile, type Manifest, type Overview } from "./data";
import { h, restoredVisit } from "./dom";
import { renderEmbed, renderEmbedFooter } from "./embed";
import { renderMethods, type GeoSource } from "./methods";
import { addressParams, addressView, echoValue, readParams, withParams, type Params } from "./params";
import { renderHeader, setRoute, type Page } from "./shell";
import { DISCLAIMER, releaseLabel, renderFooter } from "./provenance";
import { renderEntityPage } from "./entityPage";
import { legacyTarget } from "./legacyAddress";
import { checkMapParams } from "./map";
import { focusCard, renderCards, renderWorldCharts } from "./overview";
import { renderLead } from "./overviewLead";
import { renderPicker } from "./picker";
import { PROFILES_VIEW, renderProfilesPage } from "./profilesPage";
import { renderGroupPage, resolveGroupParams } from "./regionPage";
import { loadReleases, releaseHistory } from "./releaseHistory";
import { SME_VIEW, renderSmePage } from "./smePage";
import { WOMEN_VIEW, renderWomenPage } from "./womenPage";
import { WALLBOARD_THEME, WALLBOARD_VIEW, boardFetchTimeoutSeconds, startWallboard } from "./wallboard";
import { markViewReady } from "./rotation";
import { applyTheme, revealPage, themeLoaded } from "./theme";

export type { Page };

function currentPage(): Page {
  const page = document.body.dataset.page;
  return page === "methods" || page === "about" || page === "embed" ? page : "overview";
}

function renderNotices(el: HTMLElement, notices: string[]): void {
  el.replaceChildren(...notices.map((text) => h("p", { class: "notice" }, text)));
  el.hidden = notices.length === 0;
}

/** Unknown codes are dropped with a notice (the page then shows the overview). Wrong-kind codes move to
 * their page with a notice and the address is rewritten: `?office=CH` (a national office) -> the country
 * page, which shows that office's series; `?country=EP` (a regional office) -> the office page. Country
 * and office together: the country page wins. */
function resolveEntityParams(cfg: Config, params: Params, entities: Entities): string[] {
  const notices: string[] = [];
  const byCode = new Map(entities.map((entity) => [entity.code, entity]));
  const isCountry = (code: string): boolean => byCode.get(code)?.kind !== "regional_office";
  let moved = false;
  if (params.country) {
    const entity = byCode.get(params.country);
    if (!entity) {
      notices.push(`Unknown country: ${echoValue(params.country)}`);
      delete params.country;
    } else if (!isCountry(entity.code)) {
      notices.push(params.office
        ? `${entity.code} is a regional office, not a country: left out.`
        : `${entity.code} is a regional office: showing its office page.`);
      params.office ??= entity.code;
      delete params.country;
      moved = true;
    }
  }
  if (params.office) {
    const entity = byCode.get(params.office);
    if (!entity) {
      notices.push(`Unknown office: ${echoValue(params.office)}`);
      delete params.office;
    } else if (isCountry(entity.code)) {
      notices.push(params.country
        ? `Showing the country page only; office ${entity.code} left out.`
        : `${entity.code} is a national office: its applications are on the ${entity.label} country page.`);
      params.country ??= entity.code;
      delete params.office;
      moved = true;
    } else if (params.country) {
      notices.push(`Showing the country page only; office ${entity.code} left out.`);
      delete params.office;
      moved = true;
    }
  }
  if (moved) history.replaceState(null, "", withParams(addressParams(cfg, params)));
  return notices;
}

function renderEdition(manifest: Manifest, overview: Overview): HTMLElement {
  const worlds = overview.world_last_year;
  return h("dl", { class: "edition" },
    h("div", {},
      h("dt", {}, "Patent data"),
      h("dd", {}, `WIPO release ${releaseLabel(manifest.releases.ips)}, complete through `,
        h("span", { class: "pulse" }, String(worlds.world_office))),
    ),
    h("div", {},
      h("dt", {}, "PCT data"),
      h("dd", {}, `WIPO release ${releaseLabel(manifest.releases.pmh)}, complete through `,
        h("span", { class: "pulse" }, String(worlds.pct_world))),
    ),
    h("div", {},
      h("dt", {}, "Retrieved"),
      h("dd", {}, manifest.retrieved),
    ),
  );
}

/** The atlas, or the load error as a value: a map that cannot load leaves the rest of the page standing. Loads the
 * ratio or share map file only when the address' metric is one (M6). */
function loadAtlasOrError(metric: string | undefined): Promise<Atlas | Error> {
  return loadAtlas(lazyMetricsFor(metric)).catch((error: unknown) => (error instanceof Error ? error : new Error(String(error))));
}

/** The atlas for the overview (null with a notice when it could not load); map params checked against it. */
async function overviewAtlas(load: Promise<Atlas | Error>, cfg: Config, overview: Overview, params: Params, notices: string[]): Promise<Atlas | null> {
  const atlas = await load;
  if (atlas instanceof Error) {
    notices.push(`The world map could not be loaded: ${atlas.message}`);
    return null;
  }
  notices.push(...checkMapParams(atlas, overview, params, cfg));
  const missing = missingGroupsNotice(atlas);
  if (missing) notices.push(missing);
  return atlas;
}

/** The profiles directory; without groups.json it lists countries and offices, with a notice. */
async function renderProfiles(app: HTMLElement, cfg: Config, params: Params): Promise<string[]> {
  const [entities, groups] = await Promise.all([
    loadJson<Entities>("data/entities.json"),
    loadJson<GroupsFile>("data/groups.json").catch((error: unknown) => (error instanceof Error ? error : new Error(String(error)))),
  ]);
  const loaded = groups instanceof Error ? null : groups.items;
  renderProfilesPage(app, { cfg, params, entities, groups: loaded });
  return groups instanceof Error ? [`The region data could not be loaded: ${groups.message}`] : [];
}

/** index.html: the overview, or a country / office page when the params name one, else a region / continent page
 * (unknown group: notice, overview). */
async function renderIndex(app: HTMLElement, cfg: Config, params: Params, manifest: Manifest): Promise<string[]> {
  if (params.view === SME_VIEW) { // its own data file only: drawn even when the chart data cannot load
    setRoute("smes");
    await renderSmePage(app, { cfg, params });
    return [];
  }
  if (params.view === PROFILES_VIEW) { // names only: no chart data
    setRoute("profiles");
    return renderProfiles(app, cfg, params);
  }
  // preloaded with the page data when the address asks for the overview (no country or office)
  const atlasLoad = params.country || params.office || params.view ? null : loadAtlasOrError(params.metric);
  const [entities, overview] = await Promise.all([
    loadJson<Entities>("data/entities.json"),
    loadJson<Overview>("data/overview.json"),
  ]);
  const notices = resolveEntityParams(cfg, params, entities);
  const ctx = { cfg, manifest, params, entities, overview };
  if (params.country || params.office) {
    setRoute(params.country ? "country" : "office");
    await renderEntityPage(app, (params.country ?? params.office) as string, params.country ? "country" : "office", ctx);
    return notices;
  }
  if (params.view === WOMEN_VIEW) { // params.ts has dropped `view` when a country, office, region or continent is asked for
    setRoute("women-inventors");
    await renderWomenPage(app, ctx);
    return notices;
  }
  if (params.region || params.continent) {
    const loaded = await (atlasLoad ?? loadAtlasOrError(params.metric));
    if (loaded instanceof Error) {
      notices.push(`The region data could not be loaded: ${loaded.message}`);
      delete params.region;
      delete params.continent;
    } else {
      notices.push(...resolveGroupParams(cfg, params, loaded.groups));
      const id = params.continent ?? params.region;
      if (id) {
        notices.push(...checkMapParams(loaded, overview, params, cfg));
        const missing = missingGroupsNotice(loaded);
        if (missing) notices.push(missing);
        setRoute(params.continent ? "continent" : "region");
        await renderGroupPage(app, id, params.continent ? "continent" : "region", { ...ctx, atlas: loaded });
        return notices;
      }
    }
  }
  setRoute("home");
  const atlas = await overviewAtlas(atlasLoad ?? loadAtlasOrError(params.metric), cfg, overview, params, notices);
  const grid = h("div", { id: "charts", class: "chart-grid" });
  const focus = focusCard(overview, atlas, { cfg, manifest, params });
  if (focus) {
    // wallboard rotation on a `chart=` view: the card alone, full width
    const heading = h("h1", { class: "visually-hidden" });
    app.replaceChildren(heading, grid);
    await themeLoaded();
    document.documentElement.classList.add("focus-layout");
    // chart cleared: renderCards would scroll the lone card to the top, hiding the header and its status; fit: the card
    // takes only the viewport height (no page scroll)
    renderCards(grid, [{ ...focus, wide: true }], { cfg, manifest, params: { ...params, chart: undefined }, openNotes: true }, { fit: true });
    heading.textContent = `${cfg.siteName}: ${grid.querySelector("h2")?.textContent ?? focus.id}`;
    return notices;
  }
  const picker = h("div", { class: "picker" });
  renderPicker(picker, entities, atlas?.groups ?? null, ctx, overview.size_growth, { placeholder: "Name or code, e.g. Switzerland, CH, EP" });
  grid.classList.add("chart-page"); // not on the card shown alone above
  document.getElementById("site-header")?.setAttribute("tabindex", "-1"); // "Back to top" lands on it
  app.replaceChildren(
    renderLead({ overview, manifest, atlas, picker, cfg, params }), // holds the page's h1
    grid,
    h("header", { class: "hero" },
      h("h2", {}, "Patent applications around the world"),
      h("p", { class: "lede" },
        "Yearly patent and PCT statistics from the WIPO Statistics Database, with growth, world shares and ranks ",
        "computed and cross-checked by Patent Snapshot. Every figure names its source and release."),
      renderEdition(manifest, overview),
      h("a", { href: "#site-header" }, "Back to top"),
    ),
  );
  await themeLoaded();
  renderWorldCharts(grid, overview, atlas, { cfg, manifest, params });
  // a `#card` or `#section` address has its target only now: scrolled to and focused (Tab goes on from it); `?chart=` is
  // scrolled to again, below the heads just added. Back/Forward and reload keep the place the browser restores.
  if (!restoredVisit()) {
    const target = document.getElementById(location.hash.slice(1) || params.chart || "");
    if (location.hash) target?.focus({ preventScroll: true });
    target?.scrollIntoView();
  }
  return notices;
}

/** embed.html: one chart in compact mode. Own default theme (cfg.embedTheme) when `?theme=` is absent or
 * unknown; a bad theme needs no notice there. */
async function renderEmbedPage(app: HTMLElement, cfg: Config, params: Params, manifest: Manifest): Promise<string[]> {
  const [entities, overview] = await Promise.all([
    loadJson<Entities>("data/entities.json"),
    loadJson<Overview>("data/overview.json"),
  ]);
  const notices = resolveEntityParams(cfg, params, entities);
  notices.push(...(await renderEmbed(app, { cfg, manifest, params, entities, overview })));
  return notices;
}

async function renderMethodsPage(app: HTMLElement, cfg: Config, params: Params, manifest: Manifest): Promise<void> {
  const [overview, entities, swiss, groups, geo, releases] = await Promise.all([
    loadJson<Overview>("data/overview.json"),
    loadJson<Entities>("data/entities.json"),
    loadJson<EntityFile>("data/entity/CH.json").catch(() => null), // example only; page stands without it
    loadJson<GroupsFile>("data/groups.json"),
    loadJson<{ sources: GeoSource[] }>("geo/points.json").catch(() => null), // credit only; page stands without it
    loadReleases(), // null when missing: the versions section says so, the page stands
  ]);
  renderMethods(app, { cfg, params, manifest, overview, entities, swiss, groups, geoSources: geo?.sources ?? [],
    versions: releaseHistory(releases, manifest) });
}

/** `retrySeconds`: the board's boot load, tried again. The disclaimer is shown here when no page footer carries it (the
 * board removes the footer; a failure can come before the footer is drawn). */
function showError(app: HTMLElement, error: unknown, retrySeconds?: number): void {
  const message = error instanceof Error ? error.message : String(error);
  app.replaceChildren(
    h("div", { class: "notice notice-error", role: "alert" },
      h("p", {}, "The data for this page could not be loaded, so no figures are shown."),
      h("p", {}, message),
      h("p", {}, "If you opened the file directly, start the local server described in the README and open the page from it."),
    ),
  );
  if (retrySeconds !== undefined) app.append(h("p", {}, `Trying again in ${retrySeconds} seconds.`));
  const footerSaysIt = document.getElementById("site-footer")?.textContent?.includes(DISCLAIMER) ?? false;
  if (retrySeconds !== undefined || !footerSaysIt) app.append(h("p", { class: "disclaimer" }, DISCLAIMER));
}

/** The board's boot loads (config.json, the manifest): an unattended TV may boot before its network, so a failure
 * shows the error UI, visible (no theme may have loaded yet), and the load is tried again every `retrySeconds`.
 * Loaded fresh (past the browser cache): after a new-version reload the board must load the version its
 * cache-bypassing check saw, else it reloads again until the cache expires. */
async function loadWithRetry<T>(app: HTMLElement, path: string, retrySeconds: number): Promise<T> {
  for (;;) {
    try {
      return await loadFresh<T>(path);
    } catch (error) {
      showError(app, error, retrySeconds);
      revealPage();
      await new Promise((resolve) => setTimeout(resolve, retrySeconds * 1000));
    }
  }
}

/** The conference wallboard: the wallboard theme forced, header and footer left out; the board cites the manifest's
 * releases and data version, so a manifest that cannot load is the page's error, retried until it loads. */
async function startBoard(app: HTMLElement, cfg: Config, params: Params, notices: string[]): Promise<void> {
  setRoute("wallboard");
  params.theme = WALLBOARD_THEME;
  applyTheme(params.theme);
  document.getElementById("site-header")?.remove();
  document.getElementById("site-footer")?.remove();
  const retrySeconds = boardFetchTimeoutSeconds(cfg);
  setFetchTimeout(retrySeconds); // a hanging manifest too: the error UI, never a blank screen
  const manifest = await loadWithRetry<Manifest>(app, "data/manifest.json", retrySeconds);
  await themeLoaded();
  startWallboard(app, cfg, manifest, params, notices);
}

/** Rewrites an old address before anything reads it; true when the browser is leaving for another page. */
function followLegacyAddress(): boolean {
  const target = legacyTarget(currentPage(), location.search, location.hash);
  if (!target) return false;
  if (target.navigate === "location-replace") {
    location.replace(target.href);
    return true;
  }
  history.replaceState(history.state, "", location.pathname + target.href);
  return false;
}

async function start(): Promise<void> {
  if (followLegacyAddress()) return;
  const app = document.getElementById("app") as HTMLElement;
  const noticeArea = document.getElementById("notices") as HTMLElement;
  let cfg: Config;
  if (currentPage() === "overview" && addressView(location.search) === WALLBOARD_VIEW) {
    // the board before config.json: no configured timeout yet, so its default is the timeout and the retry delay
    const bootSeconds = boardFetchTimeoutSeconds();
    setFetchTimeout(bootSeconds); // hanging: the error UI, never a blank or stuck page
    cfg = await loadWithRetry<Config>(app, "config.json", bootSeconds);
  } else {
    try {
      cfg = await loadJson<Config>("config.json");
    } catch (error) {
      revealPage();
      renderFooter(document.getElementById("site-footer") as HTMLElement);
      showError(app, error);
      return;
    }
  }
  // a throw anywhere below shows the error UI; markViewReady in `finally` so a rotating page is never left hidden (opacity 0)
  try {
    const page = currentPage();
    const { params, notices } = readParams(location.search, cfg);
    if (params.rotate && page !== "overview") {
      notices.push("Rotation runs on the overview page only: rotate ignored");
      delete params.rotate;
    }
    if (page === "overview" && params.view === WALLBOARD_VIEW) {
      // before the header: its startRotation would navigate away from the board (`rotate` is the board's interval here)
      await startBoard(app, cfg, params, notices.filter((line) => !line.startsWith("Unknown theme")));
      return;
    }
    if (page === "embed") {
      const asked = new URLSearchParams(location.search).get("theme")?.trim();
      if (!asked || !cfg.themes.includes(asked)) params.theme = cfg.embedTheme;
      notices.length = 0;
    }
    applyTheme(params.theme);
    if (page === "embed") renderEmbedFooter(document.getElementById("site-footer") as HTMLElement, cfg.siteName);
    else {
      renderHeader(document.getElementById("site-header") as HTMLElement, cfg, params);
      renderFooter(document.getElementById("site-footer") as HTMLElement, cfg, params);
    }
    renderNotices(noticeArea, notices);
    try {
      const manifest = await loadJson<Manifest>("data/manifest.json");
      if (page === "embed") {
        setRoute("embed");
        notices.push(...(await renderEmbedPage(app, cfg, params, manifest)));
      } else if (page === "methods") {
        setRoute("methods");
        await renderMethodsPage(app, cfg, params, manifest);
      } else if (page === "about") {
        setRoute("about");
        await renderAbout(app, cfg, params, manifest);
      } else notices.push(...(await renderIndex(app, cfg, params, manifest)));
    } catch (error) {
      showError(app, error);
    }
    renderNotices(noticeArea, notices);
  } catch (error) {
    showError(app, error);
  } finally {
    markViewReady();
  }
}

void start();
