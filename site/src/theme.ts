// Theme = one stylesheet `themes/<name>.css` of custom properties. base.css hides the body until
// `html.theme-ready`, so a page never flashes unstyled; revealPage() is the fallback when loading fails.

let loaded: Promise<void> = Promise.resolve();

/** Settles when the theme stylesheet has loaded (or failed): charts read its custom properties and
 * measure the themed layout, so they draw after this. */
export function themeLoaded(): Promise<void> {
  return loaded;
}

/** Paper is white and printers drop backgrounds: a dark theme prints with Light's colours, from a print-only sheet after
 * its own. */
const PRINT_THEME: Record<string, string> = { dark: "atlas" };

export function applyTheme(name: string): void {
  const root = document.documentElement;
  let link = document.getElementById("theme") as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement("link");
    link.id = "theme";
    link.rel = "stylesheet";
    document.head.append(link);
  }
  const target = link;
  loaded = new Promise((resolve) => {
    const done = (): void => { revealPage(); resolve(); };
    target.addEventListener("load", done, { once: true });
    target.addEventListener("error", done, { once: true });
  });
  link.href = `themes/${name}.css`;
  root.dataset.theme = name;
  applyPrintTheme(link, PRINT_THEME[name]);
}

function applyPrintTheme(after: HTMLLinkElement, name: string | undefined): void {
  let link = document.getElementById("print-theme") as HTMLLinkElement | null;
  if (!name) {
    link?.remove();
    return;
  }
  if (!link) {
    link = document.createElement("link");
    link.id = "print-theme";
    link.rel = "stylesheet";
    link.media = "print";
    after.after(link);
  }
  link.href = `themes/${name}.css`;
}

export function revealPage(): void {
  document.documentElement.classList.add("theme-ready");
}
