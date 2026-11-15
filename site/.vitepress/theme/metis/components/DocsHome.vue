<script setup lang="ts">
// Docs home: the landing's full-bleed blue hero (ASCII field, display headline, white-on-blue CTAs, search) with the
// docs sections as cards pulled up into the band. Everything is editable from the page's frontmatter under `metis:`
// (see README); the defaults below only fill what the page leaves out.
import { useData, withBase } from "vitepress"
import { computed } from "vue"
import AsciiField from "./AsciiField.vue"
import PhIcon from "./PhIcon.vue"

type Action = { text: string; link: string; icon?: string; theme?: "primary" | "alt" }
type Section = { icon?: string; title: string; text?: string; link: string }

const DEFAULTS = {
  kicker: "Documentation",
  title: ["Your notes are files.", "Here is how Métis reads them."],
  text: "Set up the app, see how a vault is put together on disk, then put Git and AI agents to work on it.",
  actions: [
    { text: "Install Métis", link: "/start/install", icon: "rocket-launch", theme: "primary" },
    { text: "Open the starter vault", link: "/start/getting-started-vault", theme: "alt" },
  ] as Action[],
  search: "Search the docs",
  sections: [
    { icon: "rocket-launch", title: "Start here", text: "Get the app running and point it at a folder of notes.", link: "/start/install" },
    { icon: "graph", title: "Concepts", text: "How a note, its frontmatter and its links turn into types and relationships.", link: "/concepts/vaults" },
    { icon: "compass", title: "Guides", text: "Short recipes for capture, linking, views, spreadsheets, Git sync and the AI panel.", link: "/guides/capture-a-note" },
    { icon: "squares-four", title: "Templates", text: "Starting structures for a vault, and how to bend them to your work.", link: "/templates/vault-templates" },
    { icon: "book-open", title: "Reference", text: "Lookup tables: files on disk, frontmatter keys, formulas, filters, shortcuts.", link: "/reference/supported-platforms" },
    { icon: "lifebuoy", title: "Troubleshooting", text: "Symptoms first, then the fix. Loading, Git, agents, providers, conflicts.", link: "/troubleshooting/vault-not-loading" },
  ] as Section[],
}

const { frontmatter } = useData()
const d = computed(() => {
  const t = (frontmatter.value.metis ?? {}) as Partial<typeof DEFAULTS> & { title?: string | string[] }
  const title = t.title ?? DEFAULTS.title
  return { ...DEFAULTS, ...t, title: Array.isArray(title) ? title : [title] }
})
const href = (l: string) => (/^https?:/.test(l) ? l : withBase(l))

// opens VitePress local search (it listens for Cmd/Ctrl+K on window)
function openSearch() {
  window.dispatchEvent(new KeyboardEvent("keydown", { key: "k", code: "KeyK", metaKey: true, ctrlKey: true, bubbles: true }))
}
</script>

<template>
  <div class="tl-home">
    <header class="tl-hero">
      <AsciiField />
      <div class="tl-hero-copy">
        <p class="tl-pill tl-rise" style="--i: 0" data-calm>{{ d.kicker }}</p>
        <h1 class="tl-hero-title">
          <span v-for="(line, i) in d.title" :key="i" class="tl-ml"><span :style="{ '--i': i }" data-calm>{{ line }}</span></span>
        </h1>
        <p class="tl-hero-text tl-rise" style="--i: 2" data-calm>{{ d.text }}</p>
        <div class="tl-hero-actions tl-rise" style="--i: 3">
          <a v-for="a in d.actions" :key="a.link" :href="href(a.link)" :class="['tl-btn', a.theme === 'alt' ? 'tl-btn-alt' : 'tl-btn-primary']" data-calm>
            <PhIcon v-if="a.icon" :name="a.icon" :size="20" />{{ a.text }}
          </a>
        </div>
        <button v-if="d.search" type="button" class="tl-hero-search tl-rise" style="--i: 4" @click="openSearch" data-calm>
          <PhIcon name="magnifying-glass" :size="18" /><span>{{ d.search }}</span><kbd>⌘ K</kbd>
        </button>
      </div>
    </header>
    <section class="tl-sections" aria-label="Documentation sections">
      <ul>
        <li v-for="(s, i) in d.sections" :key="s.link" class="tl-card tl-rise" :style="{ '--i': 5 + i * 0.5 }">
          <span class="tl-tile"><PhIcon :name="s.icon ?? 'file-text'" :size="24" /></span>
          <h2><a :href="href(s.link)">{{ s.title }}</a></h2>
          <p v-if="s.text">{{ s.text }}</p>
          <PhIcon class="tl-card-arrow" name="arrow-up-right" :size="20" />
        </li>
      </ul>
    </section>
  </div>
</template>
