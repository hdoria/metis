import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIVACY_CONTACT } from './content'
import PrivacyPage, { GOOGLE_SCOPES } from './PrivacyPage'
import SiteFooter from './SiteFooter'

let container: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe('PrivacyPage', () => {
  beforeEach(async () => {
    await act(async () => root.render(<PrivacyPage />))
  })

  it('names the controller and a contact address', () => {
    const text = container.textContent ?? ''
    expect(text).toContain('Hugo Dória, pessoa física')
    expect(container.querySelector(`a[href="mailto:${PRIVACY_CONTACT}"]`)).not.toBeNull()
  })

  it('discloses each Google scope and the Limited Use commitment in both languages', () => {
    const google = container.querySelector('#agenda-google')!.closest('section')!
    for (const scope of GOOGLE_SCOPES) expect(google.textContent).toContain(scope)
    expect(google.textContent).toContain('incluindo os requisitos de Uso Limitado')
    expect(google.querySelector('[lang="en"]')!.textContent).toContain('including the Limited Use requirements')
    expect(google.textContent).toContain('não são usados pra criar, melhorar ou treinar modelos de IA')
    expect(google.querySelector('a[href="https://myaccount.google.com/permissions"]')).not.toBeNull()
  })

  it('gives every section heading an anchor', () => {
    const ids = [...container.querySelectorAll('section.legal-section > h2')].map((heading) => heading.id)
    expect(ids).toEqual(['responsavel', 'no-aparelho', 'se-voce-ligar', 'sem-pedir', 'agenda-google', 'site', 'servicos', 'direitos', 'mudancas'])
  })
})

describe('SiteFooter', () => {
  it('links to the privacy page', async () => {
    await act(async () => root.render(<SiteFooter homeHref="/" />))
    const privacy = [...container.querySelectorAll('footer a')].find((link) => link.textContent === 'Privacidade')
    expect(privacy?.getAttribute('href')).toMatch(/privacidade\/$/)
  })
})
