// Overview lead (spec: Overview row): global totals panel with the picker, the leading origins table with sparklines,
// the fastest grower line and the credit line. Every figure is an overview.json / manifest field; nothing typed into copy.
import type { Atlas } from "./atlas";
import type { Config, Manifest, Overview, TopOrigin, WorldId, YearMap } from "./data";
import { growerBreakNotes, yoyReason } from "./keyFigures";
import { formatCount, h } from "./dom";
import { fixedHalfAway } from "./format";
import { PCT_LATE_FILINGS, seriesBreaksIn } from "./methods";
import { targetLink, viewLink, type Params } from "./params";
import { releaseLabel } from "./provenance";
import { svg } from "./svg";

export type LeadContext = {
  overview: Overview; manifest: Manifest; atlas: Atlas | null; picker: HTMLElement; cfg: Config; params: Params;
};

/** Origins in the table (the full ranking is the top-origins card). */
const LEAD_ROWS = 6;
/** Years in a sparkline, ending at `top_year`. */
const SPARK_YEARS = 8;
/** Sparkline geometry in viewBox units: step per year, top and bottom of the line, dot radius. */
const SPARK_STEP = 16;
const SPARK_TOP = 3;
const SPARK_BOTTOM = 29;
const SPARK_DOT = 3.5;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "+6.0%" / "-1.2%" / "0.0%" at `places` (method rounding); "+" only when the rounded text is non-zero. */
function signed(value: number, places: number): string {
  const text = fixedHalfAway(value, places);
  return `${value > 0 && /[1-9]/.test(text) ? "+" : ""}${text}%`;
}

/** "2026-12-04" -> "4 Dec 2026"; any other form is shown as written. */
function shortDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined;
  return match && month ? `${Number(match[3])} ${month} ${match[1]}` : iso;
}

/** One world total: link or heading label, count, change from the year before (null -> its reason, never 0). */
function total(ctx: LeadContext, world: WorldId, label: HTMLElement, showYear: boolean): HTMLElement[] {
  const { overview } = ctx;
  const year = overview.world_last_year[world];
  const value = overview[world][String(year)] ?? null;
  const change = overview.world_yoy?.[world]?.yoy[String(year)] ?? null;
  return [
    label,
    h("strong", {}, formatCount(value), showYear ? h("span", { class: "lead-year" }, ` in ${year}`) : null),
    h("p", {}, change === null ? yoyReason(overview, world, year) : `${signed(change, overview.method.rounding.decimals.yoy)} from ${year - 1}`),
  ];
}

function totalsPanel(ctx: LeadContext): HTMLElement {
  const years = ctx.overview.world_last_year;
  const same = years.world_office === years.pct_world;
  return h("div", { class: "lead-panel" },
    h("p", { class: "kicker" }, same ? `Global totals / ${years.world_office}` : "Global totals"),
    total(ctx, "world_office", h("h1", {}, h("a", { href: "#world-trend" }, "Patent applications")), !same),
    total(ctx, "pct_world", h("a", { href: "#pct-world-trend" }, "PCT applications"), !same),
    h("small", {}, PCT_LATE_FILINGS),
    ctx.picker,
    h("a", { class: "browse", href: viewLink(ctx.cfg, ctx.params, "profiles") }, "Browse all profiles"),
  );
}

/** Sparkline of `values` over `years` (own vertical range; broken at nulls and at series breaks), or the reason it is not drawn. */
function sparkline(ctx: LeadContext, row: TopOrigin, years: number[], values: YearMap): HTMLElement {
  const points = years.map((year) => ({ year, value: values[String(year)] ?? null }));
  const known = points.filter((point): point is { year: number; value: number } => point.value !== null);
  if (known.length < 2) return h("td", { class: "spark" }, "Not enough years to draw a trend.");
  const first = years[0];
  const breaks = new Set(seriesBreaksIn(ctx.overview, { code: row.code, series: "origin_apps", first, last: years[years.length - 1] })
    .map((entry) => entry.year));
  const low = Math.min(...known.map((point) => point.value));
  const high = Math.max(...known.map((point) => point.value));
  const middle = (SPARK_TOP + SPARK_BOTTOM) / 2;
  const x = (year: number): number => (year - first) * SPARK_STEP;
  const y = (value: number): number => (high === low ? middle : SPARK_BOTTOM - (SPARK_BOTTOM - SPARK_TOP) * (value - low) / (high - low));
  let path = "";
  let previous: number | null = null;
  for (const point of points) {
    if (point.value === null) {
      previous = null;
      continue;
    }
    const joined = previous === point.year - 1 && !breaks.has(point.year);
    path += `${joined ? "L" : "M"}${x(point.year)} ${y(point.value).toFixed(2)}`;
    previous = point.year;
  }
  if (!path.includes("L")) return h("td", { class: "spark" }, "Not enough years to draw a trend."); // no two adjacent years
  const last = known[known.length - 1];
  const width = x(years[years.length - 1]);
  const text = points.map((point) => `${point.year}: ${point.value === null ? "no figure" : formatCount(point.value)}`).join("; ");
  return h("td", { class: "spark" },
    svg("svg", { "aria-hidden": "true", viewBox: `${-SPARK_DOT - 0.5} 0 ${width + 2 * SPARK_DOT + 1} ${SPARK_BOTTOM + SPARK_TOP}` },
      svg("path", { class: "spark-line", d: path }),
      svg("circle", { class: "spark-dot", cx: x(last.year), cy: y(last.value).toFixed(2), r: SPARK_DOT })),
    h("span", { class: "visually-hidden" }, text));
}

