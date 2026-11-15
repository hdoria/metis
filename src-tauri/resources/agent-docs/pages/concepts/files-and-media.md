# Files and media

Generated from `site/concepts/files-and-media.md` for the docs route `/concepts/files-and-media`.

# Files and media

The Aurora matter folder at Sumi Advocacia holds more than notes: the initial filing as a PDF, a phone photo of a signed page, a recorded client call, a `.docx` from opposing counsel. Métis keeps all of it as ordinary files in the vault folder and commits them with everything else.

## What opens inside Métis

| Kind | Formats |
| --- | --- |
| Images | PNG, JPEG, WebP, AVIF, SVG, GIF, TIFF and similar |
| Documents | PDF |
| Audio | MP3, WAV, FLAC, M4A, OGG, Opus |
| Video | MP4, MOV, WebM, M4V, OGV |
| Web pages | `.html`, `.htm` |

For everything else the viewer says **Preview unavailable** and gives you **Open in Default App**, so the opposing counsel's `.docx` opens in Word. [Use media previews](/guides/use-media-previews) walks through the viewer.

A standalone HTML file is sanitized before it renders. Its stylesheets, images and fonts load as long as their paths stay inside the vault, which is enough for an exported court report to look like itself. Scripts, network requests, frames and form submissions are all blocked, and the sanitizer removes `base`, `embed`, `form`, `frame`, `iframe`, `input`, `meta`, `object`, `script`, `select` and `textarea` elements outright. To edit the page, switch to raw mode. To run it, use a browser.

## Getting files in

Drop or paste an image into a note and Métis saves it to `attachments/` in the vault, then links it with a relative path. Note and image move together, to another machine or into another Markdown editor.

Copying a chunk of a web page works in two steps. The text is in the note at once. Each remote image in it downloads to `attachments/` in the background, and its link switches to the local copy when the download finishes. If one fails, the remote URL stays in the note for you to keep or delete.

## Diagrams and boards kept as text

A Mermaid fence renders as a diagram in the editor and stays text in the file:

````md
```mermaid
flowchart LR
  Intake --> Conflict_check --> Engagement_letter --> Matter_opened
```
````

When the firm adds a step to its intake procedure, the Git diff shows one changed line. A screenshot of the same flowchart would show a changed binary.

Whiteboards use tldraw. Each board is saved in the note body as a ```` ```tldraw ```` fence with a JSON snapshot inside and the board id and height as fence attributes. The board commits with its note and syncs with the vault, and no sidecar database is involved. The cost is size: a busy board is a long JSON line inside your Markdown. I accept that to get a board I can version.

## Keeping the lists clean

Settings → **All Notes visibility** has **Show PDFs**, **Show Images** and **Show Unsupported Files**. Each one changes the All Notes list only. The folder tree keeps showing every file where it lives.

In a Git vault, **Hide files and folders ignored by Git** takes everything `.gitignore` matches out of notes, search, quick open and the folder tree. `.DS_Store`, build output and scratch files stay on disk and stop showing up as content.