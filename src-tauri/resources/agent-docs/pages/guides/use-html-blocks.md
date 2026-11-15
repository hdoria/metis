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