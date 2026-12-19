<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:17463F,100:79B9A5&height=210&section=header&text=M%C3%A9tis&fontColor=F6F5ED&fontSize=64&fontAlignY=36&desc=a%20second%20brain%20made%20of%20plain%20files&descAlignY=58&descSize=18" width="100%" alt="Métis" />

<img src="https://readme-typing-svg.demolab.com?font=JetBrains+Mono&weight=600&size=20&pause=1300&color=79B9A5&center=true&vCenter=true&width=760&lines=Markdown+files+in+a+folder+you+own;History+and+sync+through+git;Types%2C+relationships+and+saved+views;Spreadsheets+that+live+inside+a+note;Claude+Code+and+Codex+work+in+the+vault" alt="What Métis does" />

<br/>

<a href="#install"><img src="https://img.shields.io/badge/install-v0.1.0-17463F?style=for-the-badge&logo=github&logoColor=F6F5ED" alt="Install v0.1.0" /></a>
<a href="https://github.com/hdoria/metis/releases"><img src="https://img.shields.io/badge/macOS-Apple%20Silicon-18332E?style=for-the-badge&logo=apple&logoColor=79B9A5" alt="macOS Apple Silicon" /></a>
<a href="LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0-18332E?style=for-the-badge" alt="AGPL-3.0" /></a>
<img src="https://img.shields.io/badge/Tauri%202%20%C2%B7%20React%2019-18332E?style=for-the-badge&logo=tauri&logoColor=79B9A5" alt="Tauri 2 and React 19" />
<img src="https://img.shields.io/badge/MCP-12%20tools-18332E?style=for-the-badge&logo=anthropic&logoColor=79B9A5" alt="MCP server with 12 tools" />
<a href="https://metisapp.com.br"><img src="https://img.shields.io/badge/metisapp.com.br-17463F?style=for-the-badge&logo=googlechrome&logoColor=F6F5ED" alt="metisapp.com.br" /></a>

<br/><br/>

**Métis** is a free desktop app for what you know. Every note is a Markdown file in a folder on your disk.<br/>
Git keeps the history. Types, relationships and views give the folder some structure.<br/>
And an AI agent can read and edit the same files through the Métis MCP server.

</div>

<br/>

## The problem

I have written notes in a dozen apps over twenty years. Every one of them eventually locked the notes somewhere: a database I could not read, an export that lost the links, a sync service that went away. Moving out always cost a weekend.

Then AI agents arrived and the cost got worse. An agent is only useful when it can read your context, and most note apps keep that context behind an API you have to ask nicely. I wanted a folder of text files that an agent opens the same way I do.

So Métis starts from one rule: if the app disappears tomorrow, the vault still opens in any text editor, and its history is still in git. Everything else is built on top of that.

## Without and with Métis

| Without | With Métis |
|---|---|
| Notes in a proprietary database, exported with losses | `.md` files with YAML frontmatter, in a folder you pick |
| "Who changed this and when?" has no answer | Per-file history and diffs from git, sync through your own remote |
| A person and a project are just two pages | `type: Person` and `type: Project` notes, linked by wikilink properties like `owner: "[[person-caio-mendes]]"` |
| Lists you rebuild by hand every week | Saved views under `views/`, filtered and sorted by any property |
| Numbers in a separate spreadsheet file | A note with `_display: sheet` is a spreadsheet with formulas, still a Markdown file |
| Pasting context into a chat window | The agent calls `search_notes` and `get_note` and reads the files itself |

<br/>

## What it looks like

