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