import { BlockNoteEditor } from '@blocknote/core'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  primeClipboardImage,
  primeClipboardImagesInBlocks,
  primeSelectedClipboardImages,
  resetClipboardImageCacheForTests,
  withPortableClipboardImages,
} from './editorClipboardImages'
import { richEditorClipboardPayload, writeRichEditorClipboardPayload } from './editorRichCopy'
import {
  METIS_BLOCK_CLIPBOARD_MIME,
  writeSelectedBlocksToClipboard,
} from './richEditorBlockSelectionClipboard'

const ASSET_SOURCE = 'asset://localhost/%2Fvault%2Fattachments%2Fphoto.png'
const PNG_BYTES = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])
const PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgo='

function stubImageFetch(blob: Blob = new Blob([PNG_BYTES], { type: 'image/png' })) {
  const fetchMock = vi.fn(async () => ({ ok: true, blob: async () => blob }))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

function imageElement(source: string) {
  const image = document.createElement('img')
  image.setAttribute('src', source)
  return image
}

function imageMarkup(source: string) {
  return `<img src="${source}">`
}

async function primeAssetImage() {
  stubImageFetch()
  await primeClipboardImage(imageElement(ASSET_SOURCE))
}

afterEach(() => {
  resetClipboardImageCacheForTests()
  vi.unstubAllGlobals()
  window.getSelection()?.removeAllRanges()
  document.body.replaceChildren()
})

describe('clipboard image cache', () => {
  it('reads local editor images into data URLs', async () => {
    const fetchMock = stubImageFetch()

    await primeClipboardImage(imageElement(ASSET_SOURCE))
    await primeClipboardImage(imageElement(ASSET_SOURCE))

    expect(withPortableClipboardImages(imageMarkup(ASSET_SOURCE))).toBe(imageMarkup(PNG_DATA_URL))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['remote images', 'https://example.com/photo.png'],
    ['vault-relative paths', 'attachments/photo.png'],
  ])('leaves %s alone', async (_name, source) => {
    const fetchMock = stubImageFetch()

    await primeClipboardImage(imageElement(source))

    expect(fetchMock).not.toHaveBeenCalled()
    expect(withPortableClipboardImages(imageMarkup(source))).toBe(imageMarkup(source))
  })

  it.each([
    ['SVG documents', new Blob(['<svg onload="alert(1)"/>'], { type: 'image/svg+xml' })],
    ['non-image files', new Blob(['secret'], { type: 'text/plain' })],
    ['images over the size limit', new Blob([new Uint8Array(8 * 1024 * 1024 + 1)], { type: 'image/png' })],
  ])('refuses to embed %s', async (_name, blob) => {
    stubImageFetch(blob)

    await primeClipboardImage(imageElement(ASSET_SOURCE))

    expect(withPortableClipboardImages(imageMarkup(ASSET_SOURCE))).toBe(imageMarkup(ASSET_SOURCE))
  })

  it('keeps the original URL when the image cannot be read', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline') }))

    await primeClipboardImage(imageElement(ASSET_SOURCE))

    expect(withPortableClipboardImages(`<img src="${ASSET_SOURCE}">`)).toBe(`<img src="${ASSET_SOURCE}">`)
  })
})

describe('withPortableClipboardImages', () => {
  it('embeds cached images and keeps the surrounding markup', async () => {
    await primeAssetImage()

    expect(withPortableClipboardImages(`<p>Trip</p><img src="${ASSET_SOURCE}" alt="Photo">`))
      .toBe(`<p>Trip</p><img src="${PNG_DATA_URL}" alt="Photo">`)
  })

  it('returns markup without images untouched', () => {
    const markup = '<p>See <strong>notes</strong> &amp; more</p>'

    expect(withPortableClipboardImages(markup)).toBe(markup)
  })
})

