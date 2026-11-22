# Create an architecture decision record

Write an ADR when a change sets a rule future code has to follow: where data is stored, a new platform or target, a major dependency added or removed, a core abstraction, a privacy or security boundary. Skip it for bug fixes, styling, behavior-preserving refactors and tests.

## Steps

1. Find the next number:

   ```bash
   ls docs/adr | grep -oE '^0[0-2][0-9]{2}' | sort -n | tail -1
   ```

   Add one and pad to four digits. Métis records use 0001 to 0299; 0301 and up are ADRs ported from upstream Tolaria with their original numbers, so never pick a number from that range.

2. Create `docs/adr/NNNN-kebab-title.md`:

   ```markdown
   ---
   status: accepted
   date: YYYY-MM-DD
   ---

   # NNNN. Decision title

   ## Context

   What forced the decision now, and the constraints that shaped it.

   ## Decision

   What Métis does, stated so someone can check it against the code. Name real files.

   ## Consequences

   What it costs, and what it makes easy. Include the costs.
   ```

3. Add a row to the table in `docs/adr/README.md`.

4. Commit the ADR with the change it describes.

## Superseding

Never rewrite the body of an accepted ADR. To replace one, set its frontmatter to `status: superseded` and add `superseded_by: "NNNN"`, write the new ADR with a link to the old one in its Context, and update both rows in the README.

## Writing

- Check every fact against the code before writing it. Leave out what you cannot verify.
- One decision per record. Keep it between 30 and 80 lines.
- Write in English, first person where it fits, with no em dashes.
