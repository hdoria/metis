# Build custom views

Generated from `site/guides/build-custom-views.md` for the docs route `/guides/build-custom-views`.

# Build custom views

A view is a question you ask often enough that you want it on the sidebar. Métis stores each one as a YAML file in `views/` inside the vault, so views travel with the notes and go through Git like everything else.

## Write the question first

Before you touch the dialog, write the sentence the view answers. For Sumi Advocacia:

- Which matters are still open? (`type` equals `Project`, `status` not `Closed`)
- What is waiting on Caio for the Weekly deadline review? (`belongs_to` contains `procedure-weekly-deadline-review`)
- Which clause notes has nobody reviewed since the Vale Norte filing? (`reviewed_on` before a date)

A view that tries to answer three questions at once answers none of them well. Make a second view.

## Create one in the app

Click `+` on the **VIEWS** header in the sidebar (**Create view**). Name it, build the conditions, save. Right-click an existing view for **Edit view**, **Customize icon & color…** and **Delete view**. Double-click or press `F2` to rename it, which changes the display name and leaves the filename alone.

The builder gives you AND/OR groups: **Match all conditions** or **Match any condition**, plus **Add filter** and **Add group** for nesting. Eight operators are offered there: equals, does not equal, contains, does not contain, is empty, is not empty, before, after. There is a `.*` toggle per condition that treats your value as a case-insensitive regular expression.

Sorting and visible columns are not in that dialog. You set them from the note list once the view is selected, through the column picker (**Customize Active matters columns**) and the sort control. Both write back into the view file. Saving the view from the dialog afterwards clears the stored sort, so set sort last.

## The file

```yaml
name: Active matters
icon: gavel
color: blue
sort: "modified:desc"
listPropertiesDisplay:
  - status
  - belongs_to
filters:
  all:
    - field: type
      op: equals
      value: Project
    - any:
        - field: status
          op: equals
          value: Intake
        - field: status
          op: equals
          value: Litigation
```

`name` and `filters` are required. `filters` must hold exactly one `all` or `any` group at the root, and a group's children can be conditions or further groups with no depth limit. `order` controls the sidebar position. The filename has to end in `.yml`, and Métis derives it from the name when it creates the file (`active-matters.yml`).

Hand-editing gets you two operators the dialog does not offer, `any_of` and `none_of`, which take a YAML list:

```yaml
filters:
  all:
    - field: status
      op: any_of
      value: [Intake, Litigation, Appeal]
```

A view file Métis cannot parse is skipped quietly. It will not appear in the sidebar and no error is shown, so check the file when a view goes missing.

## Fields you can filter on

Built in: `type`, `status`, `title`, `filename`, `archived`, `favorite`, and `body` (the note snippet, not the whole file). Every other field name is matched against relationship keys first, then frontmatter property keys, which is how `belongs_to` and `reviewed_on` work. An unknown field behaves as empty.

List values, including multi-target relationships, are tested element by element, so `contains` on `related_to` matches when any target matches.

Archived notes are left out unless a condition mentions `archived`. Only Markdown notes are considered.

## Dates that keep moving

`before` and `after` accept relative values that resolve when the view runs:

- `today`, `yesterday`, `tomorrow`
- `3 days ago`, `one week ago`, `two months ago`
- `in 2 weeks`, `in 30 days`
- An absolute `2026-03-02`

So "contracts nobody has looked at since the quarter started" is `field: reviewed_on`, `op: before`, `value: one month ago`, and it stays true next month without editing. The value input in the dialog previews what it resolves to, and says so when it does not recognize the text.

Dates come from frontmatter properties you maintain, such as `hearing_date` or `reviewed_on`. There is no built-in filter field for file modification time, so a view cannot ask "changed this week" on its own.

More detail in [View Filters](/reference/view-filters), and [file layout](/reference/file-layout) for where `views/` sits in the vault.

---

# Capture a note

Generated from `site/guides/capture-a-note.md` for the docs route `/guides/capture-a-note`.

# Capture a note

Capture has one job: get the thought into the vault before you lose it. Filing it is a separate job, and it happens later during Inbox review.

## Press the shortcut and type

`Cmd+N` on macOS, `Ctrl+N` on Windows and Linux. Métis writes the file immediately at the vault root with a placeholder name like `untitled-note-1775839204.md`, opens it, and leaves an empty `# ` heading at the top.

Type the title into that heading. With **Auto-rename untitled notes from first H1** enabled (Settings, **Titles & Filenames**), the filename follows the heading as soon as it becomes a real title, so the placeholder name becomes `aurora-hearing-moved-to-14-april.md`. Turn the setting off and the file keeps its placeholder name until you rename it from the breadcrumb bar.

You never save. Métis writes the file 1.5 seconds after you stop typing, and `Cmd+S` forces it sooner.

## What a real capture looks like

Caio Mendes is reviewing deadlines at Sumi Advocacia when the court clerk calls. He presses `Cmd+N` and types:

```md
# Aurora hearing moved to 14 April

Clerk called. Helena needs to know before Friday.
Check the collision with the Vale Norte filing deadline.
```

No `type` and no relationships. That is a finished capture. The note shows up in the Inbox and waits there until he gets to it.

## Variations worth knowing

- With a folder selected in the sidebar, **Create New Note in Current Folder** from the command palette puts the new file in that folder. Without a selection it goes to the vault root.
- When the kind of note is already obvious, run **New Person** or **New Project** (one command per type in your vault). The note is created with that `type` already set, plus the placeholders, property defaults and body template its Type document declares.
- Quick Open (`Cmd+P`) doubles as capture: type a title, and when nothing matches you get **Create note "Lívia Prado"**.

## Structure now or structure later

My test is whether I would have to stop and think. A new opposing counsel is obviously `type: Person`, and a note about the Aurora hearing obviously has `belongs_to: "[[project-aurora-labor-defense]]"`, so typing those takes two seconds. Anything that needs a decision waits.

During a phone call is exactly when people invent a third type that means the same as two existing ones. The decision is cheaper in [Organize the Inbox](/guides/organize-inbox), with the whole week's captures in front of you.

---

# Commit and push

Generated from `site/guides/commit-and-push.md` for the docs route `/guides/commit-and-push`.

# Commit and push

At Sumi Advocacia most people never press a Git button. AutoGit commits their edits in the background, and the person who cares about history (Helena, mostly) commits by hand when a change deserves a real message.

## AutoGit

Settings, Git section, **Enable AutoGit**. It needs a vault that is a Git repository. Once on, Métis commits saved changes and pushes them if there is a remote.

A commit happens after one of two waits:

| Setting | Default | Counts from |
| --- | --- | --- |
| **Idle threshold (seconds)** | 90 | your last edit |
| **Inactive-app grace period (seconds)** | 30 | the moment the Métis window lost focus |

It skips the run when there is nothing to commit or when the editor still holds unsaved text, so it never commits half a word.

