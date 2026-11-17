import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HtmlFilePreview } from './HtmlFilePreview'

vi.mock('@tauri-apps/api/core', () => ({
  convertFileSrc: (path: string) => `asset://${path}`,
}))
vi.mock('../hooks/useAppPreferences', () => ({ useAppLocale: () => 'pt-BR' }))
vi.mock('../lib/telemetry', () => ({ trackEvent: vi.fn() }))

const props = { path: '/disposable-vault/report.html', title: 'Report', vaultPath: '/disposable-vault' }

afterEach(() => vi.restoreAllMocks())

describe('HtmlFilePreview large document guard', () => {
  it('keeps ordinary HTML sandboxed, sanitized and available for export', () => {
    render(<HtmlFilePreview {...props} content="<h1>Report</h1><script>alert(1)</script>" />)
    const frame = screen.getByTitle('Report')
    expect(frame).toHaveAttribute('sandbox', 'allow-popups allow-popups-to-escape-sandbox')
    expect(frame).toHaveAttribute('referrerpolicy', 'no-referrer')
    expect(frame).toHaveAttribute('tabindex', '-1')
    expect(frame.getAttribute('srcdoc')).toContain('<h1>Report</h1>')
    expect(frame.getAttribute('srcdoc')).not.toContain('<script>')
    expect(screen.getByRole('application', { name: 'Report' })).toHaveAttribute('data-note-pdf-export-root', 'true')
  })

  it.each([
    ['long line', 'x'.repeat(100_000)],
    ['total size', 'x\n'.repeat(500_000)],
  ])('shows the app locale fallback without parsing or iframe for %s', (_name, content) => {
    const parse = vi.spyOn(DOMParser.prototype, 'parseFromString')
    render(<HtmlFilePreview {...props} content={content} />)
    expect(screen.getByRole('status')).toHaveTextContent('Este arquivo é grande demais')
    expect(screen.getByRole('status')).toHaveTextContent('Métis')
    expect(screen.queryByTestId('html-file-preview')).not.toBeInTheDocument()
    expect(parse).not.toHaveBeenCalled()
  })

  it('resumes the preview after switching from oversized HTML to ordinary HTML', () => {
    const { rerender } = render(<HtmlFilePreview {...props} content="<h1>First</h1>" />)
    rerender(<HtmlFilePreview {...props} content={'x'.repeat(100_000)} />)
    expect(screen.queryByTestId('html-file-preview')).not.toBeInTheDocument()
    rerender(<HtmlFilePreview {...props} content="<h1>Next</h1>" />)
    expect(screen.getByTestId('html-file-preview').getAttribute('srcdoc')).toContain('<h1>Next</h1>')
  })

  it('releases iframe focus on window blur and preserves Escape navigation', () => {
    const list = document.createElement('div')
    list.dataset.testid = 'note-list-container'
    list.tabIndex = -1
    document.body.append(list)
    render(<HtmlFilePreview {...props} content="<h1>Report</h1>" />)
    screen.getByTestId('html-file-preview').focus()
    fireEvent(window, new Event('blur'))
    expect(screen.getByRole('button', { name: 'Report' })).toHaveFocus()
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' })
    expect(list).toHaveFocus()
    list.remove()
  })
})
