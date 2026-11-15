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