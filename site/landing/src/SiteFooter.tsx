import { LINKS } from './content'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`

export default function SiteFooter({ homeHref }: { homeHref: string }) {
  return (
    <footer className="site-footer">
      <div className="page-width footer-content">
        <a className="wordmark" href={homeHref}><img src={asset('metis-icon.png')} width="36" height="36" alt="" />Métis</a>
        <p>Seu conhecimento, com você.</p>
        <nav aria-label="Rodapé">
          <a href={LINKS.docs}>Documentação</a>
          <a href={LINKS.issues}>Contribua</a>
          <a href={LINKS.privacy}>Privacidade</a>
          <a href={LINKS.credits}>Créditos e licenças</a>
        </nav>
      </div>
    </footer>
  )
}