<!-- screenshots: captured from demo-vault-v2 -->
<div align="center">
<img src="docs/images/metis-notes.png" width="100%" alt="Métis with the Sumi Advocacia vault open on the Lins Family Estate Inventory note, its properties panel showing owner Bianca Torres and status Done" />
<br/>
<sub><b>Notes</b>: the Lins estate matter from the Sumi Advocacia sample vault. The owner, the quarter and the status are frontmatter properties; the links to Bianca and to 26q1 are wikilinks.</sub>
<br/><br/>
<img src="docs/images/metis-spreadsheet.png" width="100%" alt="The Sumi caseload plan note shown as a spreadsheet with matters, billable hours and revenue by month" />
<br/>
<sub><b>Spreadsheets</b>: the Sumi caseload plan, a 36-month model of matters, hours and fees. It is a note with <code>_display: sheet</code>, so the data stays in the Markdown file.</sub>
<br/><br/>
<img src="docs/images/metis-agent.png" width="100%" alt="The Padaria Aurora Labor Defense note open next to the Métis AI panel, set to Claude in Vault Safe mode" />
<br/>
<sub><b>Agent panel</b>: the Padaria Aurora matter with the AI panel open. The agent runs on your machine (Claude Code here) and Vault Safe mode keeps it to file, search and edit tools.</sub>
<br/><br/>
<sub>Sumi Advocacia is invented: a nine-person law firm in Pinheiros, São Paulo. Its vault ships in <code>demo-vault-v2/</code> and is what <code>pnpm dev</code> opens.</sub>
</div>

<br/>

## Talking to it

The Métis MCP server gives an agent twelve tools over the vault. It reads with `search_notes` and `get_note`, writes with `create_note`, `update_note` and `append_to_note`, and can point at things in the open window with `open_note` and `highlight_editor`. The examples below run against the Sumi vault.

<details open>
<summary><b>Claude Code in a terminal: what is due this week</b></summary>

<br/>

```text
you     Caio runs the deadline review on Monday. What should he look at
        for the Aurora case?

claude  → search_notes { query: "Aurora" }
        → get_note { path: "project-aurora-labor-defense.md" }
        → get_note { path: "procedure-weekly-deadline-review.md" }

        Padaria Aurora Labor Defense is Active in 26q3, owned by Helena Sumi.
        Two open items:
        1. Timesheets for 2022 are still missing (2023 and 2024 are in).
        2. The initial hearing is set for the second half of the quarter.
        The Monday review walks the next 15 business days, starting from
        Friday's court publications. If the hearing date falls in that
        window, it needs an owner and a draft date.
```

</details>

<details>
<summary><b>Claude Code in a terminal: logging a decision</b></summary>

<br/>

```text
you     From the partners meeting on 2026-03-02: Lívia owes an intake
        proposal by April. Put that on the intake project.

claude  → get_note { path: "project-metis-intake.md" }
        → append_to_note {
            path: "project-metis-intake.md",
            content: "- Partners meeting [[event-partners-meeting-2026-03-02]]:
                      intake proposal due from [[person-livia-prado]] by April."
          }
        → open_note { path: "project-metis-intake.md" }

        Added one line at the end of Move Intake to Métis and opened it
        in a tab. I used append_to_note, so nothing above it changed.
```

</details>

<details>
<summary><b>Codex in the Métis panel: a new procedure</b></summary>

<br/>

```text
you     We need a Monthly billing close procedure. Lívia owns it.

codex   → get_vault_context {}
        → get_note { path: "procedure-weekly-deadline-review.md" }
        → create_note {
            path: "procedure-monthly-billing-close.md",
            content: "---\ntype: Procedure\nowner: \"[[person-livia-prado]]\"\n
                      cadence: Monthly\n---\n\n# Monthly Billing Close\n..."
          }
        → highlight_editor { element: "properties",
                             path: "procedure-monthly-billing-close.md" }

        Created Monthly Billing Close with the same shape as the weekly
        review: type Procedure, owner Lívia Prado, cadence Monthly. The
        properties panel is highlighted so you can check them.
```

</details>

<sub><code>create_note</code> refuses to overwrite an existing file. <code>update_note</code> takes an optional <code>expectedMtime</code> from <code>get_note</code> and fails if the note changed in between. That guard is there because I edit the same notes the agent does.</sub>