describe('priming selected images', () => {
  function editorWithImage(): { image: HTMLImageElement; block: HTMLElement } {
    const editor = document.createElement('div')
    editor.className = 'bn-editor'
    const block = document.createElement('div')
    block.setAttribute('data-id', 'image-block')
    const image = document.createElement('img')
    image.setAttribute('src', ASSET_SOURCE)
    block.append('Before ', image, ' after')
    editor.append(block)
    document.body.append(editor)
    return { image, block }
  }

  it('reads images inside the DOM selection', async () => {
    const fetchMock = stubImageFetch()
    const { block } = editorWithImage()
    const range = document.createRange()
    range.selectNodeContents(block)
    window.getSelection()?.addRange(range)

    primeSelectedClipboardImages(window.getSelection())

    await vi.waitFor(() => expect(withPortableClipboardImages(imageMarkup(ASSET_SOURCE))).toBe(imageMarkup(PNG_DATA_URL)))
    expect(fetchMock).toHaveBeenCalledWith(ASSET_SOURCE)
  })

  it('ignores selections outside an editor', () => {
    const fetchMock = stubImageFetch()
    const outside = document.createElement('p')
    const image = document.createElement('img')
    image.setAttribute('src', ASSET_SOURCE)
    outside.append('Preview ', image)
    document.body.append(outside)
    const range = document.createRange()
    range.selectNodeContents(outside)
    window.getSelection()?.addRange(range)

    primeSelectedClipboardImages(window.getSelection())

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('ignores a collapsed selection', () => {
    const fetchMock = stubImageFetch()
    const { block } = editorWithImage()
    const range = document.createRange()
    range.setStart(block, 0)
    window.getSelection()?.addRange(range)

    primeSelectedClipboardImages(window.getSelection())

    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('reads images of whole selected blocks', async () => {
    stubImageFetch()
    editorWithImage()

    primeClipboardImagesInBlocks(document.body, ['image-block'])

    await vi.waitFor(() => expect(withPortableClipboardImages(imageMarkup(ASSET_SOURCE))).toBe(imageMarkup(PNG_DATA_URL)))
  })
})

describe('copying selections with images', () => {
  it('embeds images only in external HTML and keeps BlockNote HTML for Métis paste', async () => {
    await primeAssetImage()
    const clipboardData = { setData: vi.fn() }
    const markup = `<p>Trip</p><img src="${ASSET_SOURCE}">`

    writeRichEditorClipboardPayload(clipboardData, {
      blocknoteHtml: markup,
      html: markup,
      markdown: `Trip\n\n![](${ASSET_SOURCE})\n`,
    })

    expect(clipboardData.setData).toHaveBeenCalledWith('blocknote/html', markup)
    expect(clipboardData.setData).toHaveBeenCalledWith('text/html', `<p>Trip</p><img src="${PNG_DATA_URL}">`)
  })

  it('keeps wikilink selections as plain markdown even when they hold images', async () => {
    await primeAssetImage()
    const clipboardData = { setData: vi.fn() }

    writeRichEditorClipboardPayload(clipboardData, {
      blocknoteHtml: `<img src="${ASSET_SOURCE}">`,
      html: `<img src="${ASSET_SOURCE}">`,
      markdown: `See [[Project Alpha]]\n\n![](${ASSET_SOURCE})\n`,
    })

    expect(clipboardData.setData).toHaveBeenCalledWith('text/plain', `See [[Project Alpha]]\n\n![](${ASSET_SOURCE})`)
    expect(clipboardData.setData).not.toHaveBeenCalledWith('blocknote/html', expect.anything())
    expect(clipboardData.setData).not.toHaveBeenCalledWith('text/html', expect.stringContaining('data:'))
  })

  it('embeds images from a mounted BlockNote image block selection', async () => {
    await primeAssetImage()
    const mount = document.createElement('div')
    document.body.appendChild(mount)
    const editor = BlockNoteEditor.create({
      initialContent: [
        { type: 'paragraph', content: 'Trip' },
        { type: 'image', props: { url: ASSET_SOURCE } },
      ],
    })
    editor.mount(mount)

    try {
      editor._tiptapEditor.commands.selectAll()
      const payload = richEditorClipboardPayload(editor)
      const clipboardData = { setData: vi.fn() }

      writeRichEditorClipboardPayload(clipboardData, payload!)

      expect(payload?.blocknoteHtml).toContain(ASSET_SOURCE)
      expect(clipboardData.setData).toHaveBeenCalledWith('blocknote/html', payload?.blocknoteHtml)
      expect(clipboardData.setData).toHaveBeenCalledWith('text/html', expect.stringContaining(`src="${PNG_DATA_URL}"`))
      expect(clipboardData.setData).not.toHaveBeenCalledWith('text/html', expect.stringContaining(`data-url="${ASSET_SOURCE}"`))
    } finally {
      editor.unmount()
    }
  })

  it('embeds images when whole blocks are copied and keeps the Métis block data', async () => {
    await primeAssetImage()
    const data = new Map<string, string>()
    const clipboardData = {
      clearData: () => data.clear(),
      getData: (type: string) => data.get(type) ?? '',
      setData: (type: string, value: string) => { data.set(type, value) },
    }

    writeSelectedBlocksToClipboard({
      document: [{ id: 'image', type: 'image', props: { url: ASSET_SOURCE } }],
      blocksToFullHTML: () => `<div data-content-type="image"><img src="${ASSET_SOURCE}"></div>`,
      blocksToHTMLLossy: () => `<img src="${ASSET_SOURCE}">`,
      blocksToMarkdownLossy: () => `![](${ASSET_SOURCE})`,
    }, clipboardData, ['image'])

    expect(data.get(METIS_BLOCK_CLIPBOARD_MIME)).toContain(ASSET_SOURCE)
    expect(data.get('text/html')).toBe(`<img src="${PNG_DATA_URL}">`)
    expect(data.get('text/plain')).toBe(`![](${ASSET_SOURCE})`)
  })
})
