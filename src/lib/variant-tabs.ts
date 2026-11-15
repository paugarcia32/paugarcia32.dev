/**
 * Shared behaviour for components that show a dark and a light variant
 * behind tabs (ColorPalette, ThemedCode).
 *
 * Markup contract:
 * - root:   [data-variant-tabs]
 * - tabs:   [data-variant-tab="<id>"]
 * - panels: [data-variant-panel="<id>"]
 *
 * Every switcher starts on the variant that matches the site theme, and
 * picking a variant in one switcher selects it in all of them on the page.
 */

function selectVariant(id: string) {
  for (const root of document.querySelectorAll<HTMLElement>(
    "[data-variant-tabs]",
  )) {
    if (!root.querySelector(`[data-variant-tab="${id}"]`)) continue;
    for (const tab of root.querySelectorAll<HTMLElement>(
      "[data-variant-tab]",
    )) {
      tab.setAttribute("aria-selected", String(tab.dataset.variantTab === id));
    }
    for (const panel of root.querySelectorAll<HTMLElement>(
      "[data-variant-panel]",
    )) {
      panel.hidden = panel.dataset.variantPanel !== id;
    }
  }
}

export function initVariantTabs() {
  for (const root of document.querySelectorAll<HTMLElement>(
    "[data-variant-tabs]",
  )) {
    if (root.dataset.variantTabsReady) continue;
    root.dataset.variantTabsReady = "true";
    for (const tab of root.querySelectorAll<HTMLElement>(
      "[data-variant-tab]",
    )) {
      tab.addEventListener("click", () =>
        selectVariant(tab.dataset.variantTab ?? ""),
      );
    }
  }
  selectVariant(
    document.documentElement.classList.contains("dark") ? "dark" : "light",
  );
}
