import type { VaultEntry } from '../../../types'

/** `YYYY-Www`, `YYYY-MM-DD` or `YYYY-MM`, then the end of the name or a separator. */
const DATED_NAME = /^\d{4}-(?:W(?:0[1-9]|[1-4]\d|5[0-3])|(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)(?:[-_ .]|$)/

/** Journal, weekly and session notes are named after their date; the graph hides them unless asked to show them. */
export function isDatedEntry({ filename }: Pick<VaultEntry, 'filename'>): boolean {
  return DATED_NAME.test(filename.replace(/\.[^.]+$/, ''))
}