Messages are plain counts by default: `Updated 3 notes`, or `Updated 3 files` if something besides Markdown changed. **Use AI for AutoGit commit messages** asks your configured model for a short description instead, and drops back to the count when the model does not answer.

A failure shows a toast, "AutoGit failed: {error}". The most common one on a fresh machine is a missing author, and that toast tells you the two `git config --global` commands (`user.name`, `user.email`) to run.

## Pulls happen on their own

Whether or not AutoGit is on, Métis pulls when the vault opens, when the window comes back into focus, and every **Pull interval (minutes)** (Sync & Updates, default 5). Pulls requested less than 30 seconds apart run once.

So Lívia can finish the monthly billing close on her laptop and shut it, and when Caio clicks into Métis the next morning the notes are already on his machine.

## Committing by hand

The **Commit** button is in the status bar; the palette calls it **Commit & Push**. Hover it to see what it will do: **Commit and push changes** with a remote, **Commit changes locally** without one. In the second case the dialog also says "This vault has no git remote configured. Métis will create a local commit only."

The dialog shows the changed files, the **Commit author** Git resolved, and a message box (`Commit message...`). `Cmd+Enter` or `Ctrl+Enter` commits.

**Generate** drafts the message from the diff. With an AI target configured you get "Drafted commit message with AI"; without one, "Drafted commit message from changed files", built from the file names. No changes gives "No changed files to summarize". The palette version is **Generate Commit Message from Diff**.

Before committing, I open **Changes** and read the diffs, especially after an agent has been in the vault. Each row has **Restore note** and **Discard changes** for the edits that should not ship. My rule is one matter per commit: if a partner asks why the Aurora defense note changed, the answer should be one commit, not a sweep across three clients.

## When a push bounces

Métis sorts push errors into four messages:

| Message | Meaning |
| --- | --- |
| **Push rejected: remote has new commits. Pull first, then push.** | Another machine pushed first |
| **Push failed: authentication error. Check your credentials.** | Git could not log in; see [Git Authentication](/troubleshooting/git-auth) |
| **Push failed: network error. Check your connection and try again.** | Offline or the host is down |
| **No remote configured.** | Add one: [Add a Git remote](/guides/connect-a-git-remote) |

The fix for the first is pull, then push again. Métis pulls with `git pull --no-rebase`, so you get a merge commit and nobody's history is rewritten. The result is "Already up to date", a count of updated vault files, or "Merge conflict in {n} file(s)", which is covered in [Merge conflicts](/troubleshooting/sync-conflicts).

If the vault is a subfolder of a larger repository, these messages start with `Parent repository:`. Pull and push work on the whole repository; status and commits stay inside the vault folder.

---

# Set up AI models

Generated from `site/guides/configure-ai-models.md` for the docs route `/guides/configure-ai-models`.

# Set up AI models

A model provider gives you chat over your notes. It reads the context Métis sends and answers; at most it can create one new note. If you want something that edits existing files or runs commands, set up a local agent instead (see [AI](/concepts/ai) for where that line sits).

All of this lives in Settings, under **Model providers**.

## Example: Claude for the whole firm

Bianca wants every new chat at Sumi Advocacia to go to Anthropic, with the key kept out of the vault.

1. Click **Add API model** and pick Anthropic as the **Provider**. The endpoint and the variable name `ANTHROPIC_API_KEY` fill in.
2. Type a **Name** that will make sense in the target menu, like "Claude (firm)", and a **Model ID** her account can call.
3. Set **API key storage** to **Read from env var**, and export `ANTHROPIC_API_KEY` in her shell profile.
4. Press **Test model**. A working setup answers "Connection works. The model replied successfully."
5. Choose the entry as **Default AI target**.

From then on every new chat starts on that model. For a single conversation, the **AI target** menu in the AI panel overrides the default.

## Providers

| Provider | Button | Base URL | Key variable |
| --- | --- | --- | --- |
| Anthropic | **Add API model** | filled in | `ANTHROPIC_API_KEY` |
| OpenAI | **Add API model** | filled in | `OPENAI_API_KEY` |
| Gemini | **Add API model** | filled in | `GEMINI_API_KEY` |
| OpenRouter | **Add API model** | filled in | `OPENROUTER_API_KEY` |
| OpenAI-compatible | **Add API model** | you type it | your choice |
| Ollama | **Add local model** | `http://127.0.0.1:11434/v1` | usually none |
| LM Studio | **Add local model** | `http://127.0.0.1:1234/v1` | usually none |

An OpenAI-compatible entry with an empty base URL fails with "Custom API providers need a base URL." For Ollama and LM Studio, the **Model ID** has to be one the server already has, such as `llama3.2`.

## Three places for a key

| **API key storage** | Where the key is |
| --- | --- |
| **Read from env var** | Nowhere on disk that Métis owns. It reads the named variable from its own environment or your login shell. If it is unset: "Environment variable {name} is not set for this AI provider." |
| **Save locally in Métis** | `ai-provider-secrets.json` in the app config folder, readable only by your user account. |
| **No key** | Nothing. Right for most local servers. |

In no case does the key go into vault settings, which means it cannot reach Git by accident. I prefer the env var: the same key then works for other tools on the machine, and rotating it is a shell edit.

## When the test fails

**Test model** makes a real call. On failure it shows the provider's reply (cut short when long), and that reply usually tells a bad key apart from a model ID the account cannot use. [Model provider errors](/troubleshooting/model-provider-connection) lists the usual suspects.

What Métis sends, in case you are reading server logs:

- Anthropic gets `/messages`, with a 4096-token output cap unless the model entry sets its own. Everyone else gets `/chat/completions`.
- Requests time out after 120 seconds.
- For Ollama, a base URL starting `http://localhost` is sent to `http://127.0.0.1` instead.
- If the model entry says it supports tools, the request includes exactly one, `create_note`. That is how "draft an intake note for the Lins family inventory" ends with a file in the vault and not a block of text to paste.

---

# Add a Git remote

Generated from `site/guides/connect-a-git-remote.md` for the docs route `/guides/connect-a-git-remote`.

# Add a Git remote

Helena set up the firm's vault this way: she created an empty private repository on the Git host, copied its SSH URL into Métis, and every note she had already committed went up in the first push. Until then the vault had history but lived on one disk. The remote is what puts it on a second machine.

## Connect it

1. Click the remote chip in the status bar (**Add a remote to this vault**), or run **Add Remote to Current Vault** from the command palette.
2. Paste the URL into **Repository URL**, either `git@host:owner/repo.git` or `https://host/owner/repo.git`.
3. Press **Connect Remote**.

Métis adds it as `origin`, checks that Git has a commit author, and runs a fetch with `--prune` to see what is already there.

Métis has no login of its own for Git hosts. It calls the system `git`, so whatever already works in your terminal (SSH keys, Git Credential Manager, another credential helper) works here.

