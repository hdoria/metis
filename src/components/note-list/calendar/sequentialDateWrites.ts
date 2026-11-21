import type { VaultEntry } from '../../../types'
import { type DateWrite, entryDateValue, restoringWrites } from './calendarModel'

/** The newest list and writer, refreshed after every render. */
export interface LatestDateWriter {
  entries: VaultEntry[]
  writeDate: (entry: VaultEntry, write: DateWrite) => Promise<void>
}

export interface LatestDateWriterRef {
  current: LatestDateWriter
}

/** Frames to wait for the list to show a write before giving up on the next one (about two seconds). */
const MAX_WAIT_FRAMES = 120

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()))
}

function listShows(entries: VaultEntry[], path: string, write: DateWrite): boolean {
  const entry = entries.find((candidate) => candidate.path === path)
  return entry !== undefined && entryDateValue(entry, write.property) === write.value
}

async function waitUntilListShows(latest: LatestDateWriterRef, path: string, write: DateWrite): Promise<boolean> {
  for (let frame = 0; frame < MAX_WAIT_FRAMES; frame += 1) {
    if (listShows(latest.current.entries, path, write)) return true
    await nextFrame()
  }
  return false
}

async function writeAndConfirm(latest: LatestDateWriterRef, entry: VaultEntry, write: DateWrite): Promise<boolean> {
  try {
    await latest.current.writeDate(entry, write)
  } catch {
    return false
  }
  return waitUntilListShows(latest, entry.path, write)
}

/** Puts back only dates that still hold what this drop wrote, so a newer edit is never overwritten. */
async function restoreDates(latest: LatestDateWriterRef, entry: VaultEntry, applied: DateWrite[]): Promise<void> {
  const ours = new Map(applied.map((write) => [write.property, write]))
  for (const write of restoringWrites(entry, applied).reverse()) {
    const written = ours.get(write.property)
    if (!written || !listShows(latest.current.entries, entry.path, written)) continue
    try {
      await latest.current.writeDate(entry, write)
    } catch {
      // The frontmatter handler already reported this failure; keep restoring the other dates.
    }
  }
}

/**
 * Writes a range's dates one at a time. Each write waits until the list shows the previous one, then goes
 * through the newest writer, so the second write never patches the note from a snapshot taken before the
 * first and the note keeps both new dates in memory, not only on disk. When a write fails or never shows,
 * the dates already written are put back, so a range is never left half moved. Resolves false in that case.
 */
export async function writeDatesInOrder(entry: VaultEntry, writes: DateWrite[], latest: LatestDateWriterRef): Promise<boolean> {
  const applied: DateWrite[] = []
  for (const write of writes) {
    if (!(await writeAndConfirm(latest, entry, write))) {
      await restoreDates(latest, entry, applied)
      return false
    }
    applied.push(write)
  }
  return true
}