function originRow(ctx: LeadContext, row: TopOrigin, years: number[] | null): HTMLElement {
  const places = ctx.overview.method.rounding.decimals.share;
  const bar = h("i", {});
  if (row.share !== null) bar.style.width = `${row.share}%`; // CSSOM, not markup: CSP and Trusted Types allow it
  const values = ctx.atlas?.values.origin_apps.values[row.code] ?? {};
  return h("tr", {},
    h("td", {}, String(row.rank).padStart(2, "0")),
    h("th", { scope: "row" }, h("a", { href: targetLink(ctx.cfg, ctx.params, { country: row.code }) }, row.label)),
    years ? sparkline(ctx, row, years, values) : null,
    h("td", {}, formatCount(row.value)),
    h("td", {}, h("span", { class: "share" }, bar), h("span", { class: "share-value" }, row.share === null ? "–" : `${fixedHalfAway(row.share, places)}%`)),
  );
}

/** "India grew fastest among the top 20 origins of 2025, with 16.8% compound annual growth from 2015 to 2025." */
function fastLine(ctx: LeadContext): HTMLElement | null {
  const { overview } = ctx;
  const grower = overview.top_grower ?? null;
  if (!grower) return null;
  const end = overview.top_year;
  const start = end - overview.method.cagr_years;
  const notes = grower.breaks.length > 0 ? growerBreakNotes(overview, grower.code, grower.label, grower.breaks, start) : [];
  return h("p", { class: "fast" },
    h("a", { href: targetLink(ctx.cfg, ctx.params, { country: grower.code }) }, grower.label),
    ` grew fastest among the top ${overview.top_n} origins of ${end}, with `,
    h("b", {}, `${fixedHalfAway(grower.cagr10, overview.method.rounding.decimals.cagr)}% compound annual growth`),
    ` from ${start} to ${end}.`,
    notes.map((note) => ` ${note}`));
}

function originsIndex(ctx: LeadContext): HTMLElement {
  const { overview } = ctx;
  const end = overview.top_year;
  const years = ctx.atlas ? Array.from({ length: SPARK_YEARS }, (_, index) => end - SPARK_YEARS + 1 + index) : null;
  const head = (text: string, attrs: Record<string, string> = {}): HTMLElement => h("th", { scope: "col", ...attrs }, text);
  return h("div", { class: "index" },
    h("p", { class: "kicker" }, `Applicant residence / ${end}`),
    h("h2", { id: "origins-title" }, "Leading origins"),
    h("table", { "aria-labelledby": "origins-title" },
      h("thead", {}, h("tr", {},
        head("#", { "aria-label": "Rank" }),
        head("Origin"),
        years ? head(`${years[0]}–${String(end).slice(-2)}`, { class: "spark" }) : null,
        head("Filings"),
        head("World share"))),
      h("tbody", {}, overview.top_origins.slice(0, LEAD_ROWS).map((row) => originRow(ctx, row, years)))),
    fastLine(ctx),
    h("small", {}, "By residence of the first-named applicant. Shares use WIPO’s world total.",
      years ? h("span", { class: "spark" }, " Each trend has its own scale.") : null),
    h("a", { href: "#top-origins" }, `View all ${overview.top_n} origins`),
  );
}

/** "WIPO Statistics Database · November 2026 release · Retrieved and versioned 4 Dec 2026 · Analysis by Patent Snapshot". */
function credit(ctx: LeadContext): HTMLElement {
  const { overview, manifest } = ctx;
  const names = [...new Set([overview.world_sources.world_office.name, overview.world_sources.pct_world.name,
    ...(overview.sources.origin_apps ? [overview.sources.origin_apps.name] : [])])];
  const { ips, pmh } = manifest.releases;
  const releases = ips === pmh ? [`${releaseLabel(ips)} release`] : [`${releaseLabel(ips)} patent release`, `${releaseLabel(pmh)} PCT release`];
  const retrieved = `${manifest.version ? "Retrieved and versioned" : "Retrieved"} ${shortDate(manifest.retrieved)}`;
  return h("small", { class: "credit" }, [...names, ...releases, retrieved, `Analysis by ${ctx.cfg.siteName}`].join(" · "));
}

/** The overview's first block: `section.lead` (the page's h1 is in its totals panel). */
export function renderLead(ctx: LeadContext): HTMLElement {
  return h("section", { class: "lead" }, totalsPanel(ctx), originsIndex(ctx), credit(ctx));
}