## What Métis checks before pushing

The safe cases go through:

- **An empty repository.** Your branch is pushed with `-u`, and Métis confirms it pushed your local commits and now tracks `origin/<branch>`.
- **A repository made from this vault**, where your branch exists, shares a base with yours and is not ahead. Métis pushes and sets tracking; your commits stay as they are.

Anything else is turned down, and the `origin` it just added is removed, so a failed attempt changes nothing:

| Situation | What you see |
| --- | --- |
| Branches exist, none with your branch's name | "This repository already has git branches, but not '{branch}'. Use an empty repository or one created from this vault." |
| No shared history | "This repository has unrelated history. Use an empty repository or one created from this vault." |
| The remote branch has commits you lack | Refused. Which side wins is your call, so sort it out in a terminal. |
| The vault already has a remote | "This vault already has a remote configured." Change or remove it with `git remote` |

I prefer it strict. Merging a stranger's history into a client vault by accident is a worse outcome than an error message.

## Logging in

The fetch and push in this flow are the only Git calls Métis runs interactively, so a credential helper can ask once and remember. For HTTPS remotes on macOS it also runs `git credential fill` first, which picks up a password the Keychain already has.

Every later call (background pulls, pushes, status) is non-interactive and fails with a message. So if connecting reports an authentication problem, fix Git itself before going further: [Git Authentication](/troubleshooting/git-auth).

## Afterwards

The status bar chip shows where you stand against `origin`: **In sync with remote**, **{count} ahead** or **{count} behind**. Day-to-day work is in [Commit and push](/guides/commit-and-push).

---

# Create types

Generated from `site/guides/create-types.md` for the docs route `/guides/create-types`.

# Create types

A type is an ordinary note whose frontmatter says `type: Type`. Its title is the type name, and every note carrying `type: Project` belongs to the Project type. There is no schema engine behind it, which is why a type costs almost nothing to create and nothing to change.

## Create one

Click `+` on the **TYPES** header in the sidebar (**Create new type**), or run **New Type** from the command palette. Give it a name, such as `Matter`. Métis writes `matter.md` at the vault root:

```yaml
---
type: Type
---
# Matter
```

Creating a type that already exists is refused, and so is deleting a type while notes still use it. The message tells you how many notes stand in the way, and you change their `type` first.

## Shape how it behaves

Right-click the type in the sidebar for **Change display name…**, **Customize icon & color…** and **Delete type**. The customize popover offers **Icon** (with a search box), **Color** and **Template**. Everything it writes is plain frontmatter you can also edit by hand:

```yaml
---
type: Type
_icon: gavel
_color: "#3b82f6"
_order: 0
_sidebar_label: Matters
_list_properties_display:
  - status
  - belongs_to
_sort: "modified:desc"
---
# Matter
```

| Field | What it does |
| --- | --- |
| `_icon` | A Phosphor icon name in kebab-case, such as `gavel` or `briefcase`. The picker in the app searches the same list. |
| `_color` | The accent used for the type and its notes. A hex value or a named color. |
| `_order` | Position in the sidebar. Lower comes first. |
| `_sidebar_label` | An explicit sidebar label, which also turns off automatic pluralization for this type. |
| `_list_properties_display` | Properties shown as chips on notes of this type in the note list. |
| `_sort` | Default note list order, as `modified:desc`, `created:asc`, `title:asc`, `status:asc` or `property:<name>:asc`. |
| `visible` | Set it to `false` to keep the type out of the sidebar. |

## What a new Matter starts with

When Rafael runs **New Matter**, Métis copies fields and body from the Type note into the new file. Here is the firm's Matter type:

```yaml
---
type: Type
_icon: gavel
court:
hearing_date:
status: Intake
belongs_to:
---
# Matter

## Facts

## Strategy

- [ ] Confirm the filing deadline
```

| In the Type note | In each new Matter |
| --- | --- |
| `court:` with no value | An empty `court` field waiting to be filled |
| `status: Intake` | `status: Intake` |
| `belongs_to:` with no value | An empty relationship slot |
| `_icon`, `_color` and other `_` keys | Nothing; they describe the type |
| `title`, `template` | Nothing; reserved |
| The `## Facts` / `## Strategy` / checklist body | The same body |

The body rule needs care. Métis copies the text under the `# Matter` heading only if some line in it looks like a skeleton: a `## ` heading, a `- [ ] ` item, or a `Label:` line. A Type note whose body is just a paragraph explaining when to use the type keeps that paragraph to itself. If you want both an explanation and a template, put the template in a `template:` frontmatter field and write the explanation in the body.

## How many types Sumi Advocacia actually needs

Five: Note, Person, Project, Topic and Procedure. Matters are Projects (`project-aurora-labor-defense`, `project-vale-norte-contract`, `project-lins-estate`). The firm's recurring routines are Procedures (`New client intake`, `Weekly deadline review`, `Monthly billing close`). Clients are People and companies, and the rest is Notes.

What they do not need is a type per practice area. Litigation, Client intake, Deadline control and Billing are answers to "which part of the firm is this", and a property or a saved view handles that question better than a type does. A type earns its place when several notes share a role, show the same properties and get listed together.

Next: [Build custom views](/guides/build-custom-views) for listing notes across types, and [Types](/concepts/types) for how types sit in the vault model.

---

# Manage display preferences

Generated from `site/guides/manage-display-preferences.md` for the docs route `/guides/manage-display-preferences`.

# Manage display preferences

Open Settings with `Cmd+,` (`Ctrl+,` on Windows and Linux). What you set there stays on this computer. Helena can run Métis dark on her laptop and light on the office iMac, against the same vault, and neither setting ends up in Git.

Two things are exceptions, and both are on purpose: zoom is remembered per vault, and a single note's width is written into the note.

## Language and dates

**Display language** picks the interface language. **System ({language})** uses the operating system's language when Métis has it and English when it does not. A string that has not been translated yet shows in English, so a partial translation is still usable.

**Date display** changes how dates read outside the fields where you edit them:

| Option | 11 May 2026 shows as |
| --- | --- |
| **ISO** | 2026-05-11 |
| **Friendly** | May 11, 2026 |
| **European** | 11/5/2026 |
| **US** | 5/11/2026 |

In a firm where everyone reads `11/5` as the 11th of May, the US option is a trap. I use ISO because it is also what the frontmatter contains, so the screen and the file agree.

## Theme

Under **Appearance** there are four choices. **Light** and **Dark** do what they say. **Hybrid** keeps the sidebar dark and the note light. **System** tracks the operating system and switches with it during the day.

From the command palette you can reach **Use Light Mode**, **Use Dark Mode** and **Use System Theme**. Hybrid has no palette command, so pick it in Settings.

## How much fits on screen

