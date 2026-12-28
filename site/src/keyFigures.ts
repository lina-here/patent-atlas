// Key figures (`key-*` chart ids, embeddable; embed.ts): world patents, world PCT, top origin and fastest grower among the
// top origins, each a chart card whose figures show as tiles and as the figures table. Every figure is a pipeline field of
// overview.json, never computed here; a missing figure reads "–" with its reason. The overview lead reuses `yoyReason` and
// `growerBreakNotes`.
import type { Overview, SeriesId, SourceBlock, WorldId } from "./data";
import { h, formatCount } from "./dom";
import { percent } from "./entityPage";
import { PCT_LATE_FILINGS, WORLD_TITLES, seriesBreaksIn, seriesBreakNotes } from "./methods";
import { WORLD_SERIES, type CardBuilder, type CardContent } from "./overview";

/** The key-figure card ids, in embed order. */
export const KEY_FIGURE_IDS = ["key-world-patents", "key-world-pct", "key-top-origin", "key-top-grower"] as const;
export type KeyFigureId = (typeof KEY_FIGURE_IDS)[number];

const [KEY_WORLD_PATENTS, KEY_WORLD_PCT, KEY_TOP_ORIGIN, KEY_TOP_GROWER] = KEY_FIGURE_IDS;
/** No page shows a key-figure card: an embed's full-page link opens the overview card with the same figures. */
const KEY_FIGURE_CHART: Record<KeyFigureId, string> = {
  "key-world-patents": "world-trend", "key-world-pct": "pct-world-trend", "key-top-origin": "top-origins", "key-top-grower": "fastest-growers",
};
const NO_DATA = "There is no data to draw this chart.";

/** One figure of a key-figure tile: `id` = its `data-figure`; `reason` = why the value is "–". */
type KeyFigure = { id: string; label: string; value: string; reason?: string };

function figuresVisual(figures: KeyFigure[]): HTMLElement {
  return h("dl", { class: "tiles key-figures" }, figures.map((figure) => h("div", { class: "tile", "data-figure": figure.id },
    h("dt", { class: "tile-label" }, figure.label),
    h("dd", { class: "tile-value" }, figure.value),
    figure.reason ? h("dd", { class: "tile-reason" }, figure.reason) : null)));
}

/** A key-figure card's content: its figures as tiles and as the figures table. */
function keyContent(parts: { title: string; note: string; figures: KeyFigure[]; source: SourceBlock; footnotes?: string[] }): CardContent {
  const { figures, ...rest } = parts;
  return {
    ...rest,
    draw: () => figuresVisual(figures),
    table: {
      headers: ["Figure", "Value"],
      rows: figures.map((figure) => [figure.label, figure.reason ? `${figure.value} (${figure.reason})` : figure.value]),
      numeric: [false, true],
    },
  };
}

/** Why a world year-on-year change is null: a series break (overview `series_breaks` names it), or no figure in the data.
 * Also the overview lead's change line. */
export function yoyReason(overview: Overview, world: WorldId, year: number): string {
  const block = overview.world_yoy?.[world];
  if (!block) return "No year-on-year figure in this data version.";
  if (block.yoy_null_reason[String(year)] === "series_break") {
    const named = seriesBreaksIn(overview, { world: true, series: WORLD_SERIES[world], first: year - 1, last: year }).map((entry) => entry.label);
    return `Not computed: series break in ${year}${named.length > 0 ? ` (${named.join(", ")})` : ""}, not comparable with ${year - 1}.`;
  }
  return `No figure for ${year}.`;
}

function worldKey(overview: Overview, world: WorldId, id: string, what: string): CardBuilder {
  return {
    id,
    build: () => {
      const year = overview.world_last_year[world];
      const value = overview[world][String(year)] ?? null;
      const change = overview.world_yoy?.[world]?.yoy[String(year)] ?? null;
      return keyContent({
        title: `${WORLD_TITLES[world]}, ${year}`,
        note: what,
        figures: [
          { id: "value", label: `Applications, ${year}`, value: formatCount(value), ...(value === null ? { reason: `No figure for ${year}.` } : {}) },
          { id: "change", label: `Change from ${year - 1}`, value: percent(change, overview.method.rounding.decimals.yoy, true),
            ...(change === null ? { reason: yoyReason(overview, world, year) } : {}) },
        ],
        source: overview.world_sources[world],
      });
    },
  };
}

