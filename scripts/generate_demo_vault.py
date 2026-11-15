#!/usr/bin/env python3
"""Generate a large synthetic vault for scale and performance checks.

Writes two years (Q1 2025 to Q4 2026) of working notes for Sumi Advocacia,
a 9-person law firm in Pinheiros, São Paulo: matters, clients, deadlines,
hearings, billing and the partners' own reference notes.

`demo-vault-v2/` is the small QA fixture checked into git. This script builds
the big corpus on demand, outside that fixture.

Usage:
  python3 scripts/generate_demo_vault.py
  python3 scripts/generate_demo_vault.py --output /tmp/demo-vault-large
"""

import argparse
import random
import shutil
from datetime import date, timedelta
from pathlib import Path

random.seed(42)

DEFAULT_VAULT = Path(__file__).resolve().parent.parent / "generated-fixtures" / "demo-vault-large"
VAULT = DEFAULT_VAULT
SUBDIRS = [
    "area", "responsibility", "measure", "target", "goal", "year",
    "quarter", "month", "project", "experiment", "procedure", "task",
    "person", "topic", "event", "evergreen", "note",
]
COUNTS: dict[str, int] = {}
VAULT_OWNER = "person-helena-sumi"

# ── Quarter / month mappings ─────────────────────────────────────
QUARTER_SLUGS = ["25q1", "25q2", "25q3", "25q4", "26q1", "26q2", "26q3", "26q4"]
Q_YEAR = {q: f"20{q[:2]}" for q in QUARTER_SLUGS}
Q_LABEL = {q: f"Q{q[-1]} 20{q[:2]}" for q in QUARTER_SLUGS}
Q_MONTHS = {
    q: [f"20{q[:2]}-{month:02d}" for month in range(int(q[-1]) * 3 - 2, int(q[-1]) * 3 + 1)]
    for q in QUARTER_SLUGS
}
Q_START = {q: f"{Q_MONTHS[q][0]}-01" for q in QUARTER_SLUGS}
OPEN_QUARTERS = {"26q3", "26q4"}
MONTH_NAMES = [
    "", "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]

# Active matters per quarter: (start, end)
MATTER_TRAJ = {
    "25q1": (38, 41), "25q2": (41, 44), "25q3": (44, 46), "25q4": (46, 49),
    "26q1": (49, 52), "26q2": (52, 56), "26q3": (56, 59), "26q4": (59, 63),
}
# Billable hours per month the firm aims for at quarter end
HOURS_TRAJ = {
    "25q1": 820, "25q2": 860, "25q3": 880, "25q4": 910,
    "26q1": 940, "26q2": 980, "26q3": 1010, "26q4": 1050,
}

# ── Helpers ──────────────────────────────────────────────────────
_UNQUOTED = {
    "Open", "Done", "Draft", "Published", "Abandoned", "Behind",
    "Year", "Quarter", "Month", "Area", "Responsibility", "Measure",
    "Target", "Goal", "Project", "Experiment", "Procedure", "Task",
    "Person", "Topic", "Event", "Evergreen", "Note",
    "Weekly", "Bi-weekly", "Monthly", "Quarterly", "Daily",
}


def wl(slug: str) -> str:
    return f"[[{slug}]]"


def fm(fields: dict) -> str:
    lines = ["---"]
    for k, v in fields.items():
        if isinstance(v, list):
            inner = ", ".join(f'"{i}"' for i in v)
            lines.append(f"{k}: [{inner}]")
        elif isinstance(v, (int, float)):
            lines.append(f"{k}: {v}")
        elif isinstance(v, str) and v in _UNQUOTED:
            lines.append(f"{k}: {v}")
        else:
            lines.append(f'{k}: "{v}"')
    lines.append("---")
    return "\n".join(lines)


def write_md(subdir: str, slug: str, fields: dict, body: str):
    path = VAULT / subdir / f"{slug}.md"
    path.write_text(fm(fields) + "\n" + body.rstrip() + "\n", encoding="utf-8")
    COUNTS[subdir] = COUNTS.get(subdir, 0) + 1


# ── AREAS ────────────────────────────────────────────────────────
# (slug, name, responsibility_slugs)
AREAS = [
    ("area-litigation", "Litigation", [
        "responsibility-labor-litigation", "responsibility-contract-disputes",
        "responsibility-deadline-control"]),
    ("area-advisory", "Advisory", [
        "responsibility-contract-drafting", "responsibility-family-estate"]),
    ("area-client-intake", "Client Intake", ["responsibility-client-intake"]),
    ("area-billing", "Billing", ["responsibility-billing"]),
    ("area-firm-operations", "Firm Operations", [
        "responsibility-team-development", "responsibility-knowledge-base"]),
    ("area-pro-bono", "Pro Bono", []),
]

# ── RESPONSIBILITIES ─────────────────────────────────────────────
# (slug, name, area, measures, procedures, owner, body)
RESPONSIBILITIES = [
    ("responsibility-labor-litigation", "Labor Litigation", "area-litigation",
     ["measure-labor-win-rate", "measure-labor-settlement-value"],
     ["procedure-labor-defense-checklist", "procedure-hearing-preparation",
      "procedure-witness-interview", "procedure-timesheet-audit"],
     "person-helena-sumi",
     "Defending employers in claims before the São Paulo labor courts (TRT-2). Most of our clients are small businesses with fewer than 50 employees.\n\n## What good looks like\n- Defense filed with every document the judge will ask for\n- Settlement offers priced from the real exposure, never from fear"),
    ("responsibility-contract-disputes", "Contract Disputes", "area-litigation",
     ["measure-dispute-resolution-days", "measure-settlement-rate"],
     ["procedure-dispute-intake-memo", "procedure-settlement-authority",
      "procedure-expert-witness-briefing"],
     "person-rafael-okada",
     "Supply, construction and service contracts that went wrong. Rafael leads; Juliana drafts.\n\n## What good looks like\n- A written exposure estimate within 10 days of engagement\n- Settlement before the expert report when the numbers allow it"),
    ("responsibility-deadline-control", "Deadline Control", "area-litigation",
     ["measure-on-time-filings", "measure-deadlines-per-week"],
     ["procedure-weekly-deadline-review", "procedure-daily-publication-check",
      "procedure-deadline-double-check", "procedure-vacation-coverage"],
     "person-caio-mendes",
     "Every procedural deadline in every matter, counted in business days under CPC art. 219. Caio owns the calendar.\n\n## What good looks like\n- On-time filings at 100 percent\n- No filing drafted on its last day"),
    ("responsibility-contract-drafting", "Contract Drafting", "area-advisory",
     ["measure-contracts-drafted", "measure-contract-turnaround-days"],
     ["procedure-contract-template-review", "procedure-plain-language-pass",
      "procedure-bilingual-contract-check"],
     "person-rafael-okada",
     "Supply, lease and service agreements for business clients. We write them so the client can read them.\n\n## What good looks like\n- First draft in 5 business days\n- Every clause survives the plain-language pass"),
    ("responsibility-family-estate", "Family and Estate", "area-advisory",
     ["measure-inventories-closed", "measure-inventory-duration-days"],
     ["procedure-inventory-document-checklist", "procedure-notary-scheduling",
      "procedure-heir-meeting"],
     "person-bianca-torres",
     "Inventories, prenuptial agreements and wills. Out-of-court inventory at a notary whenever the heirs agree, under Lei 11.441/2007.\n\n## What good looks like\n- Document checklist sent to the family in the first week\n- Notary deed signed in one visit"),
    ("responsibility-client-intake", "Client Intake", "area-client-intake",
     ["measure-intake-to-engagement-rate", "measure-intake-response-hours"],
     ["procedure-new-client-intake", "procedure-conflict-check",
      "procedure-engagement-letter", "procedure-intake-follow-up"],
     "person-livia-prado",
     "From the first phone call to a signed engagement letter. Since Q3 2026 every intake is a note in the Métis vault.\n\n## What good looks like\n- Reply to every prospect within one business day\n- Conflict check done before any advice is given"),
    ("responsibility-billing", "Billing", "area-billing",
     ["measure-billable-hours", "measure-collection-rate"],
     ["procedure-monthly-billing-close", "procedure-timesheet-reminder",
      "procedure-overdue-invoice-follow-up", "procedure-retainer-review"],
     "person-livia-prado",
     "Timesheets, invoices, retainers and collections. Lívia closes the month on the last business day.\n\n## What good looks like\n- Every timesheet in by Friday\n- Collection rate above 90 percent"),
    ("responsibility-team-development", "Team Development", "area-firm-operations",
     ["measure-team-satisfaction", "measure-training-hours"],
     ["procedure-biweekly-1on1-bianca", "procedure-biweekly-1on1-tiago",
      "procedure-biweekly-1on1-caio", "procedure-quarterly-team-retro",
      "procedure-intern-onboarding"],
     "person-helena-sumi",
     "Nine people, one office. Helena runs 1:1s with the associates and Caio; Rafael runs them with Juliana.\n\n## What good looks like\n- Nobody learns about a decision from a client\n- Every associate leads a hearing alone by month six"),
    ("responsibility-knowledge-base", "Knowledge Base", "area-firm-operations",
     ["measure-reference-notes-written", "measure-template-reuse"],
     ["procedure-weekly-legal-writing-review", "procedure-reference-note-writing",
      "procedure-template-library-audit"],
     "person-bianca-torres",
     "Templates, reference notes on statutes and rulings, and the writing guide. Lives in the same vault as the matters.\n\n## What good looks like\n- One reference note per new ruling we cite\n- Templates reviewed every quarter"),
]

RESPONSIBILITY_OWNER = {r[0]: r[5] for r in RESPONSIBILITIES}

# ── MEASURES ─────────────────────────────────────────────────────
# (slug, name, responsibility, unit)
MEASURES = [
    ("measure-labor-win-rate", "Labor Defense Win Rate", "responsibility-labor-litigation", "percent"),
    ("measure-labor-settlement-value", "Average Labor Settlement", "responsibility-labor-litigation", "BRL"),
    ("measure-dispute-resolution-days", "Days to Resolve a Dispute", "responsibility-contract-disputes", "days"),
    ("measure-settlement-rate", "Contract Settlement Rate", "responsibility-contract-disputes", "percent"),
    ("measure-on-time-filings", "On-Time Filings", "responsibility-deadline-control", "percent"),
    ("measure-deadlines-per-week", "Deadlines per Week", "responsibility-deadline-control", "deadlines"),
    ("measure-contracts-drafted", "Contracts Drafted", "responsibility-contract-drafting", "contracts/month"),
    ("measure-contract-turnaround-days", "Contract Turnaround", "responsibility-contract-drafting", "business days"),
    ("measure-inventories-closed", "Inventories Closed", "responsibility-family-estate", "inventories/quarter"),
    ("measure-inventory-duration-days", "Inventory Duration", "responsibility-family-estate", "days"),
    ("measure-intake-to-engagement-rate", "Intake-to-Engagement Rate", "responsibility-client-intake", "percent"),
    ("measure-intake-response-hours", "Intake Response Time", "responsibility-client-intake", "hours"),
    ("measure-billable-hours", "Billable Hours per Month", "responsibility-billing", "hours/month"),
    ("measure-collection-rate", "Collection Rate", "responsibility-billing", "percent"),
    ("measure-team-satisfaction", "Team Satisfaction", "responsibility-team-development", "score (1-10)"),
    ("measure-training-hours", "Training Hours", "responsibility-team-development", "hours/quarter"),
    ("measure-reference-notes-written", "Reference Notes Written", "responsibility-knowledge-base", "notes/month"),
    ("measure-template-reuse", "Template Reuse", "responsibility-knowledge-base", "percent of new drafts"),
]

# ── TOPICS ───────────────────────────────────────────────────────
# (slug, name, description)
TOPICS = [
    ("topic-legal-writing", "Legal Writing", "Briefs, defenses and client letters that a busy reader finishes."),
    ("topic-plain-language-contracts", "Plain-Language Contracts", "Clauses a client understands without calling us."),
    ("topic-labor-reform", "Labor Reform", "What changed with Lei 13.467/2017 and how the courts read it since."),
    ("topic-overtime-and-timesheets", "Overtime and Timesheets", "Working-hour records, overtime agreements and the burden of proof."),
    ("topic-night-work", "Night Work", "Night premium, reduced night hour and bakeries that open at 4 a.m."),
    ("topic-severance", "Severance", "Termination payments, deadlines and what goes on the TRCT."),
    ("topic-supply-contracts", "Supply Contracts", "Delivery schedules, penalties and price adjustment clauses."),
    ("topic-construction-law", "Construction Law", "Builder liability, delays and the expert report that decides most cases."),
    ("topic-force-majeure", "Force Majeure", "When a delay is excused under Código Civil art. 393, and when it is not."),
    ("topic-good-faith", "Good Faith in Contracts", "Código Civil art. 422 in practice: duties before, during and after the contract."),
    ("topic-out-of-court-inventory", "Out-of-Court Inventory", "Inventory and partition at a notary when every heir agrees."),
    ("topic-succession-order", "Order of Succession", "Who inherits and in what order under Código Civil art. 1.829."),
    ("topic-prenuptial-agreements", "Prenuptial Agreements", "Property regimes and the pacto antenupcial."),
    ("topic-deadline-counting", "Deadline Counting", "Business days, court holidays and the publication date."),
    ("topic-electronic-filing", "Electronic Filing", "PJe, e-SAJ and the quirks of each court system."),
    ("topic-conciliation", "Conciliation", "Hearings under CPC art. 334 and how to prepare a client for them."),
    ("topic-expert-witnesses", "Expert Witnesses", "Choosing, briefing and questioning the perícia."),
    ("topic-billing-models", "Billing Models", "Hourly, retainer, success fee and the mix that pays the rent."),
    ("topic-law-firm-management", "Law Firm Management", "Running a nine-person office without becoming a manager full time."),
    ("topic-client-communication", "Client Communication", "Status updates, bad news and the weekly email."),
    ("topic-data-protection", "Data Protection", "LGPD for a law firm and for the small businesses we advise."),
    ("topic-legal-ethics", "Legal Ethics", "The OAB Code of Ethics, conflicts of interest and advertising rules."),
    ("topic-knowledge-management", "Knowledge Management", "Templates, reference notes and how a small firm remembers."),
    ("topic-mentoring-associates", "Mentoring Associates", "How a new lawyer gets to run a hearing alone."),
    ("topic-negotiation", "Negotiation", "Settlement ranges, anchors and walking away."),
    ("topic-arbitration", "Arbitration", "When an arbitration clause is worth the cost for a mid-size client."),
    ("topic-small-business-clients", "Small Business Clients", "Bakeries, clinics and builders: what they need from a lawyer."),
    ("topic-pro-bono", "Pro Bono", "The Saturday clinic and the cases we take for free."),
]

# ── PERSONS ──────────────────────────────────────────────────────
# (slug, name, tier, tags, bio)
PERSONS = [
    # Firm
    ("person-helena-sumi", "Helena Sumi", "1st", ["Self", "Partner"],
     "Founding partner, labor law. Opened Sumi Advocacia in Pinheiros in 2011. This is her vault."),
    ("person-rafael-okada", "Rafael Okada", "1st", ["Partner"],
     "Partner for contracts. Joined in 2015 from a large firm on Avenida Paulista and never looked back."),
    ("person-bianca-torres", "Bianca Torres", "1st", ["Team"],
     "Associate in family and estate law. Built the inventory checklist the whole office uses."),
    ("person-tiago-ramos", "Tiago Ramos", "1st", ["Team"],
     "Associate in labor law since 2024. Ran his first hearing alone in Q2 2025."),
    ("person-juliana-ferraz", "Juliana Ferraz", "1st", ["Team"],
     "Associate in contracts. Drafts most first versions and the bilingual agreements."),
    ("person-caio-mendes", "Caio Mendes", "1st", ["Team"],
     "Paralegal. Owns deadline control and runs the Monday review."),
    ("person-livia-prado", "Lívia Prado", "1st", ["Team"],
     "Office manager. Owns billing and the monthly close. Led the move of intake to Métis."),
    ("person-mariana-couto", "Mariana Couto", "2nd", ["Team"],
     "Law student and intern, in her fourth year at USP. Works mornings."),
    ("person-pedro-alves", "Pedro Alves", "2nd", ["Team"],
     "Front desk and finance assistant. Knows every client by voice."),
    # Clients
    ("person-joana-aurora", "Joana Aurélio", "1st", ["Client"],
     "Owner of Padaria Aurora in Vila Madalena. Third-generation baker, 22 employees."),
    ("person-marcos-vale", "Marcos Valente", "1st", ["Client"],
     "Director at Construtora Vale Norte. Pragmatic, wants numbers before opinions."),
    ("person-regina-lins", "Regina Lins", "1st", ["Client"],
     "Eldest of the four Lins heirs. Coordinated the family through the inventory."),
    ("person-paulo-ipe", "Paulo Ipê", "2nd", ["Client"],
     "Managing partner of Clínica Ipê, a physiotherapy clinic with three units."),
    ("person-sandra-rota", "Sandra Rocha", "2nd", ["Client"],
     "HR lead at Transportadora Rota Sul. Sends every warning letter to us before signing."),
    ("person-andre-bandeira", "André Bandeira", "2nd", ["Client"],
     "Owner of Café Bandeira, two coffee shops in Pinheiros."),
    ("person-clarice-paineira", "Clarice Monteiro", "2nd", ["Client"],
     "Publisher at Editora Paineira. Author contracts and translation rights."),
    ("person-otavio-jacaranda", "Otávio Jacarandá", "2nd", ["Client"],
     "Runs Mercado Jacarandá, a neighborhood grocery with 40 staff."),
    ("person-luiza-arco", "Luiza Arcoverde", "2nd", ["Client"],
     "Principal of Escola Arco-Íris, a private primary school."),
    ("person-renato-tiete", "Renato Tietê", "2nd", ["Client"],
     "CFO of Metalúrgica Tietê in Osasco. Supply contracts and one old labor case."),
    ("person-carla-lume", "Carla Lume", "2nd", ["Client"],
     "Architect, founder of Studio Lume. Service contracts with builders."),
    ("person-felipe-sabia", "Felipe Sabiá", "2nd", ["Client"],
     "Chef and owner of Restaurante Sabiá. Labor advisory for a kitchen team."),
    ("person-yara-ponte", "Yara Pontes", "2nd", ["Client"],
     "COO of TechPonte, a 30-person software company. Contracts and LGPD."),
    ("person-hideo-nakamura", "Hideo Nakamura", "2nd", ["Client"],
     "Retired engineer. Will and prenuptial agreement for his daughter."),
    ("person-celia-moraes", "Célia Moraes", "2nd", ["Client"],
     "Widow, estate of her late husband. Two adult children."),
    ("person-eduardo-campos", "Eduardo Campos", "2nd", ["Client"],
     "Owner of Gráfica Moinho. Contract dispute with a paper supplier."),
    ("person-tania-serra", "Tânia Serra", "2nd", ["Client"],
     "Partner at Agro Serra Azul, a coffee exporter. Bilingual supply contracts with buyers in the Gulf."),
    ("person-rodrigo-pulso", "Rodrigo Pulso", "3rd", ["Client"],
     "Owner of Academia Pulso, a gym. Instructor contracts."),
    ("person-beatriz-otica", "Beatriz Central", "3rd", ["Client"],
     "Manager of Ótica Central Pinheiros. One labor claim in 2025."),
    ("person-gustavo-hotel", "Gustavo Madalena", "3rd", ["Client"],
     "General manager of Hotel Vila Madalena. Night-shift staff questions."),
    ("person-aline-bomretiro", "Aline Retiro", "3rd", ["Client"],
     "Pharmacist and owner of Farmácia Bom Retiro."),
    # Opposing counsel
    ("person-dr-silvio-barros", "Silvio Barros", "3rd", ["Opposing Counsel"],
     "Claimant-side labor lawyer in Lapa. Files fast, settles late."),
    ("person-dra-fernanda-leal", "Fernanda Leal", "3rd", ["Opposing Counsel"],
     "Counsel for the steel supplier in the Vale Norte dispute. Precise and fair."),
    ("person-dr-mauro-quintana", "Mauro Quintana", "3rd", ["Opposing Counsel"],
     "Represents several former employees of Transportadora Rota Sul."),
    ("person-dra-priscila-nunes", "Priscila Nunes", "3rd", ["Opposing Counsel"],
     "In-house counsel at a paper distributor. Prefers mediation."),
    ("person-dr-alberto-fonseca", "Alberto Fonseca", "3rd", ["Opposing Counsel"],
     "Large-firm litigator. Sends 40-page replies."),
    ("person-dra-vanessa-rios", "Vanessa Rios", "3rd", ["Opposing Counsel"],
     "Labor lawyer from Guarulhos. Strong on night-work claims."),
    # Correspondents in other cities
    ("person-correspondent-campinas", "Daniel Prates", "3rd", ["Correspondent"],
     "Correspondent lawyer in Campinas. Covers hearings at TRT-15."),
    ("person-correspondent-santos", "Lúcia Bastos", "3rd", ["Correspondent"],
     "Correspondent in Santos. Handled the notary work for the Lins rental property."),
    ("person-correspondent-rio", "Marcelo Duarte", "3rd", ["Correspondent"],
     "Correspondent in Rio de Janeiro for TechPonte's supplier dispute."),
    ("person-correspondent-bh", "Sueli Andrade", "3rd", ["Correspondent"],
     "Correspondent in Belo Horizonte. Two hearings for Metalúrgica Tietê."),
    ("person-correspondent-curitiba", "Fábio Kerr", "3rd", ["Correspondent"],
     "Correspondent in Curitiba. Used once, would use again."),
    # Experts, notaries, accountants
    ("person-expert-engineer", "Roberta Sato", "3rd", ["Expert"],
     "Civil engineer, court-appointed expert in two construction cases."),
    ("person-expert-accountant", "Jorge Lacerda", "3rd", ["Expert"],
     "Accountant who prices labor exposure for settlement talks."),
    ("person-notary-pinheiros", "Ana Beatriz Coelho", "3rd", ["Notary"],
     "Substitute notary at the Pinheiros notary office. Schedules inventory deeds."),
    ("person-accountant-firm", "Wagner Melo", "2nd", ["Advisor"],
     "The firm's own accountant. Monthly close and taxes."),
    ("person-it-support", "Kelly Araújo", "3rd", ["Advisor"],
     "Freelance IT support. Set up the office Macs and backups."),
    ("person-translator-arabic", "Samira Haddad", "2nd", ["Advisor"],
     "Sworn translator for Arabic and Portuguese. Reviews Agro Serra Azul's contracts."),
    # Peers and mentors
    ("person-prof-irene-vasconcelos", "Irene Vasconcelos", "2nd", ["Mentor"],
     "Labor law professor at PUC-SP. Helena's thesis advisor, still her first call on hard questions."),
    ("person-peer-otavio-brandao", "Otávio Brandão", "3rd", ["Peer"],
     "Runs a five-lawyer firm in Moema. They swap correspondents and war stories."),
    ("person-peer-camila-rezende", "Camila Rezende", "3rd", ["Peer"],
     "Family law specialist. Bianca's mentor before she joined Sumi."),
    ("person-peer-leandro-mota", "Leandro Mota", "3rd", ["Peer"],
     "Arbitration lawyer. Rafael's former colleague."),
    ("person-oab-commission", "Teresa Guimarães", "3rd", ["Peer"],
     "Chairs the OAB-SP commission where Helena volunteers."),
    # Pro bono clinic
    ("person-clinic-coordinator", "Neide Ferraz", "2nd", ["Pro Bono"],
     "Coordinates the Saturday legal clinic at the community center in Jardim Ângela."),
    ("person-clinic-volunteer", "Rogério Lima", "3rd", ["Pro Bono"],
     "Retired judge who volunteers at the clinic every other Saturday."),
]

TEAM_SLUGS = [
    "person-rafael-okada", "person-bianca-torres", "person-tiago-ramos",
    "person-juliana-ferraz", "person-caio-mendes", "person-livia-prado",
]
CLIENT_SLUGS = [p[0] for p in PERSONS if "Client" in p[3]]
OPPOSING_COUNSEL = [p[0] for p in PERSONS if "Opposing Counsel" in p[3]]
CORRESPONDENTS = [p[0] for p in PERSONS if "Correspondent" in p[3]]
PEER_SLUGS = [p[0] for p in PERSONS if "Peer" in p[3] or "Mentor" in p[3]]

# ── PROJECTS (matters and internal work) ─────────────────────────
# (slug, title, quarter, responsibility, status, body)
PROJECTS = [
    ("project-rota-sul-overtime-claims", "Rota Sul Overtime Claims", "25q1", "responsibility-labor-litigation", "Done", "Five drivers claiming overtime from 2021 to 2023. Tachograph data won two of them outright."),
    ("project-ipe-service-agreements", "Clínica Ipê Service Agreements", "25q1", "responsibility-contract-drafting", "Done", "New service agreements for the physiotherapists working as independent contractors in three units."),
    ("project-nakamura-will", "Nakamura Will", "25q1", "responsibility-family-estate", "Done", "Public will at the notary and a separate letter of wishes. Two meetings, one deed."),
    ("project-deadline-calendar-cleanup", "Deadline Calendar Cleanup", "25q1", "responsibility-deadline-control", "Done", "Moved every open deadline from three spreadsheets into one calendar. Found two duplicates and one deadline nobody owned."),
    ("project-timesheet-habit", "Timesheet Habit", "25q1", "responsibility-billing", "Done", "Daily timesheets instead of weekly reconstruction. Billable hours went up 9 percent with no extra work."),
    ("project-optica-labor-claim", "Ótica Central Labor Claim", "25q2", "responsibility-labor-litigation", "Done", "Former sales clerk claiming commission differences. Settled at the first hearing for a third of the claim."),
    ("project-tiete-steel-supply", "Metalúrgica Tietê Steel Supply", "25q2", "responsibility-contract-drafting", "Done", "Framework supply agreement with monthly price adjustment tied to a public index."),
    ("project-moraes-inventory", "Moraes Family Inventory", "25q2", "responsibility-family-estate", "Done", "Out-of-court inventory, one house and two bank accounts. Signed at the Pinheiros notary in June."),
    ("project-engagement-letter-template", "New Engagement Letter Template", "25q2", "responsibility-client-intake", "Done", "One template for all practice areas, with the fee model as a fill-in section."),
    ("project-tiago-first-hearing", "Tiago's First Solo Hearing", "25q2", "responsibility-team-development", "Done", "Two mock hearings, one shadowed hearing, then the Ótica Central case alone."),
    ("project-moinho-paper-dispute", "Gráfica Moinho Paper Dispute", "25q3", "responsibility-contract-disputes", "Done", "Supplier delivered the wrong paper weight for three months. Credit note plus a corrected delivery schedule."),
    ("project-sabia-kitchen-schedules", "Restaurante Sabiá Kitchen Schedules", "25q3", "responsibility-labor-litigation", "Done", "Preventive review of the kitchen's 12x36 schedule and the collective agreement it relies on."),
    ("project-paineira-author-contracts", "Editora Paineira Author Contracts", "25q3", "responsibility-contract-drafting", "Done", "Rewrote the author agreement in plain Portuguese. Royalty clause went from a page to six lines."),
    ("project-reference-notes-sprint", "Reference Notes Sprint", "25q3", "responsibility-knowledge-base", "Done", "One reference note for each statute and ruling we cited more than twice in 2025."),
    ("project-collections-cleanup", "Collections Cleanup", "25q3", "responsibility-billing", "Abandoned", "Tried an outside collections service for old invoices. Dropped after it annoyed two good clients."),
    ("project-jacaranda-dismissals", "Mercado Jacarandá Dismissals", "25q4", "responsibility-labor-litigation", "Done", "Six dismissals after a store closed. Severance paid inside the CLT art. 477 deadline, no claims filed."),
    ("project-ponte-lgpd-review", "TechPonte LGPD Review", "25q4", "responsibility-contract-drafting", "Done", "Data processing agreements with four vendors and a new privacy notice for the product."),
    ("project-albuquerque-prenup", "Albuquerque Prenuptial Agreement", "25q4", "responsibility-family-estate", "Done", "Total separation of property, with a clause for the family company shares."),
    ("project-year-end-retro-2025", "2025 Year-End Retro", "25q4", "responsibility-team-development", "Done", "Whole-team retro in the meeting room with pão de queijo. Top complaint: intake lives in too many places."),
    ("project-intake-spreadsheet-audit", "Intake Spreadsheet Audit", "25q4", "responsibility-client-intake", "Done", "Counted 14 columns nobody filled and three prospects we never called back."),
    ("project-lins-estate", "Lins Family Estate Inventory", "26q1", "responsibility-family-estate", "Done", "Four heirs, two apartments in Pinheiros and a rental property in Santos. Partition deed signed in one notary visit."),
    ("project-bandeira-lease-renewal", "Café Bandeira Lease Renewal", "26q1", "responsibility-contract-drafting", "Done", "Five-year renewal for the second shop, with a cap on the annual adjustment."),
    ("project-hotel-night-shift", "Hotel Vila Madalena Night Shift", "26q1", "responsibility-labor-litigation", "Done", "Advice on night premium and the reduced night hour for front desk staff."),
    ("project-pulso-instructor-contracts", "Academia Pulso Instructor Contracts", "26q1", "responsibility-contract-drafting", "Done", "Contracts for eight instructors, with a clear test for when the relationship becomes employment."),
    ("project-deadline-double-check", "Deadline Double Check", "26q1", "responsibility-deadline-control", "Done", "Every deadline is now counted by two people. Caio counts, the matter owner confirms."),
    ("project-vale-norte-contract", "Vale Norte Supply Dispute", "26q2", "responsibility-contract-disputes", "Done", "Late delivery of structural steel under a 2024 supply contract. Settled with a price reduction before the expert report."),
    ("project-arco-iris-staff-handbook", "Escola Arco-Íris Staff Handbook", "26q2", "responsibility-labor-litigation", "Done", "Handbook for 35 teachers and staff, reviewed against the teachers' collective agreement."),
    ("project-serra-azul-gulf-contracts", "Agro Serra Azul Gulf Contracts", "26q2", "responsibility-contract-drafting", "Done", "Bilingual Arabic and Portuguese supply contracts for two coffee buyers. Samira checked every clause."),
    ("project-bom-retiro-pharmacy-lease", "Farmácia Bom Retiro Lease", "26q2", "responsibility-contract-disputes", "Done", "Landlord tried to end the lease early. Negotiated two more years and a smaller increase."),
    ("project-intern-program", "Intern Program", "26q2", "responsibility-team-development", "Done", "Structured the internship around three rotations. Mariana is the first intern on it."),
    ("project-aurora-labor-defense", "Padaria Aurora Labor Defense", "26q3", "responsibility-labor-litigation", "Open", "Former baker claims overtime and night premium. 2023 and 2024 timesheets are in; 2022 is missing."),
    ("project-metis-intake", "Move Intake to Métis", "26q3", "responsibility-client-intake", "Open", "Take intake out of the shared spreadsheet and into the Métis vault. One note per client, one per matter."),
    ("project-lume-builder-dispute", "Studio Lume Builder Dispute", "26q3", "responsibility-contract-disputes", "Open", "Builder abandoned a house project at 60 percent. Expert inspection scheduled."),
    ("project-rota-sul-warning-letters", "Rota Sul Warning Letters", "26q3", "responsibility-labor-litigation", "Done", "Template warning letters with the facts section first. HR stopped calling us for each one."),
    ("project-template-library", "Template Library in the Vault", "26q3", "responsibility-knowledge-base", "Open", "Every template as a note with its own usage notes and the matters that used it."),
    ("project-2027-fee-review", "2027 Fee Review", "26q4", "responsibility-billing", "Open", "New hourly rates and retainer tiers for 2027. Draft due to the partners in November."),
    ("project-tiete-belo-horizonte-hearings", "Metalúrgica Tietê BH Hearings", "26q4", "responsibility-labor-litigation", "Open", "Two hearings in Belo Horizonte covered by our correspondent there."),
    ("project-moraes-sale-of-house", "Moraes House Sale", "26q4", "responsibility-family-estate", "Open", "The heirs now sell the inventoried house. Purchase agreement and escrow."),
    ("project-year-end-retro-2026", "2026 Year-End Retro", "26q4", "responsibility-team-development", "Open", "Same format as 2025. First question: did Métis fix intake?"),
    ("project-second-associate-hire", "Hire a Second Contracts Associate", "26q4", "responsibility-team-development", "Open", "Rafael and Juliana are at capacity. Job post goes out in December."),
]

# ── EXPERIMENTS ───────────────────────────────────────────────────
EXPERIMENTS = [
    ("experiment-25q1-voice-memos", "Voice Memos After Hearings", "25q1", "Done", "Recorded a 2-minute voice memo after each hearing for a month. Useful for the report to the client, dropped once timesheets became daily."),
    ("experiment-25q2-client-portal", "Client Portal Trial", "25q2", "Abandoned", "Tested a client portal for document uploads. Clients kept using WhatsApp, so we stopped paying for it."),
    ("experiment-25q3-friday-writing-hour", "Friday Writing Hour", "25q3", "Done", "One hour every Friday where nobody answers the phone and everyone rewrites one paragraph. Became the weekly legal writing review."),
    ("experiment-25q4-fixed-fee-inventory", "Fixed-Fee Inventory", "25q4", "Done", "Offered out-of-court inventories at a fixed fee. Three families took it; margin held."),
    ("experiment-26q1-ai-first-drafts", "AI First Drafts for Letters", "26q1", "Done", "Used an AI model for first drafts of client status letters. Faster, but every draft needed the facts checked by hand."),
    ("experiment-26q2-standing-meeting", "Standing Monday Meeting", "26q2", "Abandoned", "Ran the deadline review standing up. It got shorter and people missed items, so we sat back down."),
    ("experiment-26q3-intake-form", "Online Intake Form", "26q3", "Open", "A short form on the site that creates a draft intake note. Still checking how many prospects finish it."),
    ("experiment-26q3-plain-language-score", "Plain-Language Score", "26q3", "Open", "Counting sentence length and passive voice in every new contract. Too early to say if clients notice."),
]

# ── GOALS ─────────────────────────────────────────────────────────
GOALS = [
    ("goal-2025-zero-missed-deadlines", "Zero Missed Deadlines in 2025", "2025", "Done", "Every filing on time for the full year. Achieved, with two close calls in July."),
    ("goal-2025-900-billable-hours", "900 Billable Hours a Month", "2025", "Done", "Reached 910 in December after the timesheet habit stuck."),
    ("goal-2025-tiago-solo-hearings", "Tiago Runs Hearings Alone", "2025", "Done", "First solo hearing in June. Eleven by December."),
    ("goal-2025-fixed-fee-offer", "Launch a Fixed-Fee Offer", "2025", "Done", "Fixed-fee out-of-court inventory, launched in Q4."),
    ("goal-2025-reference-notes", "50 Reference Notes", "2025", "Behind", "Wrote 38. The sprint in Q3 helped, the rest of the year did not."),
    ("goal-2025-collection-rate", "Collection Rate Above 90 Percent", "2025", "Behind", "Ended the year at 87 percent. Two large invoices from one client are still open."),
    ("goal-2026-intake-in-metis", "All Intake in Métis", "2026", "Open", "Every new prospect and client as a note in the vault by December."),
    ("goal-2026-1000-billable-hours", "1,000 Billable Hours a Month", "2026", "Open", "At 1,010 in September. Needs to hold through the holidays."),
    ("goal-2026-second-associate", "Hire a Second Contracts Associate", "2026", "Open", "Job post in December, start in February."),
    ("goal-2026-template-library", "Template Library Done", "2026", "Open", "All 60 templates in the vault with usage notes."),
    ("goal-2026-pro-bono-hours", "200 Pro Bono Hours", "2026", "Open", "At 150 by October, mostly from the Saturday clinic."),
    ("goal-2026-zero-missed-deadlines", "Zero Missed Deadlines in 2026", "2026", "Open", "Still at zero. The double check is doing its job."),
]

# ── EVERGREENS ────────────────────────────────────────────────────
# (slug, title, topics, body)
EVERGREENS = [
    ("the-defense-starts-at-intake", "The Defense Starts at Intake", ["topic-small-business-clients", "topic-overtime-and-timesheets"],
     "Most labor cases we lose were lost the day the client hired the employee. No timesheet, no signed overtime agreement, no record of the night shift.\n\nSo the first question at intake is never about the claim. I ask for the hiring file. If it is thin, I say so on the first call and price the defense with that in mind."),
    ("a-deadline-has-two-owners", "A Deadline Has Two Owners", ["topic-deadline-counting"],
     "Caio counts every deadline. The lawyer on the matter counts it again. If the two numbers differ, we sit down before anyone drafts.\n\nIt costs about ten minutes a week per lawyer. In return we have not missed a filing since we started. I would pay a lot more than ten minutes for that."),
    ("write-the-request-on-page-one", "Write the Request on Page One", ["topic-legal-writing"],
     "A judge in the São Paulo labor courts reads hundreds of filings a month. If the request is on page twelve, it is on page twelve of a pile.\n\nI put what we want in the first paragraph and the reasons after it. The facts section comes third. Associates resist this for about a month and then stop writing any other way."),
    ("plain-language-is-a-risk-control", "Plain Language Is a Risk Control", ["topic-plain-language-contracts", "topic-good-faith"],
     "A client who understands the contract follows it. A client who does not will call us after the breach.\n\nShort sentences also make ambiguity visible. When Rafael rewrote the Paineira royalty clause in six lines, two contradictions in the old version showed up immediately."),
    ("price-the-exposure-first", "Price the Exposure First", ["topic-negotiation", "topic-overtime-and-timesheets"],
     "Before any settlement talk I want a number: what the client pays if we lose everything, with interest and court costs. Jorge prices it for the bigger cases.\n\nWith that number on the table the conversation with the client changes. They stop asking whether to settle and start asking for how much."),
    ("small-firms-remember-in-notes", "Small Firms Remember in Notes", ["topic-knowledge-management", "topic-law-firm-management"],
     "We are nine people. When Bianca is on vacation, her matters live in her head unless they live somewhere else.\n\nThe vault is that somewhere else. One note per matter, linked to the client and the people involved. It took a year to get everyone writing there, and it is the best operational decision we made since opening the office."),
    ("the-notary-is-faster-than-the-court", "The Notary Is Faster Than the Court", ["topic-out-of-court-inventory"],
     "An out-of-court inventory takes us two to four months. The same inventory in court takes two years on a good day.\n\nThe condition is agreement: every heir capable and on board, under CPC art. 610. So most of my estate work is getting four siblings to agree on the same table. That part is family therapy with a deed at the end."),
    ("timesheets-are-memory", "Timesheets Are Memory", ["topic-billing-models"],
     "Weekly timesheets are fiction. By Friday nobody remembers Tuesday.\n\nDaily timesheets take five minutes and they are a record of what we did for the client. When a client questions an invoice, the timesheet answers before I do."),
    ("bad-news-goes-out-the-same-day", "Bad News Goes Out the Same Day", ["topic-client-communication"],
     "When we lose a motion, the client hears it from us that afternoon. With what it means and what we do next.\n\nClients forgive a loss. They do not forgive learning about it from the other side's lawyer."),
    ("a-hearing-is-won-the-day-before", "A Hearing Is Won the Day Before", ["topic-conciliation", "topic-mentoring-associates"],
     "Hearing preparation is a checklist: documents in order, witness questions written, settlement range agreed with the client in writing.\n\nWhen Tiago started, I made him send me the checklist by 6 p.m. the day before every hearing. By his tenth hearing I stopped asking. He still sends it."),
    ("fixed-fees-need-a-scope", "Fixed Fees Need a Scope", ["topic-billing-models", "topic-out-of-court-inventory"],
     "Our fixed-fee inventory works because the scope is narrow: up to four heirs, up to three assets, everyone agrees.\n\nThe first family that did not fit that scope taught us to put the exit clause in the engagement letter. Now the fee converts to hourly if the case goes to court."),
    ("conflicts-check-before-advice", "Conflict Check Before Advice", ["topic-legal-ethics"],
     "The first call with a prospect is friendly. It is also the moment we can create a conflict of interest without noticing.\n\nLívia runs the conflict check before any lawyer gives an opinion. It slows the first call by a day. The OAB Code of Ethics makes the reason obvious."),
    ("expert-reports-decide-construction-cases", "Expert Reports Decide Construction Cases", ["topic-construction-law", "topic-expert-witnesses"],
     "In a construction dispute the judge rarely reads the contract closely. The judge reads the expert report.\n\nSo our work is the questions we send to the expert and the documents we hand over. Roberta told us once that most lawyers send her nothing useful. We send her a binder, indexed."),
    ("force-majeure-is-narrow", "Force Majeure Is Narrow", ["topic-force-majeure", "topic-supply-contracts"],
     "Clients read force majeure as any bad luck. Código Civil art. 393 reads it as an event nobody could avoid or prevent.\n\nA supplier who ran out of steel because they sold it to someone else is late. A supplier whose plant flooded might be excused. The contract can widen or narrow this, which is why we write the clause."),
    ("the-intern-learns-from-the-calendar", "The Intern Learns From the Calendar", ["topic-mentoring-associates", "topic-deadline-counting"],
     "Mariana's first month was deadline control with Caio. No drafting.\n\nShe learned how a case moves by watching every deadline in the office. By the time she drafted her first motion she knew why it mattered which day it went out."),
    ("retainers-pay-the-rent", "Retainers Pay the Rent", ["topic-billing-models", "topic-small-business-clients"],
     "Hourly work swings with the court calendar. Retainers do not.\n\nWe aim for retainers to cover rent and salaries. Everything above that, including success fees, is margin. It took three years to get there and it changed how calmly we make decisions."),
    ("night-work-claims-come-from-bakeries", "Night Work Claims Come From Bakeries", ["topic-night-work", "topic-small-business-clients"],
     "Bakeries open at 4 a.m. The baker starts at 2. Under CLT art. 73 the hours between 10 p.m. and 5 a.m. pay a premium and the night hour is shorter.\n\nHalf our labor cases from food businesses are about this. The fix is boring: a schedule that says when the shift starts and a payslip that shows the premium."),
    ("arbitration-is-a-budget-decision", "Arbitration Is a Budget Decision", ["topic-arbitration", "topic-supply-contracts"],
     "Arbitration is faster and more private. It is also expensive at the start, with fees a mid-size client feels.\n\nRafael puts an arbitration clause in contracts above a certain value and a court clause below it. The threshold is a number we review every year."),
    ("lgpd-for-a-nine-person-office", "LGPD for a Nine-Person Office", ["topic-data-protection", "topic-law-firm-management"],
     "We hold health data, salary data and family disputes. LGPD applies to us as much as to our clients.\n\nOur rules fit on one page: client files only in the vault and the court systems, nothing personal in WhatsApp groups, laptops encrypted. Kelly checks the encryption every quarter."),
    ("one-template-many-matters", "One Template, Many Matters", ["topic-knowledge-management", "topic-plain-language-contracts"],
     "A template is only useful if you know where it was used and what went wrong.\n\nEach template in the vault links to the matters that used it. When a clause causes trouble in one case, we fix the template the same week."),
    ("settle-when-the-numbers-say-so", "Settle When the Numbers Say So", ["topic-negotiation", "topic-conciliation"],
     "I like winning. I like a client who pays a fair amount and goes back to running a bakery even more.\n\nWe settle when the expected cost of fighting is higher than the offer. That math includes the owner's time in court, which clients always forget."),
    ("the-weekly-email", "The Weekly Email", ["topic-client-communication"],
     "Every active client gets one email on Friday: what moved, what is next, what we need from them.\n\nIt cut the number of 'any news?' calls by more than half. Pedro noticed before I did."),
    ("electronic-filing-has-local-rules", "Electronic Filing Has Local Rules", ["topic-electronic-filing", "topic-deadline-counting"],
     "PJe in the labor courts, e-SAJ in the state courts, different file size limits, different outage policies.\n\nCaio keeps one reference note per system with the quirks we hit. When a system goes down on the last day of a deadline, that note says what to file and where."),
    ("partners-disagree-in-private", "Partners Disagree in Private", ["topic-law-firm-management"],
     "Rafael and I disagree often, mostly about fees and which cases to take. We do it in the partners meeting, with the door closed.\n\nThe team sees one decision. That matters more in a nine-person office than in a big firm, because everyone hears everything."),
    ("pro-bono-keeps-us-honest", "Pro Bono Keeps Us Honest", ["topic-pro-bono", "topic-legal-writing"],
     "At the Saturday clinic nobody has a lawyer's vocabulary. If I cannot explain severance in two sentences, I do not understand it well enough.\n\nThe clinic is also where associates practice explaining. Bianca says it made her client letters shorter."),
    ("severance-has-a-clock", "Severance Has a Clock", ["topic-severance"],
     "CLT art. 477 gives the employer ten days after termination to pay. Missing it costs a fine equal to a month's salary.\n\nFor the Jacarandá closure we built a calendar for six dismissals before the first notice went out. Every payment landed inside the window."),
]

# ── REFERENCE NOTES ──────────────────────────────────────────────
# (slug, title, author, topic, url, body)
NOTES = [
    ("note-clt-art-59", "CLT Art. 59: Overtime", "Consolidação das Leis do Trabalho", "topic-overtime-and-timesheets", "https://example.com/clt-59", "Overtime up to two hours a day by individual agreement or collective bargaining. The source of most of our timesheet arguments."),
    ("note-clt-art-73", "CLT Art. 73: Night Work", "Consolidação das Leis do Trabalho", "topic-night-work", "https://example.com/clt-73", "Night work between 10 p.m. and 5 a.m. for urban workers, paid with a premium of at least 20 percent and counted with a shorter night hour."),
    ("note-clt-art-477", "CLT Art. 477: Severance Payment", "Consolidação das Leis do Trabalho", "topic-severance", "https://example.com/clt-477", "Ten days to pay termination amounts. Late payment carries a fine of one month's salary."),
    ("note-labor-reform-2017", "Lei 13.467/2017: Labor Reform", "Congresso Nacional", "topic-labor-reform", "https://example.com/lei-13467", "The 2017 labor reform. Changed court costs for claimants, working-time rules and the weight of collective agreements."),
    ("note-cpc-art-219", "CPC Art. 219: Business Days", "Código de Processo Civil", "topic-deadline-counting", "https://example.com/cpc-219", "Procedural deadlines in days count only business days. The rule behind every number in Caio's calendar."),
    ("note-cpc-art-334", "CPC Art. 334: Conciliation Hearing", "Código de Processo Civil", "topic-conciliation", "https://example.com/cpc-334", "The conciliation or mediation hearing at the start of a civil case. We prepare clients for it as seriously as for trial."),
    ("note-cpc-art-610", "CPC Art. 610: Inventory", "Código de Processo Civil", "topic-out-of-court-inventory", "https://example.com/cpc-610", "Inventory by public deed when all heirs are capable and agree. Requires a lawyer at the notary."),
    ("note-lei-11441", "Lei 11.441/2007: Notary Inventory", "Congresso Nacional", "topic-out-of-court-inventory", "https://example.com/lei-11441", "The law that opened inventory, partition, separation and divorce to notaries when there is agreement."),
    ("note-cc-art-393", "Código Civil Art. 393: Force Majeure", "Código Civil", "topic-force-majeure", "https://example.com/cc-393", "The debtor does not answer for losses from fortuitous events or force majeure unless they expressly took that risk."),
    ("note-cc-art-421", "Código Civil Art. 421: Freedom of Contract", "Código Civil", "topic-good-faith", "https://example.com/cc-421", "Freedom of contract within the limits of the contract's social function. Read together with art. 421-A for business contracts."),
    ("note-cc-art-422", "Código Civil Art. 422: Good Faith", "Código Civil", "topic-good-faith", "https://example.com/cc-422", "Parties must keep probity and good faith in making and performing the contract. Cited in almost every dispute we handle."),
    ("note-cc-art-473", "Código Civil Art. 473: Unilateral Termination", "Código Civil", "topic-supply-contracts", "https://example.com/cc-473", "Termination by notice where the law allows it, with a protection for the party that made large investments relying on the contract."),
    ("note-cc-art-1829", "Código Civil Art. 1.829: Order of Succession", "Código Civil", "topic-succession-order", "https://example.com/cc-1829", "Descendants, then ascendants, each with the surviving spouse in some regimes, then the spouse alone, then collaterals."),
    ("note-cc-art-1639", "Código Civil Art. 1.639: Property Regimes", "Código Civil", "topic-prenuptial-agreements", "https://example.com/cc-1639", "Spouses may choose their property regime before marriage. The pacto antenupcial is the instrument."),
    ("note-lgpd", "Lei 13.709/2018: LGPD", "Congresso Nacional", "topic-data-protection", "https://example.com/lgpd", "Brazil's general data protection law. Legal bases, data subject rights and the controller's duties."),
    ("note-oab-ethics-code", "OAB Code of Ethics", "Conselho Federal da OAB", "topic-legal-ethics", "https://example.com/oab-etica", "Conflicts of interest, confidentiality and fee rules for lawyers. Lívia keeps the conflict-check section printed at her desk."),
    ("note-oab-provimento-205", "OAB Provimento 205/2021: Advertising", "Conselho Federal da OAB", "topic-legal-ethics", "https://example.com/oab-205", "What a law firm may say in marketing. Informative content yes, promises of results no."),
    ("note-tst-sumula-338", "TST Súmula 338: Timesheets", "Tribunal Superior do Trabalho", "topic-overtime-and-timesheets", "https://example.com/tst-338", "How missing or uniform timesheets shift the burden of proof on working hours. Read it before every overtime defense."),
    ("note-pje-quirks", "PJe Quirks", "Caio Mendes", "topic-electronic-filing", "https://example.com/pje", "File size limits, accepted formats and what to do when the system is down on the last day of a deadline."),
    ("note-esaj-quirks", "e-SAJ Quirks", "Caio Mendes", "topic-electronic-filing", "https://example.com/esaj", "The state court system's quirks, including how it shows publication dates."),
    ("note-writing-guide", "Sumi Writing Guide", "Helena Sumi", "topic-legal-writing", "https://example.com/writing-guide", "Request on page one. One idea per paragraph. No Latin a client would have to search."),
    ("note-contract-checklist", "Contract Review Checklist", "Rafael Okada", "topic-plain-language-contracts", "https://example.com/contract-checklist", "Parties, object, price, adjustment, term, termination, penalties, dispute resolution. In that order."),
    ("note-inventory-checklist", "Inventory Document Checklist", "Bianca Torres", "topic-out-of-court-inventory", "https://example.com/inventory-checklist", "Death certificate, heirs' documents, property records, bank statements and the ITCMD tax return."),
    ("note-hearing-checklist", "Hearing Preparation Checklist", "Helena Sumi", "topic-conciliation", "https://example.com/hearing-checklist", "Documents, witness questions, settlement range in writing, the client's phone number on paper."),
    ("note-fee-table-oab-sp", "OAB-SP Fee Table", "OAB São Paulo", "topic-billing-models", "https://example.com/oab-sp-fees", "The reference table for minimum fees in São Paulo. Our floor for pricing new work."),
    ("note-collective-agreement-bakers", "Bakers' Collective Agreement", "Sindicato da Panificação", "topic-night-work", "https://example.com/bakers-cct", "The collective agreement for bakery workers in São Paulo. Night premium and shift rules for the Aurora case."),
    ("note-collective-agreement-teachers", "Private School Teachers' Agreement", "Sindicato dos Professores", "topic-small-business-clients", "https://example.com/teachers-cct", "Used for the Escola Arco-Íris handbook. Class hours, breaks and the recess rule."),
    ("note-arbitration-law", "Lei 9.307/1996: Arbitration", "Congresso Nacional", "topic-arbitration", "https://example.com/lei-9307", "Brazil's arbitration law. Arbitration clauses, the award and the narrow grounds to annul it."),
    ("note-mediation-law", "Lei 13.140/2015: Mediation", "Congresso Nacional", "topic-conciliation", "https://example.com/lei-13140", "Mediation between private parties and with the public administration."),
    ("note-intake-script", "Intake Call Script", "Lívia Prado", "topic-client-communication", "https://example.com/intake-script", "Who is calling, about what, against whom, by when. Conflict check before any advice."),
    ("note-weekly-email-template", "Weekly Client Email Template", "Helena Sumi", "topic-client-communication", "https://example.com/weekly-email", "What moved, what is next, what we need from you. Three short sections."),
    ("note-lgpd-office-rules", "Office Data Rules", "Lívia Prado", "topic-data-protection", "https://example.com/office-data-rules", "Where client files may live, who sees what and how laptops are protected."),
]


def reset_vault():
    COUNTS.clear()
    if VAULT.exists():
        shutil.rmtree(VAULT)
    for sub in SUBDIRS:
        (VAULT / sub).mkdir(parents=True, exist_ok=True)


def generate_years():
    for year in ["2025", "2026"]:
        quarters = [q for q in QUARTER_SLUGS if Q_YEAR[q] == year]
        write_md("year", year, {
            "aliases": [year],
            "Is A": "Year",
            "Created at": f"{year}-01-01",
            "Has": [wl(q) for q in quarters],
        }, f"# {year}\nSumi Advocacia's year at a glance. The partners write the review in the last week of December.")


def generate_quarters():
    for q in QUARTER_SLUGS:
        projects_in_q = [p[0] for p in PROJECTS if p[2] == q]
        start, end = MATTER_TRAJ[q]
        write_md("quarter", q, {
            "aliases": [Q_LABEL[q]],
            "Is A": "Quarter",
            "Created at": Q_START[q],
            "Belongs to": wl(Q_YEAR[q]),
            "Has": [wl(p) for p in projects_in_q],
            "Status": "Open" if q in OPEN_QUARTERS else "Done",
        }, f"# {Q_LABEL[q]}\nActive matters went from {start} to {end}. Projects and targets for the quarter are linked above.")


def generate_months():
    ratings = ["4/5", "3/5", "5/5", "4/5", "2/5", "4/5", "3/5", "5/5", "4/5", "3/5", "4/5", "4/5"]
    month_tones = ["heavy", "steady", "good", "uneven"]
    month_idx = 0

    for q in QUARTER_SLUGS:
        for month_slug in Q_MONTHS[q]:
            year, month = month_slug.split("-")
            month_name = MONTH_NAMES[int(month)]
            write_md("month", month_slug, {
                "aliases": [f"{month_name} {year}"],
                "Is A": "Month",
                "Created at": f"{month_slug}-28",
                "Belongs to": wl(q),
                "Rating": ratings[month_idx % len(ratings)],
            }, f"# {month_name} {year}\nMonthly close and review. A {month_tones[month_idx % len(month_tones)]} month.")
            month_idx += 1


def generate_areas():
    for slug, name, responsibility_slugs in AREAS:
        write_md("area", slug, {
            "aliases": [name],
            "Is A": "Area",
            "Has": [wl(resp) for resp in responsibility_slugs],
        }, f"# {name}\nOne of the firm's practice or operating areas.")


def generate_responsibilities():
    for slug, name, area, measures, procedures, owner, body in RESPONSIBILITIES:
        write_md("responsibility", slug, {
            "aliases": [name],
            "Is A": "Responsibility",
            "Belongs to": wl(area),
            "Has Measures": [wl(measure) for measure in measures],
            "Has Procedures": [wl(proc) for proc in procedures],
            "Owner": wl(owner),
            "Status": "Open",
        }, f"# {name}\n{body}")


def generate_measures():
    for slug, name, responsibility, unit in MEASURES:
        write_md("measure", slug, {
            "aliases": [name],
            "Is A": "Measure",
            "Belongs to": wl(responsibility),
            "Unit": unit,
        }, f"# {name}\nUpdated at the monthly billing close. Unit: {unit}.")


def target_status(quarter: str, met: bool) -> str:
    if quarter in OPEN_QUARTERS:
        return "Open"
    return "Done" if met else "Behind"


def write_target(kind: str, label: str, quarter: str, measure: str, goal, actual, met: bool, body: str):
    write_md("target", f"target-{kind}-{quarter}", {
        "aliases": [f"{label} {Q_LABEL[quarter]}"],
        "Is A": "Target",
        "Belongs to": wl(quarter),
        "Measure": wl(measure),
        "Goal value": goal,
        "Actual value": None if quarter in OPEN_QUARTERS else actual,
        "Status": target_status(quarter, met),
    }, f"# {label} Target {Q_LABEL[quarter]}\n{body}")


def generate_targets():
    for quarter in QUARTER_SLUGS:
        hours_goal = HOURS_TRAJ[quarter]
        actual_hours = random.randint(hours_goal - 60, hours_goal + 40)
        write_target("billable-hours", "Billable Hours", quarter, "measure-billable-hours",
                     hours_goal, actual_hours, actual_hours >= hours_goal,
                     f"Target: {hours_goal:,} billable hours in the last month of the quarter.")

        actual_filings = random.choice([100, 100, 100, 98])
        write_target("on-time-filings", "On-Time Filings", quarter, "measure-on-time-filings",
                     100, actual_filings, actual_filings == 100,
                     "Target: every filing before its last day.")

        intake_goal = 55 + QUARTER_SLUGS.index(quarter)
        actual_intake = random.randint(intake_goal - 8, intake_goal + 6)
        write_target("intake-engagement", "Intake-to-Engagement", quarter, "measure-intake-to-engagement-rate",
                     intake_goal, actual_intake, actual_intake >= intake_goal,
                     f"Target: {intake_goal} percent of qualified prospects sign an engagement letter.")

        actual_collection = random.randint(84, 95)
        write_target("collection-rate", "Collection Rate", quarter, "measure-collection-rate",
                     90, actual_collection, actual_collection >= 90,
                     "Target: collect 90 percent of invoiced fees within 60 days.")


def generate_goals():
    for slug, name, year, status, body in GOALS:
        write_md("goal", slug, {
            "aliases": [name],
            "Is A": "Goal",
            "Belongs to": wl(year),
            "Status": status,
        }, f"# {name}\n{body}")


def generate_projects():
    for slug, title, quarter, responsibility, status, body in PROJECTS:
        write_md("project", slug, {
            "aliases": [title],
            "Is A": "Project",
            "Belongs to": wl(quarter),
            "Advances": wl(responsibility),
            "Status": status,
            "Owner": wl(RESPONSIBILITY_OWNER[responsibility]),
        }, f"# {title}\n{body}")


def generate_experiments():
    for slug, title, quarter, status, body in EXPERIMENTS:
        write_md("experiment", slug, {
            "aliases": [title],
            "Is A": "Experiment",
            "Belongs to": wl(quarter),
            "Status": status,
            "Owner": wl(VAULT_OWNER),
        }, f"# {title}\n{body}")


def build_procedure_map():
    return {
        "procedure-labor-defense-checklist": ("Labor Defense Checklist", "responsibility-labor-litigation", "As needed", "Hiring file, timesheets, payslips, collective agreement, termination documents. Nothing is filed until the list is complete."),
        "procedure-hearing-preparation": ("Hearing Preparation", "responsibility-labor-litigation", "As needed", "Checklist to the partner by 6 p.m. the day before. Settlement range agreed with the client in writing."),
        "procedure-witness-interview": ("Witness Interview", "responsibility-labor-litigation", "As needed", "Interview each witness alone, write a one-page summary, never coach the answer."),
        "procedure-timesheet-audit": ("Client Timesheet Audit", "responsibility-labor-litigation", "Quarterly", "Review retainer clients' timesheets and overtime agreements before a claim arrives."),
        "procedure-dispute-intake-memo": ("Dispute Intake Memo", "responsibility-contract-disputes", "As needed", "Two pages within 10 days: facts, contract clauses at stake, exposure, recommended path."),
        "procedure-settlement-authority": ("Settlement Authority", "responsibility-contract-disputes", "As needed", "Written settlement range signed off by the client before any negotiation meeting."),
        "procedure-expert-witness-briefing": ("Expert Witness Briefing", "responsibility-contract-disputes", "As needed", "Questions for the expert and an indexed document binder, sent a week before the inspection."),
        "procedure-weekly-deadline-review": ("Weekly Deadline Review", "responsibility-deadline-control", "Weekly", "Monday at 9:00. Every deadline in the next 15 business days gets an owner and a draft date."),
        "procedure-daily-publication-check": ("Daily Publication Check", "responsibility-deadline-control", "Daily", "Pull court publications by 8:30 and enter new deadlines the same morning."),
        "procedure-deadline-double-check": ("Deadline Double Check", "responsibility-deadline-control", "Daily", "Caio counts, the matter owner confirms. Differences get resolved before drafting starts."),
        "procedure-vacation-coverage": ("Vacation Coverage", "responsibility-deadline-control", "As needed", "Before any vacation, each open deadline gets a named backup in the matter note."),
        "procedure-contract-template-review": ("Contract Template Review", "responsibility-contract-drafting", "Quarterly", "Read every contract template against cases from the quarter and fix the clauses that caused trouble."),
        "procedure-plain-language-pass": ("Plain-Language Pass", "responsibility-contract-drafting", "As needed", "Second read of every draft for sentence length, defined terms and passive voice."),
        "procedure-bilingual-contract-check": ("Bilingual Contract Check", "responsibility-contract-drafting", "As needed", "Sworn translator reviews both versions. The contract states which language prevails."),
        "procedure-inventory-document-checklist": ("Inventory Document Checklist", "responsibility-family-estate", "As needed", "Send the checklist to the family in the first week and track each document in the matter note."),
        "procedure-notary-scheduling": ("Notary Scheduling", "responsibility-family-estate", "As needed", "Book the deed only after the draft is approved by every heir and the tax is paid."),
        "procedure-heir-meeting": ("Heir Meeting", "responsibility-family-estate", "As needed", "All heirs at one table, the draft partition on paper, Bianca running it."),
        "procedure-new-client-intake": ("New Client Intake", "responsibility-client-intake", "As needed", "Intake note in the vault, conflict check, first deadlines on the calendar, engagement letter out."),
        "procedure-conflict-check": ("Conflict Check", "responsibility-client-intake", "As needed", "Search every party name in the vault before any lawyer gives an opinion."),
        "procedure-engagement-letter": ("Engagement Letter", "responsibility-client-intake", "As needed", "Scope, fee model, exit clause. Signed before work starts."),
        "procedure-intake-follow-up": ("Intake Follow-Up", "responsibility-client-intake", "Weekly", "Every prospect without an answer gets a call on Thursday."),
        "procedure-monthly-billing-close": ("Monthly Billing Close", "responsibility-billing", "Monthly", "Last business day: timesheets locked, invoices issued, retainers checked against hours."),
        "procedure-timesheet-reminder": ("Timesheet Reminder", "responsibility-billing", "Daily", "At 6 p.m., anyone without today's timesheet gets a message from Pedro."),
        "procedure-overdue-invoice-follow-up": ("Overdue Invoice Follow-Up", "responsibility-billing", "Weekly", "Invoices over 30 days get a call from Lívia, over 60 days a call from a partner."),
        "procedure-retainer-review": ("Retainer Review", "responsibility-billing", "Quarterly", "Compare retainer fees with hours actually spent and propose adjustments."),
        "procedure-biweekly-1on1-bianca": ("1:1 with Bianca", "responsibility-team-development", "Bi-weekly", "Matters, workload, the next skill to build."),
        "procedure-biweekly-1on1-tiago": ("1:1 with Tiago", "responsibility-team-development", "Bi-weekly", "Hearings since the last 1:1, what went wrong, what he wants to try next."),
        "procedure-biweekly-1on1-caio": ("1:1 with Caio", "responsibility-team-development", "Bi-weekly", "Deadline load, near misses, process changes."),
        "procedure-quarterly-team-retro": ("Quarterly Team Retro", "responsibility-team-development", "Quarterly", "Whole team, one hour: what worked, what did not, what we change."),
        "procedure-intern-onboarding": ("Intern Onboarding", "responsibility-team-development", "As needed", "First month in deadline control, second in drafting, third shadowing hearings."),
        "procedure-weekly-legal-writing-review": ("Weekly Legal Writing Review", "responsibility-knowledge-base", "Weekly", "Friday, 30 minutes. One filing from the week, first paragraph rewritten together."),
        "procedure-reference-note-writing": ("Reference Note Writing", "responsibility-knowledge-base", "Weekly", "A new reference note for each statute or ruling cited for the first time that week."),
        "procedure-template-library-audit": ("Template Library Audit", "responsibility-knowledge-base", "Quarterly", "Remove templates nobody used in a year, merge near-duplicates."),
    }


def generate_procedures():
    for proc_slug, (proc_name, responsibility, cadence, body) in build_procedure_map().items():
        write_md("procedure", proc_slug, {
            "aliases": [proc_name],
            "Is A": "Procedure",
            "Belongs to": wl(responsibility),
            "Cadence": cadence,
            "Owner": wl(RESPONSIBILITY_OWNER[responsibility]),
        }, f"# {proc_name}\n{body}")


def build_task_templates():
    return [
        ("Write {q} retro notes", "25q1", "Done"),
        ("Move open deadlines into one calendar", "25q1", "Done"),
        ("Update the firm's page on the OAB-SP directory", "25q1", "Done"),
        ("Renew professional liability insurance", "25q1", "Done"),
        ("Collect Rota Sul tachograph exports", "25q1", "Done"),
        ("Order new office chairs", "25q1", "Done"),
        ("Set up daily timesheet reminder", "25q2", "Done"),
        ("Draft engagement letter template", "25q2", "Done"),
        ("Schedule Tiago's mock hearings", "25q2", "Done"),
        ("Archive 2024 closed matters", "25q2", "Done"),
        ("Book notary for Moraes deed", "25q2", "Done"),
        ("Write {q} retro notes", "25q3", "Done"),
        ("Rewrite Paineira royalty clause", "25q3", "Done"),
        ("List statutes cited more than twice", "25q3", "Done"),
        ("Cancel collections service contract", "25q3", "Done"),
        ("Review Sabiá collective agreement", "25q3", "Done"),
        ("Build Jacarandá severance calendar", "25q4", "Done"),
        ("Send LGPD questionnaire to TechPonte vendors", "25q4", "Done"),
        ("Book year-end retro room", "25q4", "Done"),
        ("Count unused intake spreadsheet columns", "25q4", "Done"),
        ("Prepare 2026 fee table", "25q4", "Done"),
        ("Pay OAB annual dues", "26q1", "Done"),
        ("Collect Lins heirs' documents", "26q1", "Done"),
        ("Draft Bandeira lease renewal", "26q1", "Done"),
        ("Write night-shift memo for Hotel Vila Madalena", "26q1", "Done"),
        ("Start deadline double check", "26q1", "Done"),
        ("Write {q} retro notes", "26q1", "Done"),
        ("Map Vale Norte deliveries against the schedule", "26q2", "Done"),
        ("Send Gulf contract drafts to Samira", "26q2", "Done"),
        ("Plan intern rotations", "26q2", "Done"),
        ("Review Arco-Íris handbook with the teachers' agreement", "26q2", "Done"),
        ("Renegotiate Bom Retiro lease term", "26q2", "Done"),
        ("Request 2022 timesheets from Padaria Aurora", "26q3", "Open"),
        ("Create intake note template in the vault", "26q3", "Done"),
        ("Import open prospects into Métis", "26q3", "Done"),
        ("Brief expert for Studio Lume inspection", "26q3", "Open"),
        ("Move contract templates into the vault", "26q3", "Open"),
        ("Write {q} retro notes", "26q3", "Done"),
        ("Draft 2027 fee proposal", "26q4", "Open"),
        ("Brief BH correspondent for Tietê hearings", "26q4", "Open"),
        ("Draft Moraes purchase agreement", "26q4", "Open"),
        ("Write contracts associate job post", "26q4", "Open"),
        ("Book 2026 year-end retro", "26q4", "Open"),
        ("Close the 2026 books with Wagner", "26q4", "Open"),
        ("Renew software subscriptions", "26q4", "Open"),
        ("Update office data rules", "26q4", "Open"),
        ("Write {q} retro notes", "26q4", "Open"),
    ]


def generate_tasks():
    for index, (title, quarter, status) in enumerate(build_task_templates(), start=1):
        rendered_title = title.replace("{q}", quarter.upper())
        write_md("task", f"task-{quarter}-{index:02d}", {
            "aliases": [rendered_title],
            "Is A": "Task",
            "Belongs to": wl(quarter),
            "Status": status,
            "Owner": wl(VAULT_OWNER),
        }, f"# {rendered_title}\n")


def generate_people():
    for slug, name, tier, tags, bio in PERSONS:
        write_md("person", slug, {
            "aliases": [name],
            "Is A": "Person",
            "Tier": tier,
            "Tags": tags,
        }, f"# {name}\n{bio}")


def generate_topics():
    for slug, name, description in TOPICS:
        write_md("topic", slug, {
            "aliases": [name],
            "Is A": "Topic",
        }, f"# {name}\n{description}")


def quarter_label_for_date(current_date: date) -> str:
    return str((current_date.month - 1) // 3 + 1)


def person_name(slug: str) -> str:
    return next((person[1] for person in PERSONS if person[0] == slug), slug)


def in_biweekly_window(current_date: date, start_date: date) -> bool:
    return (current_date - start_date).days % 14 < 7


def write_event(
    slug_prefix: str,
    title: str,
    current_date: date,
    tags: list[str],
    body: str,
    related: list[str] | None = None,
):
    day_slug = current_date.isoformat()
    fields = {
        "aliases": [f"{title} {day_slug}"],
        "Is A": "Event",
        "Date": day_slug,
        "Belongs to": wl(current_date.strftime("%Y-%m")),
    }
    if related is not None:
        fields["Related to"] = related
    fields["Tags"] = tags
    write_md("event", f"{slug_prefix}-{day_slug}", fields, f"# {title} {day_slug}\n{body}")


def generate_deadline_review_event(current_date: date) -> int:
    attendees = [wl("person-caio-mendes"), wl("person-rafael-okada"), wl("person-bianca-torres")]
    if current_date >= date(2026, 2, 1):
        attendees.append(wl("person-mariana-couto"))
    write_event(
        "event-deadline-review",
        "Deadline review",
        current_date,
        ["Work", "Deadlines"],
        "Monday deadline review. Next 15 business days, one owner per item.",
        attendees,
    )
    return 1


def generate_hearing_event(current_date: date) -> int:
    counsel = random.choice(OPPOSING_COUNSEL)
    write_event(
        "event-hearing",
        "Hearing",
        current_date,
        ["Work", "Court"],
        f"Hearing in São Paulo. Opposing counsel: {person_name(counsel)}.",
        [wl(VAULT_OWNER), wl(counsel)],
    )
    return 1


def generate_wednesday_event(current_date: date) -> int:
    if in_biweekly_window(current_date, date(2025, 1, 1)):
        client = random.choice(CLIENT_SLUGS)
        write_event(
            "event-client-meeting",
            "Client meeting",
            current_date,
            ["Work", "Client"],
            f"Status meeting with {person_name(client)} at the office.",
            [wl(client)],
        )
        return 1

    quarter_label = quarter_label_for_date(current_date)
    write_event(
        "event-1on1-bianca",
        "1:1 Bianca",
        current_date,
        ["Work", "Team"],
        f"Bi-weekly 1:1. Estate matters and Q{quarter_label} priorities.",
        [wl("person-bianca-torres")],
    )
    return 1


def generate_contract_review_event(current_date: date) -> int:
    write_event(
        "event-contract-review",
        "Contract review",
        current_date,
        ["Work", "Contracts"],
        "Rafael and Juliana walk through the week's drafts with the plain-language checklist.",
        [wl("person-rafael-okada"), wl("person-juliana-ferraz")],
    )
    return 1


def generate_friday_writing_or_billing_event(current_date: date) -> int:
    if in_biweekly_window(current_date, date(2025, 1, 3)):
        write_event(
            "event-billing-check",
            "Billing check",
            current_date,
            ["Work", "Billing"],
            "Open invoices and missing timesheets with Lívia.",
            [wl("person-livia-prado")],
        )
        return 1

    write_event(
        "event-writing-review",
        "Legal writing review",
        current_date,
        ["Work", "Writing"],
        "Friday writing review. One filing, first paragraph rewritten together.",
    )
    return 1


def generate_saturday_event(current_date: date) -> int:
    if in_biweekly_window(current_date, date(2025, 1, 4)):
        attendees = [wl(VAULT_OWNER), wl("person-clinic-coordinator")]
        if random.random() < 0.4:
            attendees.append(wl("person-clinic-volunteer"))
        cases = random.randint(4, 11)
        write_event(
            "event-pro-bono-clinic",
            "Pro bono clinic",
            current_date,
            ["Pro Bono"],
            f"Saturday clinic in Jardim Ângela. {cases} people seen.",
            attendees,
        )
        return 1

    write_event(
        "event-case-reading",
        "Case reading",
        current_date,
        ["Learning"],
        "Two hours with recent TRT-2 rulings and coffee.",
    )
    return 1


def generate_sunday_event(current_date: date) -> int:
    write_event(
        "event-week-planning",
        "Week planning",
        current_date,
        ["Planning"],
        "Sunday evening: next week's hearings, client calls and the one thing that must get done.",
    )
    return 1


WEEKDAY_EVENT_GENERATORS = {
    0: generate_deadline_review_event,
    1: generate_hearing_event,
    2: generate_wednesday_event,
    3: generate_contract_review_event,
    4: generate_friday_writing_or_billing_event,
    5: generate_saturday_event,
    6: generate_sunday_event,
}


def generate_regular_weekday_event(current_date: date) -> int:
    return WEEKDAY_EVENT_GENERATORS[current_date.weekday()](current_date)


def generate_monthly_partners_event(current_date: date) -> int:
    if current_date.weekday() != 3 or current_date.day > 7:
        return 0
    write_event(
        "event-partners-meeting",
        "Partners meeting",
        current_date,
        ["Work", "Partners"],
        "Monthly partners meeting. Fees, new matters and hiring.",
        [wl("person-rafael-okada")],
    )
    return 1


def generate_billing_close_event(current_date: date) -> int:
    if current_date.weekday() != 4 or current_date.day < 24:
        return 0
    write_event(
        "event-billing-close",
        "Monthly billing close",
        current_date,
        ["Work", "Billing"],
        "Timesheets locked, invoices issued, retainers checked against hours.",
        [wl("person-livia-prado"), wl("person-accountant-firm")],
    )
    return 1


def generate_intake_call_event(current_date: date) -> int:
    if current_date.weekday() != 1 or current_date < date(2025, 2, 1):
        return 0
    if not in_biweekly_window(current_date, date(2025, 2, 4)):
        return 0

    prospect = random.choice(CLIENT_SLUGS)
    write_event(
        "event-intake-call",
        "Intake call",
        current_date,
        ["Work", "Intake"],
        f"Intake call with {person_name(prospect)}. Conflict check requested before any advice.",
        [wl(prospect), wl("person-livia-prado")],
    )
    return 1


def generate_peer_lunch_event(current_date: date) -> int:
    if current_date.weekday() != 4 or random.random() >= 0.35:
        return 0

    peer = random.choice(PEER_SLUGS + CORRESPONDENTS)
    write_event(
        "event-lunch",
        "Lunch",
        current_date,
        ["Network"],
        f"Lunch in Pinheiros with {person_name(peer)}.",
        [wl(peer)],
    )
    return 1


def generate_extra_events(current_date: date) -> int:
    return (
        generate_monthly_partners_event(current_date)
        + generate_billing_close_event(current_date)
        + generate_intake_call_event(current_date)
        + generate_peer_lunch_event(current_date)
    )


def generate_events():
    current_date = date(2025, 1, 1)
    end_date = date(2026, 12, 31)
    event_count = 0

    while current_date <= end_date and event_count < 1000:
        event_count += generate_regular_weekday_event(current_date)
        event_count += generate_extra_events(current_date)
        current_date += timedelta(days=1)


def generate_evergreens():
    for slug, title, topics, body in EVERGREENS:
        write_md("evergreen", slug, {
            "aliases": [title],
            "Is A": "Evergreen",
            "Topics": [wl(topic) for topic in topics],
            "Status": "Published",
        }, f"# {title}\n{body}")


def generate_notes():
    for slug, title, author, topic, url, body in NOTES:
        write_md("note", slug, {
            "aliases": [title],
            "Is A": "Note",
            "Author": author,
            "Topics": [wl(topic)],
            "URL": url,
        }, f"# {title}\n*{author}*\n\n{body}")


def print_summary():
    total = sum(COUNTS.values())
    print(f"\nLarge fixture generated at: {VAULT}\n")
    print(f"{'Type':<25} {'Count':>6}")
    print("-" * 33)
    for note_type, count in sorted(COUNTS.items()):
        print(f"{note_type:<25} {count:>6}")
    print("-" * 33)
    print(f"{'TOTAL':<25} {total:>6}")


def generate_all(output_path: Path | None = None):
    global VAULT

    if output_path is not None:
        VAULT = output_path

    random.seed(42)
    reset_vault()

    steps = [
        generate_years,
        generate_quarters,
        generate_months,
        generate_areas,
        generate_responsibilities,
        generate_measures,
        generate_targets,
        generate_goals,
        generate_projects,
        generate_experiments,
        generate_procedures,
        generate_tasks,
        generate_people,
        generate_topics,
        generate_events,
        generate_evergreens,
        generate_notes,
    ]
    for step in steps:
        step()

    print_summary()


def parse_args():
    parser = argparse.ArgumentParser(description="Generate the large synthetic Métis fixture.")
    parser.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_VAULT,
        help=f"Output directory for the generated vault (default: {DEFAULT_VAULT})",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    generate_all(args.output.resolve())