Zoom runs from 80% to 150% in steps of 10: `Cmd+=` and `Cmd+-` to change it, `Cmd+0` (**Reset Zoom**) for 100%. The palette label includes the current value, for example **Zoom In (110%)**. The level is stored per vault on this machine, so a vault you only open on a projector can sit at 130% without affecting the others.

Width has two levels. **Default note width** in Settings is **Normal** (a comfortable line length for prose) unless you change it to **Wide**. Any one note can differ: the breadcrumb bar has **Switch to wide note width**, and the choice is saved as `_width: wide` in that note's frontmatter, so it follows the file to other machines. Bianca sets it on the hearing calendar table and leaves her drafting notes at Normal.

The palette has **Use Wide Note Width** for the open note and **Use Wide Note Width by Default** for the setting. Sheet notes and HTML file previews ignore all of this and always use the full width.

## Type names in the sidebar

With **Pluralize type names in sidebar** on (the default), a type called Project gets a section called Projects. The plural is guessed from English rules, so unusual names can come out wrong.

For one type, set `_sidebar_label` on its Type note; that beats the setting. Sumi Advocacia writes `_sidebar_label: Matters` on Project because lawyers say matter, not project. To see every type name exactly as written, switch the setting off.

## Which files appear

**Hide files and folders ignored by Git** (on by default) keeps anything in `.gitignore` out of notes, search, quick open and the folder tree. The **All Notes visibility** switches for PDFs, images and other files are covered in [Use media previews](/guides/use-media-previews).

---

# Organize the Inbox

Generated from `site/guides/organize-inbox.md` for the docs route `/guides/organize-inbox`.

# Organize the Inbox

The Inbox is every Markdown note that has not been marked organized yet. A note leaves it when you say it is done, not when it looks tidy.

## What lands in the Inbox

Métis shows a note in the Inbox when all of these hold:

- It is a visible Markdown note.
- It is not archived.
- It is not a Type document.
- Its frontmatter does not say `_organized: true`.

The pills at the top of the list narrow it by age: **Week**, **Month**, **All**, each with a count. Start with **Week** when the backlog is large. When nothing is left you see **All notes are organized**.

## Mark a note organized

`Cmd+E` on macOS, `Ctrl+E` on Windows and Linux. The same action sits in the breadcrumb bar as **Set note as organized**, and in the command palette as **Mark as Organized**. All three write `_organized: true` into the note's frontmatter, which is what removes it from the Inbox.

Got it wrong? **Mark as Unorganized** sends it back.

For a batch, select several notes in the list and use **Organize selected notes**. The same bulk bar offers **Archive selected notes** and **Permanently delete selected notes**.

With **Auto-advance to next Inbox item** on (Settings, **Workflow**), marking a note organized opens the next visible Inbox note right away. That turns triage into one keystroke per note.

## What Bianca does to each note

Bianca Torres reviews the Sumi Advocacia Inbox every Monday. For each note she decides one thing: does this note need to be found again, and from where?

A note about a hearing date for the Lins inventory becomes:

```yaml
---
type: Note
belongs_to: "[[project-lins-estate]]"
_organized: true
---
```

A note that turned out to be a reminder gets archived. A note that was a duplicate gets deleted. A note whose title said nothing useful (`# Ligar depois`) gets a real title first, because the title is what she will search for in three months.

## Stop at useful

Setting `type` and one relationship covers most notes. Add `status` when the note tracks work that can be finished, such as a note under the Weekly deadline review procedure. Skip the rest.

Before filling in anything else, Bianca names the view or search that will read it. "Matters by court" justifies a `court` field. "Might be handy" does not.

## Turning the Inbox off

**Organize notes explicitly** in Settings, **Workflow**, controls the whole workflow. Turn it off and the Inbox section disappears, the organize toggle goes away, and All Notes becomes the default list. That is a fair choice if you file notes as you write them. Everything described above assumes it is on, which is the default.

Related: [Capture a note](/guides/capture-a-note) for the other half of the loop, and [the Inbox concept page](/concepts/inbox) for the reasoning behind it.

---

# Ask the AI

Generated from `site/guides/use-ai-panel.md` for the docs route `/guides/use-ai-panel`.

# Ask the AI

Every Monday Caio Mendes opens the AI workspace and types one prompt: "Compare the filing dates in [[project-aurora-labor-defense]] and [[project-vale-norte-contract]] and list anything due before Friday." Both notes go along with the question, because a `[[wikilink]]` in a prompt attaches that note's content before sending. The header shows `+ {count} linked` so he can see how much is leaving with the message.

None of this appears unless **Enable Métis AI features** is on in Settings. With it off, the AI workspace, the palette mode and the related commands are hidden.

## Asking without leaving the note

For a quick question mid-draft, press `Cmd+K` and type a space before anything else. That space flips the command palette into AI mode (the footer reads `{agent} mode` and `↵ send`), and the open note goes along as context. Bianca uses it to check a clause against the estate inventory without opening a second panel.

Anything longer, or anything you want to come back to, belongs in the workspace, which keeps a list of chats in its sidebar.

## The controls at the top

| Control | What it decides |
| --- | --- |
| **AI target** | Who answers. Grouped into **Local agents**, **Local models** and **API models**; agents carry an **Installed** or **Unavailable** tag. Empty, it says **No installed AI targets**. |
| **Model** | Only for agents that publish a model list. **Agent default** leaves the choice to the CLI. Remembered per agent on this computer. |
| **Vault Safe** / **Power User** | Vault Safe allows file, search and edit tools only. Power User adds shell commands in this vault. Stored per vault. |

Flipping the permission mode while an answer is streaming changes the next message, not the current one.

Chat management lives in the sidebar: **New chat**, **Archive chat**, and **Open in separate window** for a second monitor (**Dock AI workspace** puts it back).

## Reading the answer

Each reply has **Copy response** and **Regenerate response**. **Fork chat from here** starts a branch at that point, which is how I try a second follow-up without losing the first thread. Tool calls show as **Tool use** blocks with their input and output, and agents that stream their reasoning get a collapsible **Reasoning** block.

**Stop response** cuts a stream short. What arrived so far stays, marked "Stopped.", and the target you picked is still selected for the next prompt.

## When the target does not answer

While Métis checks for the agent, the panel says "Checking AI agent availability". If the check fails you see "{agent} is not available on this machine", and the prompt box says "{agent} is not installed. Open AI Agents in Settings." Install that CLI or pick another target. If it is installed and still not found, go to [Agent not detected](/troubleshooting/ai-agent-not-found).

Local and API models skip this check since there is no program to look for. They only need an endpoint that responds, set up in [Set up AI models](/guides/configure-ai-models).

## Check the files afterwards

Vault Safe limits the tools, and an edit tool can still rewrite a whole note. Before committing what an agent did, open **Changes** or switch the editor to **Git diff** and read it. Having the vault in Git is what makes that cheap; see [Commit and push](/guides/commit-and-push).

---

# Use the command palette

