// Node-side helpers for .vitepress/config.ts (no Vue imports, safe to import from the config).
// Landing routes live at the site root and are NOT VitePress pages, so every link into them carries
// target: "_self", which makes VitePress do a full page load instead of a client-side route.
import type { DefaultTheme } from "vitepress"

export const LANDING = { home: "/", features: "/#features", download: "https://github.com/hdoria/metis", releases: "https://github.com/hdoria/metis/releases" }

/** Docs sections, shared by the nav dropdown and the docs home cards. */
export const DOC_SECTIONS: DefaultTheme.NavItemWithLink[] = [
  { text: "Overview", link: "/docs/" },
  { text: "Start", link: "/start/install" },
  { text: "Concepts", link: "/concepts/vaults" },
  { text: "Guides", link: "/guides/capture-a-note" },
  { text: "Templates", link: "/templates/vault-templates" },
  { text: "Reference", link: "/reference/supported-platforms" },
  { text: "Troubleshooting", link: "/troubleshooting/vault-not-loading" },
]

/** Top nav that reads as one site with the landing: Features (landing) · Docs (this site) · Releases. Download is a button (Layout.vue). */
export const metisNav: DefaultTheme.NavItem[] = [
  { text: "Features", link: LANDING.features, target: "_self" },
  { text: "Docs", activeMatch: "^/(docs|start|concepts|guides|templates|reference|troubleshooting)(/|$)", items: DOC_SECTIONS },
  { text: "Releases", link: LANDING.releases, target: "_self" },
]

/** Slim ASCII bands on the first page of each docs section (Layout.vue reads themeConfig.metis.bands). */
export const DOC_BANDS: Record<string, { kicker: string; title: string; text?: string }> = {
  "/start/install": { kicker: "Start here", title: "Zero to a working vault", text: "Install or build Métis, then open the starter vault or your own folder." },
  "/concepts/vaults": { kicker: "Concepts", title: "What lives in a vault", text: "Markdown files and YAML frontmatter. Everything else is read from them." },
  "/guides/capture-a-note": { kicker: "Guides", title: "Do one thing well", text: "Each guide covers one task, from first note to Git push." },
  "/reference/supported-platforms": { kicker: "Reference", title: "Look it up", text: "Tables you check while working: keys, formulas, filters, shortcuts." },
  "/troubleshooting/vault-not-loading": { kicker: "Troubleshooting", title: "Something broke", text: "Start from what you see on screen and work back to the cause." },
}

/** themeConfig fragment: logo goes back to the landing; options read by Layout.vue live under `metis`. */
export const metisThemeConfig = {
  logoLink: { link: LANDING.home, target: "_self" },
  siteTitle: "Métis",
  nav: metisNav,
  metis: { github: "https://github.com/hdoria/metis", download: LANDING.download, bands: DOC_BANDS },
}
