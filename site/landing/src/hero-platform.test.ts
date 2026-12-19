import { describe, expect, it } from 'vitest'
import { heroDownload, landingPlatform } from './hero-platform'

describe('landing platform', () => {
  it.each([
    ['Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'macos'],
    ['Mozilla/5.0 (Windows NT 10.0; Win64; x64)', 'windows'],
    ['Mozilla/5.0 (X11; Linux x86_64)', 'linux'],
    ['Mozilla/5.0 (Linux; Android 16)', 'mobile'],
    ['Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X)', 'mobile'],
    ['unknown', 'other'],
  ] as const)('detects %s', (agent, expected) => {
    expect(landingPlatform(agent)).toBe(expected)
  })

  it('treats iPad in desktop mode as a mobile device', () => {
    expect(landingPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 5)).toBe('mobile')
  })

  it('points Linux and Windows visitors to the test builds', () => {
    expect(heroDownload('linux')).toMatchObject({ label: 'Testar no Linux', href: expect.stringContaining('desktop-platforms.yml') })
    expect(heroDownload('windows')).toMatchObject({ label: 'Testar no Windows', href: expect.stringContaining('desktop-platforms.yml') })
  })

  it('keeps the Mac download and directs mobile visitors to the demo', () => {
    expect(heroDownload('macos').href).toBe('/download/macos')
    expect(heroDownload('mobile').href).toBe('#demonstracao')
  })
})