Generated from `site/guides/use-command-palette.md` for the docs route `/guides/use-command-palette`.

# Use the command palette

`Cmd+K` on macOS, `Ctrl+K` on Windows and Linux. One input, every command Métis can run right now, no menu hunting.

Arrow keys move, `Enter` runs, `Esc` closes. The footer repeats it: **↑↓ navigate**, **↵ select**, **esc close**.

## How the matching works

The placeholder says **Type a command...**, and typing filters as you go. Métis matches your characters in order, so they do not have to be next to each other: `tog ai` finds **Toggle AI Panel** and `cmp` finds **Commit & Push**.

Each command is matched against its label first, then its hidden keywords, then its group name. That is why `outline` finds **Toggle Table of Contents** and `inspector` finds **Toggle Properties Panel**, even though neither word appears in those labels. When nothing matches you get **No matching commands**.

With an empty query, commands are grouped in a fixed order: Navigation, Note, Git, View, Settings. Once you type, results are ranked by score instead.

## Only what is available

The palette hides commands that cannot run. **Toggle Diff Mode** appears only when the open note has uncommitted Git changes. **Zoom In (150%)** drops out at the maximum. Git commands need a Git vault. So an empty-looking palette is telling you something about the current state.

Commands that exist in your vault but not in anyone else's are the type commands. Sumi Advocacia gets **New Project**, **New Person**, **New Procedure** for creating notes, and **List Projects**, **List People** for jumping to a type's notes. Add a type and its commands appear.

## The ones worth memorizing

Most of what you reach for daily has a shortcut, and the palette shows it next to the command:

| Command | Shortcut |
| --- | --- |
| **New Note** | `Cmd+N` |
| **Save Note** | `Cmd+S` |
| **Mark as Organized** | `Cmd+E` |
| **Add to Favorites** | `Cmd+D` |
| **Toggle Properties Panel** | `Cmd+Shift+I` |
| **Toggle Table of Contents** | `Cmd+Shift+T` |
| **Toggle AI Panel** | `Cmd+Shift+L` |
| **Toggle Raw Editor** | `Cmd+\` |
| **Open in New Window** | `Cmd+Shift+O` |
| **Open Settings** | `Cmd+,` |

Plenty of commands have no shortcut and live only here: **New Type**, **Change Note Type…**, **Move Note to Folder…**, **Export note as PDF**, **Set Note Icon**, **Commit & Push**, **Pull from Remote**, **Resolve Conflicts**, **Reload Vault**, **Repair Vault**, **Restore Deleted Note**.

## Asking the agent instead

Start your input with a space and the palette switches to AI mode. The footer changes to the agent's name plus **↵ send**, and what you type goes to the configured AI target. Useful for "summarize the open Vale Norte note" when you do not want to open the panel.

## Quick Open is a different palette

`Cmd+P` (or `Cmd+O`) opens Quick Open, which searches notes by title. The palette's **Search Notes** command opens the same thing. Type a title, pick a result. When nothing matches, it offers **Create note "Lívia Prado"** so a missing note is one keystroke away.

The full list of bindings is in [Keyboard Shortcuts](/reference/keyboard-shortcuts).

---

# Use HTML Blocks

Generated from `site/guides/use-html-blocks.md` for the docs route `/guides/use-html-blocks`.

# Use HTML Blocks

A fenced `html` block in a note renders as a live preview, locked inside a sandbox. On disk it is still just a code fence, so the file stays readable anywhere. I reach for one when a note needs a layout Markdown cannot draw, like a status card at the top of a matter.

## A card for the Aurora matter

This sits at the top of `project-aurora-labor-defense`. It reads the note's own frontmatter, one cell of the caseload plan and the lead's name from another note:

````md
```html height="240"
<style>
  .card { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; font: 14px system-ui; }
  .k { opacity: .6; font-size: 11px; text-transform: uppercase; }
  .v { font-size: 20px; font-weight: 600; }
</style>

<div class="card">
  <div><p class="k">Status</p><p class="v">{{upper(status)}}</p></div>
  <div><p class="k">Next hearing</p><p class="v">{{formatDate(hearing_date, "long")}}</p></div>
  <div><p class="k">Lead</p><p class="v">{{[[person-helena-sumi]].title}}</p></div>
  <div><p class="k">Fees 26q1</p><p class="v">{{formatCurrency([[sumi-caseload-plan]].C2, "BRL", 0)}}</p></div>
</div>
```
````

Pick **HTML block** in the slash menu to insert an empty one. Changing the markup is a raw-mode job (`Cmd+\`); the preview cannot be typed into.

Everything between `{{` and `}}` is filled in before the HTML is cleaned. A bare name like `status` is a property of this note (`this.status` means the same). After a wikilink, `.title` or any property name reads another note, `.C2` reads a sheet cell and `.3` reads a body line. [Vault Expressions](/reference/vault-expressions) has the helper list.

When an expression cannot be resolved, the braces stay on screen as typed. A misspelled property shows up as `{{hearng_date}}`, which is easier to catch than an empty box.

## Height

The fence takes `height="..."` in pixels, between 180 and 960. Missing, out of range or not a number gives 320. Quotes are optional, single or double.

To resize without opening raw mode, drag the bottom edge of the preview, or focus the **Resize height** handle: `ArrowUp`/`ArrowDown` change it by 24 px, `PageUp`/`PageDown` by 96 px, `Home` goes back to 320. The block toolbar has **Copy source**, **Open raw editor** and **Reset height**.

## What the sandbox removes

The preview is an iframe with no network. Before it renders, Métis cleans the markup:

| You wrote | What happens |
| --- | --- |
| `<script>` | Removed, unless the fence opts in (next section) |
| `<link>`, `<iframe>`, `<embed>`, `<object>`, `<base>`, `<meta>` | Removed |
| `src`, `srcset`, `poster`, `action`, `formaction`, `ping`, `xlink:href` | Attribute removed from every element |
| `@import` or `url(...)` in CSS | Removed |
| `<style>` and `style="..."` | Kept |
| `<a href="...">` | Kept, opens in a new window (`http`, `https`, `mailto`, `tel`, `metis`) |

The content policy behind it also refuses connections, workers, frames, form posts and `base` URLs. Images and media load only from `data:` or `blob:` URLs, fonts only from `data:`. So a logo has to be inlined as a `data:` URI.

If cleaning leaves nothing to show, the block says **This HTML was blocked by the sandbox rules.** with an **Open raw editor** button next to it.

## Scripts

Add `scripts="sandboxed"` to the fence and inline scripts run, on a separate origin from the app. This one counts the days left until the hearing, which a template expression cannot do:

````md
```html height="180" scripts="sandboxed"
<p id="countdown"></p>

<script type="application/json" id="hearing">
{{json(hearing_date)}}
</script>