function topOriginKey(overview: Overview, source: SourceBlock): CardBuilder["build"] {
  return () => {
    const year = overview.top_year;
    const top = [...overview.top_origins].sort((a, b) => a.rank - b.rank)[0];
    const none = top ? undefined : "No origin ranked in this data.";
    return keyContent({
      title: `Top origin of patent applications, ${year}`,
      note: "By country of residence of the first-named applicant.",
      figures: [
        { id: "origin", label: `Origin ranked first, ${year}`, value: top?.label ?? "–", ...(none ? { reason: none } : {}) },
        { id: "value", label: `Applications, ${year}`, value: formatCount(top?.value) },
        { id: "share", label: `Share of ${overview.share_denominator.origin_apps}, ${year}`,
          value: percent(top?.share, overview.method.rounding.decimals.share),
          ...(top && top.share === null ? { reason: "No world total published for this year." } : {}) },
      ],
      source,
    });
  };
}

/** Footnotes for the series breaks inside the grower's growth window (top_grower.breaks): WIPO's note when the data list it.
 * Also the overview lead's fast-grower line. */
export function growerBreakNotes(overview: Overview, code: string, label: string, breaks: number[], first: number): string[] {
  const series: SeriesId = "origin_apps";
  const listed = seriesBreakNotes(overview, { code, series, first, last: overview.top_year, growth: false });
  const entries = seriesBreaksIn(overview, { code, series, first, last: overview.top_year });
  return breaks.map((year) => {
    const at = entries.findIndex((entry) => entry.year === year);
    const text = at >= 0 ? listed[at].text : `Series break ${year} in WIPO's ${label} origin data.`;
    return `${text} The growth rate spans this break.`;
  });
}

function topGrowerKey(overview: Overview, source: SourceBlock): CardBuilder["build"] {
  return () => {
    const { cagr_years: years, rounding: { decimals } } = overview.method;
    const end = overview.top_year;
    const period = `${end - years}–${end}`;
    const grower = overview.top_grower ?? null;
    return keyContent({
      title: `Fastest grower among the top ${overview.top_n} origins, ${period}`,
      note: `Compound annual growth over ${years} years, among the top ${overview.top_n} origins by applications in ${end} only, so small bases do not dominate.`,
      figures: [
        { id: "origin", label: `Origin, rank ${grower ? grower.rank : "–"} in ${end}`, value: grower?.label ?? "–",
          ...(grower ? {} : { reason: "No growth rate computable for the top origins in this data." }) },
        { id: "growth", label: `Annual growth ${period}`, value: percent(grower?.cagr10, decimals.cagr, true) },
        { id: "value", label: `Applications, ${end}`, value: formatCount(grower?.value) },
      ],
      source,
      ...(grower && grower.breaks.length > 0 ? { footnotes: growerBreakNotes(overview, grower.code, grower.label, grower.breaks, end - years) } : {}),
    });
  };
}

/** The four key-figure cards (embeddable by id). Pipeline fields only: world totals and `world_yoy`, the
 * first of `top_origins`, `top_grower`. */
export function keyFigureCards(overview: Overview): CardBuilder[] {
  const origin = overview.sources.origin_apps;
  const originCard = (id: string, title: string, build: (src: SourceBlock) => CardBuilder["build"]): CardBuilder =>
    (origin ? { id, build: build(origin) } : { id, build: () => null, problem: { title, message: NO_DATA } });
  const linked = (builder: CardBuilder): CardBuilder => ({ ...builder, build: () => {
    const content = builder.build();
    return content && { ...content, linkChart: KEY_FIGURE_CHART[builder.id as KeyFigureId] };
  } });
  return [
    worldKey(overview, "world_office", KEY_WORLD_PATENTS, "WIPO's world total (code WD), all offices; change computed from WIPO's totals."),
    worldKey(overview, "pct_world", KEY_WORLD_PCT, `WIPO's PCT total (code ZZ), by filing date. ${PCT_LATE_FILINGS}`),
    originCard(KEY_TOP_ORIGIN, "Top origin of patent applications", (src) => topOriginKey(overview, src)),
    originCard(KEY_TOP_GROWER, "Fastest grower among the top origins", (src) => topGrowerKey(overview, src)),
  ].map(linked);
}