<br/>

## Install

**Download:** coming soon. The signed, notarized build for Apple Silicon Macs (macOS 11 or later) is ready in the release pipeline, and public downloads will show up on [GitHub Releases](https://github.com/hdoria/metis/releases) and [metisapp.com.br](https://metisapp.com.br). Signed builds update themselves from `metisapp.com.br/updates`.

Until then, build it. You need Node 26, pnpm 10 (through `corepack`), Rust, git and the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/) for your system.

```bash
git clone https://github.com/hdoria/metis.git
cd metis
corepack enable
pnpm install
pnpm tauri dev      # desktop app, named "Métis Dev", with its own settings
pnpm dev            # same UI in a browser on localhost:5202, against the sample vault
```

Unsigned Linux and Windows x86-64 installers are available in passing [desktop workflow runs](https://github.com/hdoria/metis/actions/workflows/desktop-platforms.yml). Linux, Windows and Intel Macs also build from source. See [desktop compatibility builds](docs/linux-desktop.md) for supported formats and test instructions. The repository also has a web build (`pnpm build:web`), a vault server in `apps/server/` and an Expo app for iPhone and iPad in `apps/mobile/`. Neither the web nor the mobile app has a public release yet.

### Connect an agent

In the app, open **Connect External AI Tools**. Métis checks that Node 18+ or Bun is on your `PATH`, and one confirmation writes a `metis` entry into every config it knows: `~/.claude.json` and `~/.claude/mcp.json` for Claude Code, `~/.cursor/mcp.json`, the Antigravity config, the generic `~/.config/mcp/mcp.json` and OpenCode's `opencode.json`. Nothing is written before you confirm. **Disconnect** removes the entry from all of them.

The agent panel inside Métis runs Claude Code, Codex and six other CLIs you already have installed, with the same MCP server attached. Each vault stores one permission mode for the panel: **Vault Safe** (file, search and edit tools) or **Power User** (adds local shell commands).

<br/>

## How it works

```mermaid
flowchart LR
  UI[React UI] -- invoke --> Core[Rust core]
  Core --> Vault[(Vault: .md files)]
  Core --> Git[system git]
  Agent[Claude Code / Codex] -- stdio --> MCP[Métis MCP server]
  MCP --> Vault
  MCP -- open, highlight --> Bridge[WebSocket bridge]
  Bridge --> UI
```

The webview never touches the disk. Every read and write goes through a Rust command that checks the path stays inside the vault. Git is the system `git`, so your SSH keys and credential helpers work and Métis stores no credentials. The index cache lives in `~/.metis/cache`, outside the vault, because a cache inside it would end up committed and fought over in merges.

Telemetry is off unless you turn it on, and a build without Sentry or PostHog keys sends nothing even then.

<br/>

## Docs

- [Getting started](docs/GETTING-STARTED.md): your first hour with the code.
- [Architecture](docs/ARCHITECTURE.md): processes, the vault format, sync, MCP, web and mobile.
- [User docs](site/docs.md): concepts, guides and reference, also built with `pnpm docs:build`.
- [macOS releases](docs/macos-release.md): the signed draft pipeline and the updater.
- [CI](docs/ci.md): what GitHub Actions checks on every push to main.

<br/>

## Contributing

Bugs and ideas go to [Issues](https://github.com/hdoria/metis/issues). For a bug, give the platform, the build and the steps. Keep a pull request to one change, run `pnpm lint`, `pnpm build`, `pnpm l10n:validate` and the tests that cover it, and test against a throwaway vault. The details are in [CONTRIBUTING.md](CONTRIBUTING.md).

<br/>

## License

[AGPL-3.0-or-later](LICENSE). Dependency notices are on the [credits page](site/landing/public/creditos.html). Your notes are yours.

<br/>

<div align="center">
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:79B9A5,100:17463F&height=110&section=footer" width="100%" alt="" />
</div>