<script>
  const date = JSON.parse(document.getElementById("hearing").textContent || "null");
  const out = document.getElementById("countdown");
  if (!date) {
    out.textContent = "No hearing scheduled";
  } else {
    const days = Math.ceil((new Date(date) - new Date()) / 86400000);
    out.textContent = days >= 0 ? `${days} days to the hearing` : "Hearing date has passed";
  }
</script>
```
````

The rules for scripts:

- Only inline code runs. `<script src="...">` is dropped.
- A script with no `type`, `text/javascript` or `application/javascript` executes.
- `application/json`, `application/ld+json` and `text/plain` are kept as inert data, and their `id` survives so your code can find them. That is the pattern above: `json(...)` writes escaped data, the script reads it.
- The script sees its own DOM. It cannot reach the Métis window, Tauri commands, storage, the network, workers, forms or frames.

When a script seems dead, check those first: the fence lacks `scripts="sandboxed"`, or the code came from a `src`. When CSS seems dead, it usually relied on `url(...)` or `@import`.

---

# Use media previews

Generated from `site/guides/use-media-previews.md` for the docs route `/guides/use-media-previews`.

# Use media previews

A vault holds more than Markdown. Sumi Advocacia keeps signed contracts as PDFs, photos of filed documents, and the occasional HTML export from a court system. Métis previews those files in place so you do not leave the app to check what is inside one.

## What previews and what does not

Select a file in a folder or in a note list and Métis picks a preview from the extension:

| Preview | Extensions |
| --- | --- |
| Image | `apng`, `avif`, `bmp`, `gif`, `ico`, `jpeg`, `jpg`, `png`, `svg`, `tif`, `tiff`, `webp` |
| PDF | `pdf` |
| Audio | `aac`, `flac`, `m4a`, `mp3`, `oga`, `ogg`, `opus`, `wav`, `wave` |
| Video | `m4v`, `mov`, `mp4`, `ogv`, `webm` |

Text-like files (`yml`, `json`, `csv`, `txt`, source code, and a long list of similar extensions) open in the raw editor instead, as text.

Anything else gets **Preview unavailable** and a single button, **Open in default app**, which hands the file to the operating system. The preview header also has **Reveal**, **Copy path**, **Copy link** and **Open**, so a `.docx` from opposing counsel is two clicks from Word without hunting for it in Finder.

## HTML files open sandboxed

A standalone `.html` file renders inside a sandboxed frame. Before rendering, Métis strips `script`, `iframe`, `form`, `input`, `object`, `embed`, `meta` and `base` elements, and applies a content policy that blocks scripts, network requests and form submissions.

References are rewritten: an image or stylesheet that lives inside the vault is pointed at the local file, and anything remote is dropped. So a court export that pulls a tracking pixel from a remote host renders without contacting it.

That means some pages will look wrong, which is the trade. Two ways out:

- `Cmd+\` (**Toggle Raw Editor**) shows the source so you can read or edit the markup.
- **Open in default app** sends the file to your browser, where it runs with everything enabled. Do that when you trust the file and need its scripts.

## Images you paste into notes

Paste or drop an image into a note and Métis copies the file into `attachments/` at the vault root, naming it `<timestamp>-<original-name>`, then writes a relative Markdown reference to that copy. The note stays portable: clone the repo somewhere else and the image is still there.

Drag and drop accepts `jpg`, `jpeg`, `png`, `gif`, `webp`, `svg`, `bmp` and `tiff`. HEIC and HEIF are refused with a message telling you to export as JPG or PNG first, which is what you will hit when dropping a photo straight off an iPhone.

## Pasting from a web page

Copy a block from a web page and paste it into a note. The text lands immediately, and Métis downloads the images it finds in the background. Successful downloads become `attachments/...` references. The ones that fail keep their original URLs, and you get **Métis kept the original links because {failedCount} of {totalCount} pasted images could not be saved locally.**

The download has limits worth knowing, because they explain most failures:

- 15 MiB per image, checked before and during the download.
- 15 second request timeout, at most 5 redirects.
- The response has to be a JPEG, PNG, GIF, WebP, BMP or TIFF. An SVG served from the web is refused here.
- Only `http` and `https`, no URLs with embedded credentials, and the host has to resolve to a public address. Links to `localhost`, `*.local` or any private range are refused, which stops a pasted page from making Métis fetch something on your network.

## Which files show up in All Notes

Out of the box, All Notes lists Markdown and nothing else. Settings has three switches under **All Notes visibility** (**Show PDFs**, **Show Images**, **Show Unsupported Files**), all off. Caio turns on PDFs so the signed engagement letters show up next to the matter notes; the photos stay hidden.

The switches only touch All Notes. Open the `attachments/` folder in the sidebar and every file is there regardless.

Separately, **Hide files and folders ignored by Git** keeps anything matched by the vault's `.gitignore` out of notes, search, quick open and folders. It is on by default.

Related: [Files and media](/concepts/files-and-media) for the model behind this, and [Manage display preferences](/guides/manage-display-preferences) for the rest of the Settings surface.

---

# Use The Rich Editor

Generated from `site/guides/use-rich-editor.md` for the docs route `/guides/use-rich-editor`.

# Use The Rich Editor

The block editor saves ordinary Markdown. For each feature, the question that matters is what it writes to the file, if anything.

Shortcuts are shown for macOS. On Windows and Linux, read `Cmd` as `Ctrl`. Everything else is in [Keyboard Shortcuts](/reference/keyboard-shortcuts).

## Writing a matter note

Say Bianca opens `project-lins-estate` to log what came out of the heir meeting. She types `/` on an empty line and gets the slash menu. The standard blocks are there (headings, lists, tables, quotes, code), plus the ones Métis adds:

| Type | Gets you |
| --- | --- |
| `/callout` | A submenu with the 13 callout types |
| `/date`, `/today` | Today's date as text, e.g. `2026-11-14` |
| `/time` | The current time, e.g. `14:05` |
| `/math`, `/equation` | A LaTeX block |
| `/mermaid`, `/flowchart` | A Mermaid diagram |
| `/whiteboard` | A drawing canvas |
| `/html`, `/iframe` | A sandboxed [HTML block](/guides/use-html-blocks) |

There is also a combined date-and-time item. All three date and time items use the computer's clock and insert plain text, so the value never changes after you type it.

Her list of documents to request from the heirs starts as bullets. `Cmd+T` turns the current block into a checkbox and back, which is faster than retyping the list.

## What the file keeps

Some editor features have a Markdown form and some exist only on screen. Knowing which is which saves surprises when someone opens the note in another tool.

| In the editor | In the `.md` file |
| --- | --- |
| Highlight (`Cmd+Shift+M` or the toolbar) | `==text==` |
| Callout | `> [!type] Title` followed by `>` lines |
| Code block with a language picked | A fenced block tagged with that language |
| Line numbers on code | Nothing |
| A collapsed heading or list item | Nothing |
| Right-to-left layout of a quote | Nothing |

A code block can come from the slash menu, from `Cmd+Shift+Backtick` on the current block, or from typing three backticks and `Enter`. Pick the language on the block to get highlighting.

Collapsing works on headings (everything down to the next heading of equal or higher rank) and on bullet, numbered and checklist items (their nested children). Use the arrow beside the block, or select it and press `Cmd+Enter`. Two people can have the same note folded differently; the file is identical.

## Callouts

The editor turns a blockquote that starts with a `[!type]` marker into an editable callout and saves it back in the same form. Caio's reminder at the top of the deadline procedure looks like this on disk:

```md
> [!warning] Court recess
> No filings count between 20 December and 20 January. Recheck every deadline that crosses it.
```

The marker ignores case, so a GitHub alert such as `> [!IMPORTANT]` works too. The 13 types are `note`, `abstract`, `info`, `todo`, `tip`, `success`, `question`, `warning`, `failure`, `danger`, `bug`, `example` and `quote`. These aliases map onto them:

- `abstract`: `summary`, `tldr`
- `tip`: `hint`, `important`
- `success`: `check`, `done`
- `question`: `help`, `faq`
- `warning`: `caution`, `attention`
- `failure`: `fail`, `missing`
- `danger`: `error`
- `quote`: `cite`

Any other word renders as `note`. Callouts are always shown open. A marker with a fold sign after it, like `[!warning]-`, is left as a plain blockquote, since Métis has no folded state to give it. To change a callout's type or title, edit the marker in raw mode.

### Arabic next to Portuguese

Quotes and callouts set their direction from the first letter that has one. Arabic or Hebrew means right to left; anything else stays left to right. For callouts, the `[!type]` marker is skipped and the title decides.

That lets Bianca keep both versions of a confidentiality clause for a client contract in one note:

```md
> [!quote] البند 7: السرية
> يلتزم الطرفان بالحفاظ على سرية جميع المعلومات.

