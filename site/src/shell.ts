// The page shell: header (brand, main nav, fee status label, theme switch, office rotation) and the route marker
// `<html data-route>` that page-level CSS keys on. main.ts sets the route once per dispatch branch.
import type { Config } from "./data";
import { h } from "./dom";
import { addressParams, pageLink, viewLink, withParams, type Params } from "./params";
import { startRotation } from "./rotation";

export type Page = "overview" | "methods" | "about" | "embed";

export type Route = "home" | "profiles" | "smes" | "women-inventors" | "country" | "office" | "region" | "continent"
  | "methods" | "about" | "embed" | "wallboard";

type NavItem = "overview" | "profiles" | "smes" | "women-inventors";

const NAV: { item: NavItem; href: (cfg: Config, params: Params) => string; label: string }[] = [
  { item: "overview", href: (cfg, params) => pageLink(cfg, params, "./"), label: "Overview" },
  { item: "profiles", href: (cfg, params) => viewLink(cfg, params, "profiles"), label: "Profiles" },
  { item: "smes", href: (cfg, params) => viewLink(cfg, params, "smes"), label: "SMEs" },
  { item: "women-inventors", href: (cfg, params) => viewLink(cfg, params, "women-inventors"), label: "Women inventors" },
];

/** Nav entry marked current for a route: entity and group pages belong to Profiles; methods, about, embed, wallboard: none. */
function navItemFor(route: string | undefined): NavItem | undefined {
  switch (route) {
    case "home": return "overview";
    case "profiles": case "country": case "office": case "region": case "continent": return "profiles";
    case "smes": return "smes";
    case "women-inventors": return "women-inventors";
    default: return undefined;
  }
}

/** Marks the nav entry of `route` (the header may be drawn before or after the route is known). */
function markCurrent(route: string | undefined): void {
  const current = navItemFor(route);
  for (const link of document.querySelectorAll<HTMLElement>(".site-nav a[data-nav]")) {
    if (link.dataset.nav === current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
}

export function setRoute(route: Route): void {
  document.documentElement.dataset.route = route;
  markCurrent(route);
}

/** Theme switch: Apply navigates to this address with the new `?theme=` (charts bake colours at draw time, so
 * a live stylesheet swap would leave them stale). Navigating on `change` would fire on every arrow key of a
 * keyboard user (WCAG 3.2.2), so the choice is committed by Apply. The embed theme is for iframes and is not
 * offered, unless the address already uses it. */
export function themeSwitch(cfg: Config, params: Params): HTMLElement {
  const current = params.theme;
  const offered = cfg.themes.filter((theme) => theme !== cfg.embedTheme || theme === current);
  const select = h("select", { id: "theme-switch" },
    offered.map((theme) => h("option", { value: theme, ...(theme === current ? { selected: "" } : {}) },
      cfg.themeLabels[theme] ?? theme)));
  const apply = h("button", { type: "submit", class: "theme-apply", disabled: "" }, "Apply");
  select.addEventListener("change", () => { apply.disabled = select.value === current; });
  const form = h("form", { class: "theme-switch" }, h("label", {}, "Theme ", select), apply);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const theme = select.value === cfg.defaultTheme ? undefined : select.value;
    location.assign(withParams({ ...addressParams(cfg, params), theme }));
  });
  return form;
}

export const FEE_CALCULATOR_URL = "https://lina-here.github.io/patent-fee-calculator/";

/** The fee label links to the calculator and keeps its "Under development" mark (owner decision 2026-12-30). */
function feeStatus(): HTMLElement {
  return h("a", { class: "fee-status", href: FEE_CALCULATOR_URL, rel: "noopener" },
    "Patent Fee Calculator ", h("small", {}, "Under development"));
}

export function renderHeader(el: HTMLElement, cfg: Config, params: Params): void {
  el.replaceChildren(
    h("a", { class: "brand", href: pageLink(cfg, params, "./") },
      h("span", { class: "brand-name" }, cfg.siteName),
      h("span", { class: "brand-tagline" }, "Patent and PCT statistics"),
    ),
    h("nav", { class: "site-nav", "aria-label": "Main" },
      NAV.map((entry) => h("a", { href: entry.href(cfg, params), "data-nav": entry.item }, entry.label)),
      feeStatus(),
    ),
    h("div", { class: "header-controls" }, themeSwitch(cfg, params), startRotation(cfg, params)),
  );
  markCurrent(document.documentElement.dataset.route);
}
