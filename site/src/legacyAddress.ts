// Every rule for an old address lives here, so old links keep working after a page or theme is renamed or retired.
import { addressHasProfile } from "./params";

/** `replace-state`: the same page, `href` = the query and hash to put after the current path (may be empty).
 * `location-replace`: another page, `href` = its relative address. */
export type LegacyTarget = { href: string; navigate: "replace-state" | "location-replace" };

/** Themes retired by the 2026-12 redesign: the old names open Light, the default. */
const RETIRED_THEMES = ["paper", "light"];
/** `?view=` of the retired dashboard: the overview now, without the view's own keys (its carousel's `rotate` and
 * `slides`), so no notice and no office rotation start. */
const RETIRED_VIEW = "dashboard";
const RETIRED_VIEW_KEYS = ["view", "rotate", "slides"];
/** `?view=` of the former data versions page: now the Methods section `#versions`. Only the theme travels (methods.html
 * shows no rotation); the hash names the section, so the old hash is dropped. On a profile address (its key wins over
 * `view`, params.ts) the old view is only dropped. */
const VERSIONS_VIEW = "releases";
const VERSIONS_ADDRESS = { page: "methods.html", hash: "#versions" };

/** Where an old address leads now, or null when it is current. `page` = `<body data-page>`. Every rule applies to the
 * same query, so an old theme on an old view is rewritten once. */
export function legacyTarget(page: string, search: string, hash: string): LegacyTarget | null {
  const query = new URLSearchParams(search);
  let changed = false;
  const theme = query.get("theme")?.trim();
  if (theme && RETIRED_THEMES.includes(theme)) {
    query.delete("theme");
    changed = true;
  }
  if (page === "overview" && query.get("view")?.trim() === VERSIONS_VIEW && addressHasProfile(query)) {
    query.delete("view");
    changed = true;
  } else if (page === "overview" && query.get("view")?.trim() === VERSIONS_VIEW) {
    const kept = query.get("theme")?.trim();
    const rest = kept ? `?${new URLSearchParams({ theme: kept })}` : "";
    return { href: `${VERSIONS_ADDRESS.page}${rest}${VERSIONS_ADDRESS.hash}`, navigate: "location-replace" };
  }
  if (page === "overview" && query.get("view")?.trim() === RETIRED_VIEW) {
    for (const key of RETIRED_VIEW_KEYS) query.delete(key);
    changed = true;
  }
  if (!changed) return null;
  const rest = query.toString();
  return { href: `${rest ? `?${rest}` : ""}${hash}`, navigate: "replace-state" };
}
