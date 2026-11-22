import type { VaultEntry } from '../../../types'

/** `YYYY-Www`, `YYYY-MM-DD` or `YYYY-MM`, then the end of the name or a separator. */
const DATED_NAME = /^(\d{4})-(?:W(0[1-9]|[1-4]\d|5[0-3])|(0[1-9]|1[0-2])(?:-(0[1-9]|[12]\d|3[01]))?)([-_ .]|$)/

const DAY_MS = 86_400_000

/**
 * How a note is dated: `day` is a bare date (a journal note), `titled` a date followed by a title (a session
 * or a log), `week` an ISO week and `month` a whole month.
 */
export type DatedKind = 'day' | 'titled' | 'week' | 'month'

export interface EntryDate {
  /** Midnight UTC of the day the name stands for: the day itself, the Monday of the week, or the 1st of the month. */
  time: number
  kind: DatedKind
}

/** The Monday of ISO week `week`: week 1 is the one holding January 4th. */
function isoWeekMonday(year: number, week: number): number {
  const januaryFourth = Date.UTC(year, 0, 4)
  const mondayOffset = (new Date(januaryFourth).getUTCDay() + 6) % 7
  return januaryFourth - mondayOffset * DAY_MS + (week - 1) * 7 * DAY_MS
}

/** A day past the end of its month (the name allows 31 everywhere) lands on the last day of the month. */
function calendarDay(year: number, month: number, day: number): number {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return Date.UTC(year, month - 1, Math.min(day, lastDay))
}

function dateFromName(match: RegExpMatchArray): EntryDate {
  const [, year, week, month, day, separator] = match
  if (week) return { time: isoWeekMonday(Number(year), Number(week)), kind: 'week' }
  if (!day) return { time: calendarDay(Number(year), Number(month), 1), kind: 'month' }
  return { time: calendarDay(Number(year), Number(month), Number(day)), kind: separator ? 'titled' : 'day' }
}

/** The date a note is named after, or null when its name does not start with one. */
export function entryDate({ filename }: Pick<VaultEntry, 'filename'>): EntryDate | null {
  const match = filename.replace(/\.[^.]+$/, '').match(DATED_NAME)
  return match ? dateFromName(match) : null
}

/** Journal, weekly and session notes are named after their date; the graph hides them unless asked to show them. */
export function isDatedEntry(entry: Pick<VaultEntry, 'filename'>): boolean {
  return entryDate(entry) !== null
}
