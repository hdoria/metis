---
type: Note
status: Active
tags:
  - spike
  - "yjs"
related_to: "[[topic-legal-writing]]"
belongs_to:
  - "[[area-litigation|Litigation]]"
# a comment the properties panel must not lose
_favorite: true
---

# Mixed Markdown sample

Marks in a row: **bold**, then *italic*, ~~strike~~, `code`, ==highlight== and finally a [link](https://example.com/a?b=1).

Three link shapes follow. A plain one: [[topic-legal-writing]]. An aliased one: [[person-helena-sumi|Helena Sumi]]. A path: [[type/note]].

Inline math $E = mc^2$ sits in a sentence, then a block follows:

$$
\int_0^1 x^2 \, dx = \frac{1}{3}
$$

> [!note] Filing day
> The callout type and its title must survive a round trip.

> [!warning]
> This callout has no title and carries a [[topic-legal-writing|wikilink]].

> A plain quote, no marker.

## Lists

- Draft
  - Review
    - Sign
  - Back to review
- File

1. Collect documents
2. Prepare the petition
   1. Attach exhibits

- [ ] Pending filing
- [x] Filed

## Table

| Person | Role | Notes |
| --- | --- | --- |
| Caio Mendes | Paralegal | Keeps the `calendar` |
| Helena Sumi | Partner | Links [[area-litigation]] |

## Code

```ts
export function add(a: number, b: number): number {
  return a + b // 1 * 2 * 3
}
```

```
no language tag here
```

```mermaid
flowchart LR
  A --> B
```

```tldraw id="board-1" height="520"
{}
```

---

![An image](attachments/sumi-reference.png)

Final line.
