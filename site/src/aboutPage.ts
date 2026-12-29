// About page (about.html): intro with the author block, then how to cite beside data and terms.
import { copyButton } from "./chartCard";
import { loadJson, type Config, type Manifest, type Overview } from "./data";
import { h } from "./dom";
import { SERIES_TITLES, presentSources } from "./methods";
import { pageLink, shareUrl, viewLink, type Params } from "./params";
import { DISCLAIMER, INDEPENDENCE_STATEMENT, citeText } from "./provenance";
import { SME_VIEW } from "./smePage";

// the author's other public tool; still being built, so the label says so
const FEE_CALCULATOR_URL = "https://lina-here.github.io/patent-fee-calculator/";

export async function renderAbout(app: HTMLElement, cfg: Config, params: Params, manifest: Manifest): Promise<void> {
  const overview = await loadJson<Overview>("data/overview.json");
  const exampleUrl = shareUrl(cfg, pageLink(cfg, params, "./"));
  const [first] = presentSources(overview);
  const example = first
    ? h("blockquote", { class: "cite-example" }, citeText(cfg, SERIES_TITLES[first[0]], exampleUrl, manifest, first[1]))
    : null;
  const dataCenter = "WIPO IP Statistics Data Center";
  app.replaceChildren(
    h("header", { class: "page-intro about-intro" },
      h("p", { class: "kicker" }, "About the project"),
      h("h1", {}, `About ${cfg.siteName}`),
      h("p", { class: "lede" },
        `${cfg.siteName} charts WIPO's yearly patent and PCT statistics and adds its own analysis: growth, world shares, `,
        "ranks and comparisons between countries and offices. It is meant for patent office staff, researchers and students who need figures they can trace and cite."),
      h("section", { id: "author" },
        h("h2", {}, "Author"),
        h("p", {}, `Written and maintained by ${cfg.author}.`),
        // body size, apart from the large name: an address never splits mid-word in the narrow author column
        cfg.contact ? h("p", { class: "author-contact" }, "Contact: ", h("a", { href: `mailto:${cfg.contact}` }, cfg.contact)) : null,
        h("p", { class: "author-other" }, "Also by the author: ",
          h("a", { href: FEE_CALCULATOR_URL, rel: "noopener" }, "Patent Fee Calculator"), " (under development)"),
      ),
    ),
    h("div", { class: "prose about-prose" },
      h("section", { id: "cite" },
        h("h2", {}, "How to cite"),
        h("p", {}, "Every chart has a “Cite this” button with the exact text for that chart, including a link that keeps the theme you chose.",
          example ? " It reads like this:" : null),
        example ? [example, copyButton(example, "Copy example citation")] : null,
      ),
      h("section", { id: "data" },
        h("h2", {}, "Data and terms"),
        h("p", {}, "Figures come from the WIPO Statistics Database. Patent Snapshot does not republish WIPO's datasets: to download data, use the ",
          first ? h("a", { href: first[1].url, rel: "noopener" }, dataCenter) : dataCenter, ". ",
          "Sources, formulas and checks are on the ", h("a", { href: pageLink(cfg, params, "methods.html") }, "methods page"), "."),
        h("p", {}, "The ", h("a", { href: viewLink(cfg, params, SME_VIEW) }, "SMEs page"),
          " cites patent offices' and WIPO's own pages, each linked, checked on the date shown there."),
        h("p", { class: "disclaimer" }, DISCLAIMER),
        h("p", {}, INDEPENDENCE_STATEMENT(cfg.siteName)),
      ),
    ),
  );
}