> [!quote] Cláusula 7: Confidencialidade
> As partes mantêm sigilo sobre todas as informações trocadas.
```

## Working on whole blocks

`Esc` leaves text editing and selects the block the cursor was in. Rearranging the agenda for the partners meeting is then a keyboard job:

| Key | Effect |
| --- | --- |
| `Up` / `Down` | Select the previous or next block |
| `Shift+Up` / `Shift+Down` | Grow the selection |
| `Cmd+Shift+Up` / `Cmd+Shift+Down` | Move the selected blocks |
| `Cmd+B`, `Cmd+I`, `Cmd+U`, `Cmd+E`, `Cmd+Shift+X` | Bold, italic, underline, code, strikethrough on all of them |
| `Cmd+C`, `Cmd+X`, `Cmd+V`, `Delete` | Act on the selection |
| `Enter` | Back to text editing |
| Any letter | Replaces the selection with that letter |

A collapsed heading counts as its whole section here. Move it and everything folded under it moves too, and the same goes for copy, cut and delete.

## Raw mode

`Cmd+\` swaps the block editor for the Markdown source of the same note. I use it for anything the blocks hide: frontmatter (including system keys like `_display` and `_sheet`), callout markers, and the odd paste from a court website that came in as a mess.

Raw mode also checks the frontmatter as you type. It warns about two errors that would otherwise break the note's properties without saying so: a frontmatter block with no closing `---` line, and tab characters used for indentation, which YAML does not accept.

Related: [Use Wikilinks](/guides/use-wikilinks) for linking while you write, [Use The Table Of Contents](/guides/use-table-of-contents) for long notes, and [Use Media Previews](/guides/use-media-previews) for pasted images and other files.

---

# Use Spreadsheets

Generated from `site/guides/use-spreadsheets.md` for the docs route `/guides/use-spreadsheets`.

# Use Spreadsheets

Lívia runs the firm's numbers from a note called `sumi-caseload-plan`: one row per matter, hours and fees per quarter, a column that says whether each matter is on budget. It opens as a grid in Métis, and on disk it is a Markdown file with a CSV body.

The grid editor is desktop only. The mobile app shows **Spreadsheets not supported on mobile yet** where the grid would be.

## What the file looks like

```md
---
type: Project
_display: sheet
status: Active
belongs_to:
  - "[[project-metis-intake]]"
_sheet:
  frozen_rows: 1
  columns:
    A:
      width: 220
  cells:
    E2:
      num_fmt: "0.00%"
