# Inbox

Generated from `site/concepts/inbox.md` for the docs route `/concepts/inbox`.

# Inbox

The Inbox is every Markdown note in the vault without `_organized: true` in its frontmatter. Archived notes and type definitions are excluded. That is the entire mechanism.

A note arrives unorganized, which means capture never has to be a decision. Caio takes a phone call, hits `Cmd+N`, types what the client said, and moves on. The structure happens later.

## What you see

Métis opens on the Inbox by default. It sorts newest first and has three date filters: **Week**, **Month** and **All**, keyed off when each note was created. When nothing is left you get **All notes are organized**.

`Cmd+E` is **Toggle Organized**. Hold `Shift` or `Cmd` to select several notes in the list and `Cmd+E` clears them in one go. The editor toolbar has the same action under **Set note as organized**.

Turn on **Auto-advance to next Inbox item** in Settings and organizing a note opens the next one immediately, which is the right setting for working through a backlog and the wrong one for stopping to think.

## Processing a note

Organized means whatever your vault needs it to mean. Take Caio's call note from this morning. He links it to the matter with `belongs_to: "[[project-aurora-labor-defense]]"` so it shows up from the matter and not only from search. He sets `type` to Note, since a call is not a new matter. He replaces *Untitled* with *Call with Aurora, 14:30*, adds the hearing date the client mentioned, and presses `Cmd+E`.

Notice what he skipped: picking a folder. Most notes never need one, because [types](/concepts/types) and [relationships](/concepts/relationships) already say where a note belongs.

## If you do not want it

The whole workflow is one setting. Turn off **Organize notes explicitly** in Settings under **Workflow** and the Inbox section disappears, the organized toggle goes away, and Métis opens on All Notes instead. Notes keep whatever `_organized` value they already had, so turning it back on restores the same queue.

I leave it on. A list of things I have not dealt with yet is more useful to me than a tidy list of everything.

[Capture a note](/guides/capture-a-note) and [Organize the Inbox](/guides/organize-inbox) cover the day-to-day.