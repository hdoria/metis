# Keyboard shortcuts

Generated from `site/reference/keyboard-shortcuts.md` for the docs route `/reference/keyboard-shortcuts`.

# Keyboard shortcuts

`Cmd` on macOS, `Ctrl` on Windows and Linux. The app shortcuts come from one manifest that feeds both the renderer and the native menu, so what the menu shows and what the key does cannot drift apart.

While a text field has focus, Undo, Redo, Go Back, Go Forward and Delete Note are left to the field. **Find in Note** only fires inside the editor. In the web build the browser keeps most single-modifier keys, so New Note, Quick Open and the three layouts move to `Cmd+Alt+N`, `Cmd+Alt+P` and `Cmd+Alt+1` through `3`.

## Files and notes

| Keys | Action |
| --- | --- |
| `Cmd+N` | **New Note** |
| `Cmd+P` or `Cmd+O` | **Quick Open** |
| `Cmd+S` | **Save**, flushing the pending autosave right away |
| `Cmd+D` | **Add to Favorites** or **Remove from Favorites** |
| `Cmd+E` | **Toggle Organized** on the current note |
| `Cmd+Backspace` or `Cmd+Delete` | **Delete Note** |
| `Cmd+Shift+O` | **Open in New Window** |
| `Cmd+,` | **Open Settings** |

## Finding and moving around

| Keys | Action |
| --- | --- |
| `Cmd+K` | **Command Palette**. With text selected in the rich editor it opens the link tool instead |
| `Cmd+F` | **Find in Note**, or list search when the note list has focus |
| `Cmd+Shift+F` | **Find in Vault** |
| `Cmd+Left` | **Go Back** |
| `Cmd+Right` | **Go Forward** |
| `Cmd+Alt+Up` / `Cmd+Alt+Down` | Previous or next note in the current list |

## Layout and view

| Keys | Action |
| --- | --- |
| `Cmd+1` | **Editor Only** |
| `Cmd+2` | **Editor + Note List** |
| `Cmd+3` | **All Panels** |
| `Cmd+Shift+I` | **Toggle Properties Panel** |
| `Cmd+Shift+T` | **Toggle Table of Contents** |
| `Cmd+Shift+L` | **Toggle AI Panel** |
| `Cmd+\` | **Toggle Raw Editor** |
| `Cmd+=` | **Zoom In** |
| `Cmd+-` | **Zoom Out** |
| `Cmd+0` | **Actual Size** |

## Editing

| Keys | Action |
| --- | --- |
| `Cmd+Z` | **Undo** |
| `Cmd+Shift+Z`, or `Ctrl+Y` off macOS | **Redo** |
| `Cmd+Shift+V` | **Paste without Formatting** |
| `Cmd+T` | Turn the current block into a todo, or back into a paragraph |
| `Cmd+Shift+M` | Toggle the Markdown highlight on the selection |
| `Cmd+Shift+Backquote` | Turn the current block into a code block |
| ` ``` ` plus a language, then `Enter` | Same, as you type |
| `Tab` / `Shift+Tab` | Nest or unnest the current list item |
| `Cmd+click` | Follow a link or a wikilink |

## Block selection

Press `Esc` in the rich editor to select the block you are in. These keys work while that selection is active, and `Enter` puts you back in the text.

| Keys | Action |
| --- | --- |
| `Esc` | Select the current block, then clear the selection |
| `Enter` | Return to editing the last selected block |
| `Up` / `Down` | Move the selection |
| `Shift+Up` / `Shift+Down` | Extend the selection |
| `Cmd+Shift+Up` / `Cmd+Shift+Down` | Move the selected blocks |
| `Cmd+Enter` | Collapse or expand a selected heading |
| `Backspace` | Delete the selected blocks |
| `Cmd+B`, `Cmd+I`, `Cmd+U`, `Cmd+E`, `Cmd+Shift+X` | Bold, italic, underline, inline code, strikethrough |
| `Cmd+C`, `Cmd+X`, `Cmd+V` | Copy, cut, paste blocks |

## Spreadsheets

In a sheet note, `Cmd+S` saves and `Esc` gives the keyboard back to the app. `Enter`, `Tab` and the arrow keys commit a cell and move on, with `Shift` reversing the direction. `Cmd` plus an arrow jumps to the edge of the data, and `F2` edits the active cell.

Whiteboards have no shortcuts of their own beyond `Esc` to leave a dialog or fullscreen. The rest belongs to tldraw.

## Multi-select in the note list

`Shift+click` selects a range of notes, then `Cmd+E` organizes them and `Cmd+Backspace` deletes them all. `Cmd+A` selects every visible note and `Esc` clears the selection. `Cmd+click` opens the neighborhood of a note, and `Cmd+Shift+click` opens it in a new window.

Many commands have no shortcut at all: **Archive Note**, **Export PDF**, **Restore Deleted Note**, **Toggle Backlinks**, **New Type** and every vault command. Run them from `Cmd+K`, which is also the fastest way to see the current command set.