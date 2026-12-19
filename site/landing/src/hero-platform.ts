import { LINKS } from './content'

export function landingPlatform(userAgent: string, touchPoints = 0) {
  if (/iPhone|iPad|iPod|Android/i.test(userAgent)) return 'mobile'
  if (/Windows/i.test(userAgent)) return 'windows'
  if (/Linux/i.test(userAgent)) return 'linux'
  if (/Macintosh|Mac OS X/i.test(userAgent)) return touchPoints > 1 ? 'mobile' : 'macos'
  return 'other'
}

const macDownload = {
  href: LINKS.downloadMac,
  label: 'Baixar pra Mac',
  detail: 'Pra Mac com Apple Silicon. Arquivos locais, IA à sua escolha.',
}

export function heroDownload(platform: ReturnType<typeof landingPlatform>) {
  if (platform === 'linux' || platform === 'windows') {
    const name = platform === 'linux' ? 'Linux' : 'Windows'
    return {
      href: LINKS.desktopBuilds,
      label: `Testar no ${name}`,
      detail: 'Instaladores de teste pra x86-64. Entre no GitHub pra baixar.',
    }
  }
  if (platform === 'mobile') {
    return {
      href: '#demonstracao',
      label: 'Veja o Métis em uso',
      detail: 'O download público é pra computador.',
    }
  }
  return macDownload
}
