import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const repoRoot = path.resolve(import.meta.dirname, '..')
const siteRoot = path.join(repoRoot, 'site')
const outputRoot = path.join(repoRoot, 'src-tauri', 'resources', 'agent-docs')

const sectionOrder = ['start', 'concepts', 'guides', 'templates', 'reference', 'troubleshooting', 'download', 'releases']
const ignoredDirs = new Set(['.vitepress', 'public', 'node_modules', '.DS_Store'])

function titleFromSlug(slug) {
  return slug
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase())
}

function stripFrontmatter(markdown) {
  return markdown.replace(/^---\n[\s\S]*?\n---\n/, '')
}

function stripVPreContainers(markdown) {
  const output = []
  let insideVPreContainer = false

  for (const line of markdown.split('\n')) {
    if (line.trim() === '::: v-pre') {
      insideVPreContainer = true
      continue
    }
    if (insideVPreContainer && line.trim() === ':::') {
      insideVPreContainer = false
      continue
    }
    output.push(line)
  }

  return output.join('\n')
}

function firstHeading(markdown, fallback) {
  const match = markdown.match(/^#\s+(.+)$/m)
  return match?.[1]?.trim() || fallback
}

export function normalizeDocPath(relativePath) {
  return relativePath.replaceAll(path.win32.sep, '/')
}

export function sectionForFile(relativePath) {
  const [firstPart] = relativePath.split('/')
  if (firstPart === 'index.md') return 'home'
  return firstPart.replace(/\.md$/, '')
}

async function listMarkdownFiles(dir, base = dir) {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []

  for (const entry of entries) {
    if (ignoredDirs.has(entry.name)) continue

    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      files.push(...await listMarkdownFiles(fullPath, base))
    } else if (entry.isFile() && entry.name.endsWith('.md')) {
      files.push(normalizeDocPath(path.relative(base, fullPath)))
    }
  }

  return files
}

function sortDocs(files) {
  return files.sort((a, b) => {
    const sectionDiff = sectionOrder.indexOf(sectionForFile(a)) - sectionOrder.indexOf(sectionForFile(b))
    if (sectionDiff !== 0) return sectionDiff
    return a.localeCompare(b)
  })
}

function docUrl(relativePath) {
  const withoutExt = relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '')
  return `/${withoutExt}`.replace(/\/$/, '/') || '/'
}

function formatDoc(doc) {
  return `# ${doc.title}\n\nGenerated from \`site/${doc.path}\` for the docs route \`${doc.url}\`.\n\n${doc.content}`
}

function groupDocsBySection(docs) {
  const bySection = new Map()

  for (const doc of docs) {
    const docsInSection = bySection.get(doc.section) ?? []
    docsInSection.push(doc)
    bySection.set(doc.section, docsInSection)
  }

  return bySection
}

function buildIndex(docs) {
  const bySection = groupDocsBySection(docs)
  const lines = [
    '# Métis agent docs',
    '',
    'Generated from the Markdown pages in site/ so an agent running inside a vault can read the product docs offline.',
    '',
    'Read this map first. For anything specific, run `rg` across this folder.',
    '',
    'Asked to restructure a vault (types, relationships, where notes should live, how to make it readable for people and agents)? Open `pages/templates/vault-templates.md`, then the concept pages for types, relationships, properties, the Inbox, archiving and custom views.',
    '',
  ]

  for (const section of ['home', ...sectionOrder]) {
    const docsInSection = bySection.get(section)
    if (!docsInSection?.length) continue

    lines.push(`## ${titleFromSlug(section)}`, '')
    for (const doc of docsInSection) {
      lines.push(`- [${doc.title}](pages/${doc.path}), route \`${doc.url}\``)
    }
    lines.push('')
  }

  lines.push('## Generated Files', '')
  lines.push('- `all.md`: every page in one file, for a single full read.')
  lines.push('- `search-index.json`: title, headings, section, path and URL of each page.')
  lines.push('- `<section>.md`: the pages of one section joined together.')
  lines.push('- `pages/`: one file per docs page, mirroring site/.')
  lines.push('')

  return lines.join('\n')
}

function buildAgentInstructions() {
  return `# AGENTS.md: Métis docs bundle

Everything here is generated from the Métis documentation at build time. Treat it as the reference for how the app behaves.

Check it before you assume anything about Métis: how notes, types and relationships are stored, what AutoGit does, which shortcuts exist, how the AI panel talks to agents.

When the user wants a better organized vault (clearer types, explicit relationships, notes that people and agents can both navigate), start from \`pages/templates/vault-templates.md\` and pair it with the pages on types, relationships, properties, the Inbox, archiving and custom views. Pick the template that fits how the user already works.

Lookup order:

1. The AGENTS.md at the root of the active vault, for that vault's own conventions.
2. \`index.md\` in this folder, for the map of pages.
3. \`rg\` over this folder for a specific topic: Git, AutoGit, AI, templates, types, properties, relationships, shortcuts, troubleshooting.

If the two disagree, the vault's AGENTS.md decides local conventions and this bundle decides product behavior.
`
}

function searchIndexFor(doc) {
  const headings = [...doc.content.matchAll(/^#{2,3}\s+(.+)$/gm)].map((match) => match[1].trim())
  return {
    title: doc.title,
    path: `pages/${doc.path}`,
    url: doc.url,
    section: doc.section,
    headings,
  }
}

async function main() {
  const files = sortDocs(await listMarkdownFiles(siteRoot))
  const docs = []

  for (const relativePath of files) {
    const raw = await readFile(path.join(siteRoot, relativePath), 'utf8')
    const content = stripVPreContainers(stripFrontmatter(raw)).trim()
    const fallbackTitle = titleFromSlug(path.basename(relativePath, '.md'))
    docs.push({
      content,
      path: relativePath,
      section: sectionForFile(relativePath),
      title: firstHeading(content, fallbackTitle),
      url: docUrl(relativePath),
    })
  }

  await rm(outputRoot, { force: true, recursive: true })
  await mkdir(outputRoot, { recursive: true })

  await writeFile(path.join(outputRoot, 'AGENTS.md'), buildAgentInstructions())
  await writeFile(path.join(outputRoot, 'index.md'), buildIndex(docs))
  await writeFile(path.join(outputRoot, 'all.md'), docs.map(formatDoc).join('\n\n---\n\n'))
  await writeFile(path.join(outputRoot, 'search-index.json'), `${JSON.stringify(docs.map(searchIndexFor), null, 2)}\n`)

  for (const doc of docs) {
    const outputPath = path.join(outputRoot, 'pages', doc.path)
    await mkdir(path.dirname(outputPath), { recursive: true })
    await writeFile(outputPath, formatDoc(doc))
  }

  const bySection = groupDocsBySection(docs)
  for (const [section, docsInSection] of bySection) {
    await writeFile(
      path.join(outputRoot, `${section}.md`),
      docsInSection.map(formatDoc).join('\n\n---\n\n'),
    )
  }

  console.log(`Generated ${docs.length} agent docs in ${path.relative(repoRoot, outputRoot)}`)
}

const entrypointUrl = process.argv[1] ? pathToFileURL(process.argv[1]).href : ''

if (import.meta.url === entrypointUrl) {
  main().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}