---
Matter,Hours 26q1,Fees 26q1,Target,On target
[[project-aurora-labor-defense]],142,86000,90000,=C2/D2
[[project-vale-norte-contract]],98,61000,70000,=C3/D3
[[project-lins-estate]],51,24000,30000,=C4/D4
Total,=SUM(B2:B4),=SUM(C2:C4),=SUM(D2:D4),=C5/D5
```

`_display: sheet` is the only thing that makes it a grid. The rest of the frontmatter is the same as any note, so the plan still has a type, a status and a `belongs_to` link. Column widths, frozen rows and cell formats sit under `_sheet` as plain YAML. [Spreadsheet File Format](/reference/spreadsheet-format) documents every key.

If a script or an agent edits this file, it has to read the body as CSV (a quoted cell can contain commas) and write formulas back as formulas. Saving `0.96` over `=C2/D2` loses the calculation for good.

To start one, run **New Sheet** from the command palette, or take an existing note and set **Display as** to **Sheet** in the Properties panel. Both just add `_display: sheet`.

## Moving around

| Key | In the grid |
| --- | --- |
| Arrows | Move the active cell |
| `Shift` + arrows | Extend the selection |
| `Tab`, `Home`, `End`, `PageUp`, `PageDown` | The usual spreadsheet jumps |
| `Enter` | Edit the selected cell |
| `Escape` | Stop editing, stay in the grid |
| `Delete`, `Backspace` | Clear the selection |

A value that starts with `=` is a formula, such as `=SUM(C2:C4)` or `=IF(E2>=1, "On budget", "Over")`. After two letters of a function name, a list of up to eight functions appears, and picking one types the name and its `(` for you. [Spreadsheet Formulas](/reference/spreadsheet-functions) lists what is supported.

## Matters as links

The first column of the plan is wikilinks. Type `[[` in a cell and the note picker appears, the same one the editor uses. Outside edit mode the cell shows the note's title and icon; inside it you see the raw `[[...]]` text. `Cmd`-click (`Ctrl`-click on Windows and Linux) opens the note.

## Formulas that read other notes

This is the part I use most. A sheet can pull numbers from the rest of the vault without copying them, and there are three shapes of reference.

**A property in a note's frontmatter.** Say `person-caio-mendes` has `workload: { hours_per_week: 40 }`. Then `=[[person-caio-mendes]].workload.hours_per_week` returns `40`, and `=[[project-lins-estate]].status` returns the status text. Only single values come through (numbers, true/false, text). Lists, nested maps, missing notes, missing keys and links that match more than one note all give `#N/A`.

**A cell in another sheet.** `=[[sumi-fee-schedule]].C4` reads one cell, and `$` pins it the usual way: `$C$4` never shifts when copied, `C$4` keeps the row, `$C4` keeps the column. Ranges do not cross notes, so do the `SUM` in the sheet that owns the data and read the total.

**A line of a note's body.** `=[[partners-meeting-2026-03-02]].2` returns the second line under the frontmatter, commas included. Lines count from 1.

The second and third shapes look alike, so the rule is: a letter and a number after the dot (`C4`) is a cell, a bare number (`4`) is a line, anything else is a property path. That also means a property named like `B2` cannot be read this way.

References can chain four deep, so the plan can read a fee schedule that reads a rate card. A loop comes back as `#N/A`.

## The right-click menu

Select first, then right-click. Every item applies to the whole selection.

Formatting:

| Item | Does |
| --- | --- |
| **Number** | Sets `#,##0.00` |
| **Percentage** | Sets `0.00%` |
| **Currency (USD)**, **Currency (EUR)** | Sets `"$"#,##0.00` or `"€"#,##0.00` |
| **Increase decimals**, **Decrease decimals** | One place more or less |
| **Auto** | Removes the number format |
| **Bold**, **Italic** | Toggles the style |
| **Wrap text** / **Unwrap text** | Toggles wrapping; the label shows which |
| **Clear formatting** | Deletes the cell's entry under `_sheet` |

Structure (labels name the row or column you clicked, e.g. **Delete row 4**):

| Item | Does |
| --- | --- |
| **Insert 1 row above** / **below** | Adds a row |
| **Insert 1 column left** / **right** | Adds a column |
| **Delete row** / **Delete column** | Removes it |
| **Freeze up to row** / **column** | Pins everything above or to the left |
| **Unfreeze rows** / **Unfreeze columns** | Shown only while something is frozen |

There is no alignment item. For that, add `horizontal_align` or `vertical_align` to the cell under `_sheet` in raw mode.

---

# Navigate a note by heading

Generated from `site/guides/use-table-of-contents.md` for the docs route `/guides/use-table-of-contents`.

# Navigate a note by heading

The **Table of Contents** panel turns the headings of the open note into a clickable outline. It is the fastest way around a note that has outgrown one screen.

## Open and close it

`Cmd+Shift+T` on macOS, `Ctrl+Shift+T` on Windows and Linux. The same toggle sits in the breadcrumb bar as **Open table of contents** and in the command palette as **Toggle Table of Contents** (search for `toc` or `outline` and it comes up).

The panel needs an open note. Without one it says **No note selected**.

## What it shows

The note title sits at the root of the outline, and H1, H2 and H3 headings hang under it, nested by level. H4 and below are left out, so splitting a note into six heading levels buys you nothing here.

Click an entry and Métis scrolls that heading to the middle of the editor. Entries with children can be collapsed, which helps on a long procedure where you only care about one phase. A heading with no text is listed as **Untitled heading**. A note with no headings shows **No headings in this note**.

When the first H1 repeats the note title, Métis folds it into the root entry, so the title is listed once.

## Write headings worth navigating

The panel is only as useful as the structure underneath it. The Sumi Advocacia procedure note for the Weekly deadline review reads:

```md
# Weekly deadline review

## Inputs
## Court calendar check
## Reassignments
### Helena
### Bianca
## Output: Monday summary
```

Six entries, each one a thing Caio does on Monday, and the Helena and Bianca entries let him jump straight to whoever he is reassigning work from.

The Vale Norte matter note is the opposite case. It grew to four screens of facts, correspondence and filings under a single title, so its outline was one line. Rafael split it at the three places the subject changed, and now the panel is how he finds the filing history during a call.

Related: [Use the rich editor](/guides/use-rich-editor) for the heading commands and [the editor concept page](/concepts/editor).

---

# Use wikilinks

Generated from `site/guides/use-wikilinks.md` for the docs route `/guides/use-wikilinks`.

# Use wikilinks

A wikilink points at another note by its path stem, which is the vault-relative path without the `.md`. `[[person-helena-sumi]]` resolves to `person-helena-sumi.md`, wherever it sits in the vault.

```md
Helena ([[person-helena-sumi]]) argued the preliminary objection in
[[project-aurora-labor-defense]]. Deadline control stays with
[[person-caio-mendes|Caio]].
```

The pipe sets the display text. Without it, Métis shows the last path segment with dashes turned into spaces.

## Let autocomplete pick the target

Type `[[` in the editor and the suggestion list opens right away, before you type anything. `@` opens the same list after two characters. Both insert a wikilink.

The list matches your query against the note title, its aliases, its type and its path, and shows up to ten results. When two notes share a title, Métis appends the parent folder so you can tell `Deadlines (project-aurora-labor-defense)` from `Deadlines (project-lins-estate)`.

Type a name that does not exist yet and the last item becomes **Create a new note called "Padaria Aurora"**. Picking it creates the note and links to it in one step, which is the fastest way to grow a vault while you write.

## Links in frontmatter are relationships

Métis reads any frontmatter field whose value contains a wikilink as a relationship, so the field name is yours to choose:

```yaml
---
type: Note
belongs_to: "[[project-vale-norte-contract]]"
related_to:
  - "[[topic-plain-language-contracts]]"
  - "[[person-rafael-okada]]"
reviewed_by: "[[person-helena-sumi]]"
---
```

Three names carry extra meaning. `belongs_to` is the parent link, `has` (and any `has_*` field) is the child link, and `related_to` is the general connection. Anything else, such as `reviewed_by` above, is kept and shown under its own label. Incoming `belongs_to` links appear on the other note as **Children**, and incoming `related_to` links as **Referenced by**.

Quote the value. `belongs_to: [[project-lins-estate]]` is ambiguous YAML, so write `belongs_to: "[[project-lins-estate]]"`. Use a YAML list when a field holds more than one target, as in `related_to` above.

## Body or frontmatter

Put the link in the body when the connection is part of the sentence. Put it in frontmatter when you want to filter on it later: a custom view can ask for notes whose `belongs_to` contains `project-aurora-labor-defense`, and it cannot ask that of a sentence.

Doing both is normal. Rafael's note on the Vale Norte dispute carries `belongs_to` in frontmatter and still mentions `[[person-livia-prado]]` in the paragraph about billing.

## Renames keep the links

Rename a note inside Métis and it rewrites every wikilink that pointed at the old stem. Rename the file outside the app and Métis notices on the next window focus, using Git to spot the rename, and offers to update the links for you.

That is the main reason to pick a filename you can live with. Métis repairs links, and it cannot repair a title that told you nothing.

See [Relationships](/concepts/relationships) for how these links feed the properties panel and backlinks, and [View Filters](/reference/view-filters) for filtering on relationship fields.