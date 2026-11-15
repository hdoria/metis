import process from "node:process";
import { defineConfig } from "vitepress";
import { metisThemeConfig } from "./theme/metis/config";

const base = process.env.VITEPRESS_BASE ?? "/";

export default defineConfig({
  title: "Métis",
  description:
    "Métis keeps your knowledge in plain Markdown on your own disk, versions it with Git and lets AI agents work on it.",
  base,
  vite: {
    build: {
      target: "esnext",
    },
  },
  ignoreDeadLinks: [/^\/download\/?(?:index)?$/, /^\/releases\/?(?:index)?$/, /^\/(?:#.*)?$/],
  srcExclude: ["landing/**"],
  // Emit the docs home as docs/index.html so /docs/ resolves alongside the landing at /.
  rewrites: { "docs.md": "docs/index.md" },
  cleanUrls: true,
  head: [
    ["link", { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" }],
    ["meta", { property: "og:title", content: "Métis" }],
    [
      "meta",
      {
        property: "og:description",
        content:
          "A free knowledge app that stores notes as Markdown files you own, with Git history and room for AI agents.",
      },
    ],

  ],
  themeConfig: {
    ...metisThemeConfig,
    search: {
      provider: "local",
    },
    sidebar: [
      {
        text: "Start",
        items: [
          { text: "Install Métis", link: "/start/install" },
          { text: "First launch", link: "/start/first-launch" },
          { text: "The starter vault", link: "/start/getting-started-vault" },
          { text: "Open or create a vault", link: "/start/open-or-create-vault" },
        ],
      },
      {
        text: "Concepts",
        items: [
          { text: "Vaults", link: "/concepts/vaults" },
          { text: "Notes", link: "/concepts/notes" },
          { text: "Editor", link: "/concepts/editor" },
          { text: "Spreadsheets", link: "/concepts/spreadsheets" },
          { text: "Properties", link: "/concepts/properties" },
          { text: "Types", link: "/concepts/types" },
          { text: "Relationships", link: "/concepts/relationships" },
          { text: "Files and media", link: "/concepts/files-and-media" },
          { text: "Inbox", link: "/concepts/inbox" },
          { text: "Git", link: "/concepts/git" },
          { text: "AI", link: "/concepts/ai" },
        ],
      },
      {
        text: "Guides",
        items: [
          { text: "Capture a note", link: "/guides/capture-a-note" },
          { text: "Clear the Inbox", link: "/guides/organize-inbox" },
          { text: "Link notes", link: "/guides/use-wikilinks" },
          { text: "Write in the editor", link: "/guides/use-rich-editor" },
          { text: "HTML blocks", link: "/guides/use-html-blocks" },
          { text: "Work with spreadsheets", link: "/guides/use-spreadsheets" },
          { text: "Define a type", link: "/guides/create-types" },
          { text: "Save a custom view", link: "/guides/build-custom-views" },
          { text: "Add a Git remote", link: "/guides/connect-a-git-remote" },
          { text: "Commit and push", link: "/guides/commit-and-push" },
          { text: "Ask the AI", link: "/guides/use-ai-panel" },
          { text: "Set up AI models", link: "/guides/configure-ai-models" },
          { text: "Table of contents", link: "/guides/use-table-of-contents" },
          { text: "Preview media", link: "/guides/use-media-previews" },
          { text: "Display settings", link: "/guides/manage-display-preferences" },
          { text: "Command palette", link: "/guides/use-command-palette" },
        ],
      },
      {
        text: "Templates",
        items: [
          { text: "Vault templates", link: "/templates/vault-templates" },
        ],
      },
      {
        text: "Reference",
        items: [
          { text: "Platforms", link: "/reference/supported-platforms" },
          { text: "Files on disk", link: "/reference/file-layout" },
          { text: "Frontmatter keys", link: "/reference/frontmatter-fields" },
          { text: "Vault expressions", link: "/reference/vault-expressions" },
          { text: "Spreadsheet file format", link: "/reference/spreadsheet-format" },
          { text: "Spreadsheet functions", link: "/reference/spreadsheet-functions" },
          { text: "View filters", link: "/reference/view-filters" },
          { text: "Keyboard shortcuts", link: "/reference/keyboard-shortcuts" },
          { text: "Releases and updates", link: "/reference/release-channels" },
          { text: "Contributing", link: "/reference/contribute" },
          { text: "Editing these docs", link: "/reference/docs-maintenance" },
        ],
      },
      {
        text: "Troubleshooting",
        items: [
          { text: "Vault won't open", link: "/troubleshooting/vault-not-loading" },
          { text: "Git asks for credentials", link: "/troubleshooting/git-auth" },
          { text: "Agent not detected", link: "/troubleshooting/ai-agent-not-found" },
          { text: "Model provider errors", link: "/troubleshooting/model-provider-connection" },
          { text: "Merge conflicts", link: "/troubleshooting/sync-conflicts" },
        ],
      },
    ],
    footer: {
      message: "Free and open source. Your notes stay as Markdown files on your disk.",
      copyright:
        "Métis. <a href='https://github.com/hdoria/metis/blob/main/site/landing/public/creditos.html'>Credits and licenses</a>.",
    },
  },
});
