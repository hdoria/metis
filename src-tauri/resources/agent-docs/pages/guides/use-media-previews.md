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