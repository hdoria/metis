type Preparation = { element: HTMLElement; prepare: () => Promise<void> }
const preparations = new Set<Preparation>()

export function registerNotePdfPreparation(element: HTMLElement, prepare: () => Promise<void>): () => void {
  const participant = { element, prepare }
  preparations.add(participant)
  return () => { preparations.delete(participant) }
}

export async function prepareNotePdfExport(root: HTMLElement): Promise<void> {
  await Promise.all(Array.from(preparations)
    .filter(({ element }) => root.contains(element))
    .map(({ prepare }) => prepare()))
}
