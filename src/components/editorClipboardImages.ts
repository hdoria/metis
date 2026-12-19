/**
 * Makes copied note images pasteable in other apps. The editor shows attachments through
 * Tauri asset URLs (or blob URLs) that no other app can open, so the `text/html` written on
 * copy swaps them for `data:` URLs. The copy event is synchronous, so images are read ahead,
 * while the user selects, into a small bounded cache.
 */

const EDITOR_SELECTOR = '.bn-editor'
const LOCAL_IMAGE_SOURCE_RE = /^(?:asset:|https?:\/\/asset\.localhost\/|blob:)/i
const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(?:png|jpeg|gif|webp|bmp|avif);base64,[a-z0-9+/=]+$/i
const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const MAX_CACHED_DATA_URL_LENGTH = 32 * 1024 * 1024

const cachedDataUrls = new Map<string, string>()
const pendingSources = new Set<string>()

export function isPortableClipboardImageSource(source: string): boolean {
  return SAFE_IMAGE_DATA_URL_RE.test(source)
}

function isLocalImageSource(source: string): boolean {
  return LOCAL_IMAGE_SOURCE_RE.test(source)
}

function rememberDataUrl(source: string, dataUrl: string) {
  cachedDataUrls.delete(source)
  cachedDataUrls.set(source, dataUrl)
  let cachedLength = 0
  for (const cached of cachedDataUrls.values()) cachedLength += cached.length
  while (cachedLength > MAX_CACHED_DATA_URL_LENGTH && cachedDataUrls.size > 1) {
    const [oldestSource, oldestDataUrl] = cachedDataUrls.entries().next().value as [string, string]
    cachedDataUrls.delete(oldestSource)
    cachedLength -= oldestDataUrl.length
  }
}

function blobDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Image data could not be read'))
    }
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

async function readImageDataUrl(source: string): Promise<string | null> {
  const response = await fetch(source)
  if (!response.ok) return null
  const blob = await response.blob()
  if (blob.size === 0 || blob.size > MAX_IMAGE_BYTES) return null
  const dataUrl = await blobDataUrl(blob)
  return isPortableClipboardImageSource(dataUrl) ? dataUrl : null
}

/** Reads a local editor image into the cache; safe to call repeatedly. */
export async function primeClipboardImage(source: string | null): Promise<void> {
  if (!source || !isLocalImageSource(source)) return
  if (cachedDataUrls.has(source) || pendingSources.has(source)) return

  pendingSources.add(source)
  try {
    const dataUrl = await readImageDataUrl(source)
    if (dataUrl) rememberDataUrl(source, dataUrl)
  } catch {
    // The copied HTML keeps the original URL, as it did before images were embedded.
  } finally {
    pendingSources.delete(source)
  }
}

export function cachedClipboardImageDataUrl(source: string): string | null {
  if (isPortableClipboardImageSource(source)) return source
  return cachedDataUrls.get(source) ?? null
}

function selectedEditorImages(selection: Selection): HTMLImageElement[] {
  if (selection.rangeCount === 0 || selection.isCollapsed) return []

  const range = selection.getRangeAt(0)
  const common = range.commonAncestorContainer
  const scope = common instanceof Element ? common : common.parentElement
  if (!scope?.closest(EDITOR_SELECTOR)) return []

  return Array.from(scope.querySelectorAll('img'))
    .filter(image => range.intersectsNode(image))
}

export function primeSelectedClipboardImages(selection: Selection | null) {
  if (!selection) return
  for (const image of selectedEditorImages(selection)) {
    void primeClipboardImage(image.getAttribute('src'))
  }
}

/** Reads the images of whole selected blocks, whose DOM selection stays collapsed. */
export function primeClipboardImagesInBlocks(root: ParentNode, blockIds: readonly string[]) {
  if (blockIds.length === 0) return
  const selectedIds = new Set(blockIds)
  root.querySelectorAll<HTMLElement>('[data-id]').forEach(block => {
    if (!selectedIds.has(block.getAttribute('data-id') ?? '')) return
    block.querySelectorAll('img').forEach(image => {
      void primeClipboardImage(image.getAttribute('src'))
    })
  })
}

/**
 * Returns `markup` with every cached local image swapped for its `data:` URL, or the
 * markup unchanged when it has no image the cache can embed.
 */
export function withPortableClipboardImages(markup: string): string {
  if (!/<img\b/i.test(markup)) return markup

  const parsed = new DOMParser().parseFromString(markup, 'text/html')
  let replaced = false
  for (const image of Array.from(parsed.body.querySelectorAll('img'))) {
    const source = image.getAttribute('src')
    const dataUrl = source && isLocalImageSource(source) ? cachedClipboardImageDataUrl(source) : null
    if (!dataUrl) continue

    image.setAttribute('src', dataUrl)
    if (image.getAttribute('data-url') === source) image.removeAttribute('data-url')
    replaced = true
  }

  return replaced ? parsed.body.innerHTML : markup
}

let selectionPrimingInstalled = false

/** Reads selected editor images ahead of Copy. Installed once per document. */
export function installClipboardImagePriming() {
  if (selectionPrimingInstalled || typeof document === 'undefined') return
  selectionPrimingInstalled = true
  document.addEventListener('selectionchange', () => {
    primeSelectedClipboardImages(document.getSelection())
  })
}

export function resetClipboardImageCacheForTests() {
  cachedDataUrls.clear()
  pendingSources.clear()
}
