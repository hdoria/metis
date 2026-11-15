/**
 * Mock markdown content keyed by file path.
 * Used by the mock Tauri layer when running in browser dev mode.
 */

export const MOCK_CONTENT: Record<string, string> = {
  '/Users/sumi/sumi/aurora-labor-defense.md': `---
title: Aurora Labor Defense
type: Project
status: Active
owner: Helena Sumi
deadline: 2026-03-31
published: true
archived: false
tags: [Labor, Litigation, Defense]
tools: [Court Portal, Case Tracker]
url: https://sumi.example.com/matters/aurora
belongs_to:
  - "[[q1-2026]]"
related_to:
  - "[[software-development]]"
---

# Aurora Labor Defense

## Text Formatting
This paragraph has **bold text**, *italic text*, ***bold italic***, ~~strikethrough~~, and \`inline code\`. Here's a [regular link](https://example.com) and a wiki-link to [[Helena Sumi]].

## Headings

### Third Level Heading
Content under H3.

#### Fourth Level Heading
Content under H4.

## Lists

### Bullet Lists (Nested)
- First level item — this is a top-level bullet point
  - Second level item — indented one level
    - Third level item — indented two levels
    - Another third level item with longer text that wraps to multiple lines to test alignment
  - Back to second level
- Another first level item
  - With a nested child
- Final first level item

### Numbered Lists
1. Step one — do this first
2. Step two — then do this
3. Step three — finally this
   1. Sub-step 3a
   2. Sub-step 3b

### Checkboxes
- [x] Completed task with strikethrough
- [x] Another done item
- [ ] Pending task — needs attention
- [ ] Future task with **bold** text inside

### Mixed Nesting
- Top level bullet
  - Nested bullet
    - Deep nested bullet
  - Back to second
- Another top level
  - With child

## Block Quotes
> This is a blockquote. It should have a left border and distinct styling.
> It can span multiple lines and contain **formatting**.

## Code Blocks
\`\`\`typescript
interface Matter {
  id: string;
  client: string;
  area: string;
  status: string | null;
}

function openMatters(all: Matter[]): Matter[] {
  // Matters that still have work to do
  return all.filter(m => m.status === 'Active');
}
\`\`\`

\`\`\`yaml
title: Some Title
type: Project
status: Active
\`\`\`

## Tables
| Feature | Status | Priority |
|---------|--------|----------|
| Initial response | Done | High |
| Payroll audit | Done | High |
| Witness list | In progress | Medium |
| Settlement memo | Planned | Low |

## Horizontal Rule

---

## Wiki-Links
See [[Clause Library Pilot]] for the experiment approach.
Contact [[Helena Sumi]] for the payroll records.
Link to [[Grow Client Referrals]] responsibility.
Check [[Software Development]] for tooling notes.
See [[Lins Estate Kickoff]] event recap.
Read [[Write Client Briefings]] procedure.
Also see [[Non-Existent Note]] which is a broken link.

## Paragraphs & Spacing
This is a normal paragraph with enough text to test line wrapping and spacing between elements. The paragraph should have comfortable line height and spacing from the heading above.

And this is a second paragraph to verify inter-paragraph spacing is correct. Good typography requires consistent vertical rhythm throughout the document.
`,
  '/Users/sumi/sumi/grow-client-referrals.md': `---
title: Grow Client Referrals
type: Responsibility
status: Active
owner: Helena Sumi
---

# Grow Client Referrals

## Purpose
Most new clients arrive through someone who already trusts the firm. Keep that channel warm with past clients, accountants and partner firms.

## Key Metrics
- Referred matters per quarter (target: 12)
- Intake-to-engagement rate (target: > 60%)
- Time from first call to signed engagement letter

## Current Approach
1. Thank every referrer within a day
2. Send a short briefing to partner firms each month
3. Keep a list of past clients who asked for updates
4. Speak at one local bar event per quarter

## Procedures
- [[Write Client Briefings]] — the monthly writing routine
- Quarterly review of where new clients came from

## Notes
Referrals drive everything else here: billing stays steady and the partners choose which matters to take.
`,
  '/Users/sumi/sumi/manage-deadlines.md': `---
title: Manage Deadlines
type: Responsibility
status: Active
owner: Helena Sumi
---

# Manage Deadlines

## Overview
Every filing date, hearing and appeal window sits on one calendar. [[Helena Sumi]] signs off; the paralegal keeps it current.

## Process
1. Log the deadline the day a notice arrives
2. Assign a lawyer and a backup
3. Set reminders at 7, 3 and 1 days
4. File and attach the receipt
5. Close the entry

## Metrics
- On-time filings
- Reminders acknowledged
- Late entries logged
`,
  '/Users/sumi/sumi/write-client-briefings.md': `---
title: Write Client Briefings
type: Procedure
status: Active
owner: Bianca Torres
cadence: Monthly
belongs_to:
  - "[[grow-client-referrals]]"
---

# Write Client Briefings

## Schedule
- **First week**: Pick the topic and list the questions clients asked
- **Second week**: First draft
- **Third week**: Partner review and edit
- **Fourth week**: Send to clients and partner firms

## Writing Guidelines
- 600-900 words
- One clear takeaway
- Use *real situations* from closed matters, with names removed
- Give a next step the reader can take today

### Checklist
- [ ] Pick a topic from the backlog
- [ ] Write an outline with 3-5 sections
- [x] Set up the briefing template
- [x] Configure the mailing list
- [ ] Review replies from the last briefing

### Nested Topics
- Plain-language explanations of how a labor claim moves through court, written so a bakery owner can follow every step without calling the office
  - Deadlines and notices, including what the company must do within the first fifteen days after being served and who to call at the firm
    - Service of process on a small business: who may sign, what to check, and what to forward to the firm immediately
    - Hearing dates and the documents the client should bring, in the order the judge usually asks for them
  - Estate and family matters
- Contracts
  - Payment terms
  - Termination clauses
1. First ordered item with a really long description that should definitely wrap to the next line when displayed in the editor, testing the hanging indent behavior for numbered lists
2. Second ordered item — shorter
  1. Nested ordered item that also has quite a long description to verify that the indentation works correctly for nested numbered lists too
`,
  '/Users/sumi/sumi/review-deadlines.md': `---
title: Review Deadlines
type: Procedure
status: Active
owner: Caio Mendes
cadence: Weekly
belongs_to:
  - "[[manage-deadlines]]"
---

# Review Deadlines

## Weekly Tasks
- Walk the court calendar for the next 30 days
- Confirm a backup lawyer for every hearing
- Check that last week's filings have receipts attached
- Report late entries to the partners

## Templates
- Calendar export: \`/templates/deadline-calendar.md\`
- Receipt checklist: \`/templates/filing-receipt.md\`
`,
  '/Users/sumi/sumi/clause-library-pilot.md': `---
title: Clause Library Pilot
type: Experiment
status: Active
owner: Rafael Okada
domains: [Contracts, Legal Operations]
tools: [Word, Case Tracker]
related_to:
  - "[[contract-law]]"
  - "[[contract-templates]]"
---

# Clause Library Pilot

## Hypothesis
Drafting from a shared clause library cuts the time to first draft of a supply contract by **a third** without raising the number of partner comments.

## Setup
- Pick contracts where:
  - Counterparty is a mid-size company
  - Governing law is Brazilian
  - Value is under R$ 2 million
- Tag every clause used from the library

## Results So Far
| Date | Client | Hours before | Hours with library | Change |
|------|--------|--------------|--------------------|--------|
| 2026-01-15 | Construtora Vale Norte | 9.0 | 6.5 | -28% |
| 2026-01-22 | Padaria Aurora | 4.5 | 3.5 | -22% |

## Next Steps
- [ ] Repeat on 10 more contracts
- [ ] Add a review checklist for indemnity clauses
- [ ] Share the library with the paralegals
`,
  '/Users/sumi/sumi/referral-outreach-plan.md': `---
title: Referral Outreach Plan
type: Note
belongs_to:
  - "[[aurora-labor-defense]]"
related_to:
  - "[[growth]]"
  - "[[ads]]"
---

# Referral Outreach Plan

## Key Learnings
- **Past clients** who receive a yearly check-in send twice as many referrals as those who hear nothing
- A short call beats a long email for accountants and partner firms
- Best opener: "We closed the matter, here is what we would do differently" (specific and honest)

## Budget
- Monthly budget: R$ 1,500
- Cost per signed engagement: about R$ 900 (down from R$ 1,700 last year)

## Tests Running
1. Call versus email for the first follow-up
2. Printed summary versus PDF after a closed matter
`,
  '/Users/sumi/sumi/budget-allocation.md': `---
title: Budget Allocation
type: Note
belongs_to:
  - "[[aurora-labor-defense]]"
---

# Budget Allocation

## Q1 2026
| Category | Budget | Actual | Delta |
|----------|--------|--------|-------|
| Court fees | R$ 12,000 | R$ 10,800 | -R$ 1,200 |
| Tools | R$ 1,000 | R$ 960 | -R$ 40 |
| Experts | R$ 4,000 | R$ 3,600 | -R$ 400 |

## Notes
- Court fees came in lower because two hearings moved to the next quarter
- Consider keeping the savings for an accounting expert in the Aurora case
`,
  '/Users/sumi/sumi/helena-sumi.md': `---
title: Helena Sumi
type: Person
aliases:
  - Helena
---

# Helena Sumi

## Role
Founding partner, labor law — signs every filing and decides which matters the firm takes.

## Contact
- Email: helena@sumi.example.com
- Phone: ramal 201

## Responsibilities
- [[Manage Deadlines]]
- [[Review Deadlines]]
`,
  '/Users/sumi/sumi/2026-02-14-lins-estate-kickoff.md': `---
title: Lins Estate Kickoff
type: Event
related_to:
  - "[[aurora-labor-defense]]"
  - "[[helena-sumi]]"
---

# Lins Estate Kickoff

## Date
2026-02-14

## Attendees
- [[Helena Sumi]]
- [[Bianca Torres]]

## Notes
- Agreed on a plain inventory template: assets, debts, heirs
- Bank statements first, real estate records second
- Draft inventory due before the end of Q1
- Tax advice can wait for the second meeting

## Action Items
- [ ] Bianca: request the property registry certificates
- [x] Helena: send the engagement letter to the Lins family
- [ ] Caio: add the court deadlines to the calendar
`,
  '/Users/sumi/sumi/software-development.md': `---
title: Software Development
type: Topic
aliases:
  - Dev
  - Coding
---

# Software Development

Tools the firm uses to run itself, from case trackers to document automation.

## Subtopics of Interest
- **Case tracking**: deadlines, hearings, receipts
- **Documents**: templates, clause libraries
- **Billing**: time entries, invoices
- **Security**: client data and backups
`,
  '/Users/sumi/sumi/contract-law.md': `---
title: Contract Law
type: Topic
aliases:
  - Contract Templates
---

# Contract Law

## Focus Areas
- Supply and service agreements
- Termination and penalty clauses
- Payment terms and interest

## Active Experiments
- [[Clause Library Pilot]]
`,
  '/Users/sumi/sumi/writing-for-judges.md': `---
title: Writing for Judges
type: Essay
Belongs to:
  - "[[grow-client-referrals]]"
---

# Writing for Judges

A brief a judge finishes is a brief that works. Every paragraph should carry one point.
`,
  '/Users/sumi/sumi/running-a-small-firm.md': `---
title: Running a Small Firm
type: Essay
Belongs to:
  - "[[grow-client-referrals]]"
Related to:
  - "[[software-development]]"
---

# Running a Small Firm

Moving from associate to partner means selling, hiring and saying no, not only practicing law.
`,
  '/Users/sumi/sumi/plain-language-primer.md': `---
title: Plain Language Primer
type: Essay
Belongs to:
  - "[[grow-client-referrals]]"
---

# Plain Language Primer

Plain language means short sentences, defined terms and one idea per clause.
`,
  '/Users/sumi/sumi/bianca-torres.md': `---
title: Bianca Torres
type: Person
aliases:
  - Bia
---

# Bianca Torres

## Role
Associate, family and estate law — runs the Lins inventory and the family intake calls.

## Contact
- Email: bianca@sumi.example.com
- Phone: ramal 204
`,
  '/Users/sumi/sumi/rafael-okada.md': `---
title: Rafael Okada
type: Person
aliases:
  - Rafa
---

# Rafael Okada

## Role
Partner, contracts — handles the Vale Norte dispute and reviews every supply agreement.

## Contact
- Email: rafael@sumi.example.com
`,
  '/Users/sumi/sumi/caio-mendes.md': `---
title: Caio Mendes
type: Person
aliases:
  - Caio M.
---

# Caio Mendes

## Role
Paralegal — owns deadline control and keeps the court calendar current.
`,
  '/Users/sumi/sumi/project.md': `---
type: Type
order: 0
---

# Project

A **time-bound initiative** that advances a [[responsibility|Responsibility]]. Projects have a clear start, end, and deliverables.

## Properties
- **Status**: Active, Paused, Done, Dropped
- **Owner**: The person accountable
- **Belongs to**: Usually a Quarter or Responsibility
`,
  '/Users/sumi/sumi/responsibility.md': `---
type: Type
order: 1
---

# Responsibility

An **ongoing area of ownership** — something you're accountable for indefinitely. Responsibilities don't end; they have procedures, projects, and measures attached.

## Properties
- **Status**: Active, Paused, Archived
- **Owner**: The person accountable
`,
  '/Users/sumi/sumi/procedure.md': `---
type: Type
order: 2
---

# Procedure

A **recurring process** tied to a [[responsibility|Responsibility]]. Procedures have a cadence (weekly, monthly) and describe how to do something.

## Properties
- **Status**: Active, Paused
- **Owner**: The person responsible
- **Cadence**: Weekly, Monthly, Quarterly
- **Belongs to**: A Responsibility
`,
  '/Users/sumi/sumi/experiment.md': `---
type: Type
order: 3
---

# Experiment

A **hypothesis-driven investigation** with a clear test and measurable outcome. Experiments are time-bound and have explicit success criteria.

## Properties
- **Status**: Active, Done, Dropped
- **Owner**: The person running the experiment
`,
  '/Users/sumi/sumi/person.md': `---
type: Type
order: 4
---

# Person

A **person** you interact with — team members, collaborators, contacts. People can own projects, responsibilities, and procedures.

## Properties
- **Aliases**: Alternative names for wikilink resolution
`,
  '/Users/sumi/sumi/event.md': `---
type: Type
order: 5
---

# Event

A **point-in-time occurrence** — meetings, launches, milestones. Events are linked to the entities they relate to.

## Properties
- **Related to**: Entities this event is about
`,
  '/Users/sumi/sumi/topic.md': `---
type: Type
order: 6
---

# Topic

A **subject area** for categorization. Topics group related notes, projects, and resources by theme.

## Properties
- **Aliases**: Alternative names
`,
  '/Users/sumi/sumi/essay.md': `---
type: Type
order: 7
---

# Essay

A **published piece of writing** — client briefings, bar association articles, op-eds. Essays belong to a responsibility and may relate to topics.

## Properties
- **Belongs to**: Usually a Responsibility
`,
  '/Users/sumi/sumi/note.md': `---
type: Type
order: 8
---

# Note

A **general-purpose document** — research notes, meeting notes, strategy docs. Notes belong to projects or responsibilities.

## Properties
- **Belongs to**: A Project, Responsibility, or other parent
`,
  '/Users/sumi/sumi/recipe.md': `---
type: Type
icon: cooking-pot
color: orange
---

# Recipe

A **recipe** for cooking or baking. Recipes have ingredients, steps, and serving info.

## Default Properties
- **Servings**: Number of servings
- **Prep Time**: Time to prepare
- **Cook Time**: Time to cook
`,
  '/Users/sumi/sumi/book.md': `---
type: Type
icon: book-open
color: green
---

# Book

A **book** you're reading or have read. Track reading progress, notes, and key takeaways.

## Default Properties
- **Author**: The book's author
- **Status**: Reading, Finished, Abandoned
- **Rating**: 1-5 stars
`,
  '/Users/sumi/sumi/25q3-website-redesign.md': `---
title: Website Redesign
type: Project
status: Done
archived: true
owner: Lívia Prado
belongs_to:
  - "[[q3-2025]]"
---

# Website Redesign

Completed redesign of the firm website. Moved the practice-area pages to a faster host and rewrote them in plain language.

## Results
- Page load time: 4.2s → 1.1s
- Contact form submissions: +35% in 3 months
- Bounce rate: 58% → 42%
`,
  '/Users/sumi/sumi/follow-up-email-experiment.md': `---
title: Follow-up Email Experiment
type: Experiment
status: Done
archived: true
owner: Caio Mendes
related_to:
  - "[[grow-client-referrals]]"
---

# Follow-up Email Experiment

## Hypothesis
Sending 3 follow-up emails per week (instead of 1) will raise signed engagement letters by 50%.

## Result
After 6 weeks, signed letters rose by only 12%. The extra emails had diminishing returns — quality matters more than quantity.

## Decision
Reverted to 1 well-timed email per week. Archived this experiment.
`,
  '/Users/sumi/sumi/pao-de-queijo.md': `---
title: Pão de Queijo
type: Recipe
servings: 20
prep_time: 20 min
cook_time: 25 min
---

# Pão de Queijo

Warm cheese bread from Minas Gerais, crisp outside and chewy inside.

## Ingredients
- 500g sour tapioca starch
- 250ml milk
- 120ml oil
- 2 eggs
- 200g grated Minas cheese
`,
  '/Users/sumi/sumi/plain-language-for-lawyers.md': `---
title: Plain Language for Lawyers
type: Book
author: Marina Duarte
status: Finished
rating: 5
---

# Plain Language for Lawyers

A handbook for rewriting contracts and briefs so clients can read them. Covers defined terms, sentence length and layout.
`,
}
