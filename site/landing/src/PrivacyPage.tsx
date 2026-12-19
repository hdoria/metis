import { ArrowLeftIcon } from '@phosphor-icons/react'
import type { ReactNode } from 'react'
import { PRIVACY_CONTACT } from './content'
import SiteFooter from './SiteFooter'

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`
const home = import.meta.env.BASE_URL

export const PRIVACY_UPDATED = '14 de dezembro de 2026'
export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/calendar.calendarlist.readonly',
  'https://www.googleapis.com/auth/calendar.events.readonly',
]
const GOOGLE_USER_DATA_POLICY = 'https://developers.google.com/terms/api-services-user-data-policy'
const GOOGLE_PERMISSIONS = 'https://myaccount.google.com/permissions'

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section className="legal-section" aria-labelledby={id}>
      <h2 id={id}>{title}</h2>
      {children}
    </section>
  )
}

const Mail = () => <a href={`mailto:${PRIVACY_CONTACT}`}>{PRIVACY_CONTACT}</a>

export default function PrivacyPage() {
  return (
    <>
      <a className="skip-link" href="#main">Pular para o conteúdo</a>
      <header className="site-header page-width">
        <a className="wordmark" href={home} aria-label="Métis, início"><img src={asset('metis-icon.png')} alt="" width="38" height="38" />Métis</a>
        <a className="text-link" href={home}><ArrowLeftIcon size={17} aria-hidden="true" />Voltar ao site</a>
      </header>
      <main id="main" className="legal-page page-width">
        <p className="eyebrow">Atualizada em {PRIVACY_UPDATED}</p>
        <h1>Privacidade</h1>
        <p className="legal-intro">O Métis guarda suas notas numa pasta do seu aparelho. No navegador, suas notas ficam no servidor que você escolheu. Eu não hospedo seus acervos, e o app não tem conta de usuário. Esta página lista o que pode sair do seu aparelho, quando isso acontece e pra onde vai.</p>

        <Section id="responsavel" title="Quem responde pelos seus dados">
          <p>O Métis é mantido por mim, Hugo Dória, pessoa física. Sou o controlador dos dados descritos aqui, nos termos da Lei Geral de Proteção de Dados (Lei 13.709/2018).</p>
          <p>Pra qualquer pedido sobre privacidade, escreva pra <Mail />.</p>
        </Section>

        <Section id="no-aparelho" title="O que fica no seu aparelho">
          <ul>
            <li>Suas notas, anexos e o histórico do Git ficam na pasta que você escolheu.</li>
            <li>As configurações ficam em <code>~/.config/io.github.hdoria.metis</code>. Um cache com o caminho, o título, as propriedades e um trecho inicial de cada nota fica em <code>~/.metis/cache</code>.</li>
            <li>Se você salvar no app uma chave de provedor de IA, ela vai pra um arquivo dessa pasta de configurações. No macOS e no Linux, só o seu usuário do sistema consegue ler esse arquivo.</li>
            <li>No celular, o acesso ao GitHub fica no cofre seguro do iPhone ou do Android.</li>
          </ul>
        </Section>

        <Section id="se-voce-ligar" title="O que só sai se você ligar">
          <h3>Relatórios de erro e de uso</h3>
          <p>Vêm desligados. No computador, o app pergunta no primeiro uso se você quer enviar. No celular, você liga nas configurações. Se você aceitar, os relatórios de erro vão pro Sentry e as estatísticas de uso podem ir pro PostHog.</p>
          <p>No computador, os relatórios de erro levam um identificador aleatório criado no seu aparelho, a versão do app, o sistema operacional, a arquitetura e o nome do computador. As estatísticas de uso levam o mesmo identificador, o canal de versão, qual recurso você usou e dados do navegador interno do app, como tamanho de tela e fuso horário. Dois eventos levam o apelido do acervo ou, se você não deu apelido, o nome da pasta.</p>
          <p>O texto das notas não vai junto. Antes do envio, o Métis apaga os caminhos de arquivos que encontra nas mensagens de erro e tira do endereço das janelas o caminho e o título da nota aberta.</p>
          <p>Se você ligar o envio no celular, o app informa se é iOS ou Android, o tipo de aparelho e a versão do app com o número do build. O envio também informa o canal e a origem da instalação, como Google Play ou uma versão de teste. Quando as atualizações pelo app estão ligadas, vai junto a identificação da atualização carregada. O identificador das estatísticas de uso dura até o app reiniciar ou até você desligar o envio.</p>
          <p>Nos relatórios de erro do celular, o app troca a mensagem original por “Mobile application error”, envia o trecho da pilha que indica onde o erro ocorreu e retira o histórico de ações e os anexos. No Android, o envio só cobre erros do JavaScript.</p>
          <p>O serviço que recebe o envio vê o endereço IP de onde ele saiu, como em qualquer conexão. Você desliga os dois em Configurações, na seção Telemetria.</p>

          <h3>Inteligência artificial</h3>
          <p>A IA vem ligada no app. Nada sai do seu aparelho até você escolher um modelo e mandar uma mensagem.</p>
          <p>Com Ollama ou LM Studio, tudo roda no seu computador. Com OpenAI, Anthropic, Google Gemini, OpenRouter ou um endereço que você configurar, o pedido vai direto do seu aparelho pro provedor, com a sua chave. Vão junto a nota aberta, as abas abertas, a lista de notas, um resumo do acervo e as notas que você citar na conversa. A política de privacidade do provedor vale pra esse conteúdo.</p>
          <p>No navegador, quem administra o servidor do acervo escolhe o modelo e guarda a chave. Quando você manda uma mensagem, esse servidor envia a conversa, a nota aberta e as notas que você citou pro provedor. A tela avisa qual provedor recebe esse conteúdo.</p>
          <p>Agentes de terminal, como Claude Code e Codex, rodam com a sua própria conta, dentro da pasta do acervo. Se você ligar as mensagens de commit feitas por IA, as mudanças dos arquivos vão pro modelo escolhido.</p>

          <h3>Sincronização com Git</h3>
          <p>Se você conectar o acervo a um repositório remoto (GitHub, GitLab ou outro), as notas e o histórico vão pra esse servidor, que segue a política dele. Enquanto houver um remoto configurado, o Métis busca mudanças a cada 5 minutos, por padrão (dá pra mudar nas configurações). No celular, a sincronização usa login no GitHub com permissão de leitura e escrita em todos os seus repositórios, inclusive os privados.</p>

          <h3>Ferramentas conectadas por MCP</h3>
          <p>Se você confirmar a conexão, o Métis grava a configuração do servidor MCP nos arquivos do Claude, do Cursor, do Gemini, do OpenCode e em <code>~/.config/mcp</code>, mesmo que a ferramenta não esteja instalada. A partir daí, essas ferramentas leem e editam o seu acervo.</p>
        </Section>

        <Section id="sem-pedir" title="O que sai sem você pedir">
          <p>No Mac, uns segundos depois de abrir, o app verifica se tem atualização. O pedido vai pra metisapp.com.br, que redireciona pro GitHub. Os dois veem o seu IP e o nome e a versão do programa. No canal alpha, o pedido vai direto pra API do GitHub. Você desliga em Configurações, na opção de verificar atualizações automaticamente.</p>
          <p>Ao colar uma imagem da internet, o Métis baixa uma cópia pro acervo, e o site de origem vê o seu IP. Imagens que já estão numa nota como endereço da internet carregam direto do site onde estão.</p>
        </Section>

        <Section id="agenda-google" title="Agenda do Google">
          <p>Você pode conectar sua conta Google pra ver no painel do Métis os eventos de hoje e de amanhã. A conexão só existe se você clicar em Conectar e autorizar na tela do Google.</p>
          <h3>O que o Métis acessa</h3>
          <p>Dois acessos somente leitura:</p>
          <ul>
            <li>a lista das suas agendas (<code>{GOOGLE_SCOPES[0]}</code>);</li>
            <li>os eventos dessas agendas (<code>{GOOGLE_SCOPES[1]}</code>).</li>
          </ul>
          <p>O Métis não cria, altera nem apaga nada na sua agenda.</p>
          <h3>Como usa</h3>
          <p>O Métis lê as agendas marcadas no seu Google Agenda e os eventos entre o começo de hoje e o fim de amanhã. Na tela aparecem só o horário, o título e o nome da agenda. Eventos cancelados e convites que você recusou ficam de fora.</p>
          <h3>Onde guarda</h3>
          <p>A autorização do Google fica no cofre do seu sistema: o Keychain, no Mac, e o Secret Service, no Linux. No Windows, fica num arquivo criptografado pelo sistema dentro da pasta do Métis. Os eventos ficam só na memória do Métis enquanto ele roda e são lidos de novo do Google a cada 10 minutos. Eles não são gravados no acervo nem em arquivo.</p>
          <h3>Com quem compartilha</h3>
          <p>Com ninguém. Os dados da agenda vão do Google direto pro seu computador e não passam por servidor do Métis. Eles não são vendidos, não são usados pra publicidade e não são usados pra criar, melhorar ou treinar modelos de IA. Nenhuma pessoa lê os seus eventos.</p>
          <h3>Como desconectar</h3>
          <p>No painel, clique em Desconectar Google. O Métis apaga a autorização do cofre e revoga o acesso no Google. Você também pode revogar em <a href={GOOGLE_PERMISSIONS}>myaccount.google.com/permissions</a>.</p>
          <p>O uso e a transferência, pelo Métis, de informações recebidas das APIs do Google seguem a <a href={GOOGLE_USER_DATA_POLICY}>Política de Dados do Usuário dos Serviços de API do Google</a>, incluindo os requisitos de Uso Limitado.</p>
          <div className="legal-translation" lang="en">
            <p><strong>Google user data.</strong> When you connect Google Calendar, Métis requests read-only access to your calendar list and to the events on those calendars. It uses them only to show today's and tomorrow's events (time, title and calendar name) in its local panel. The authorization is kept in your operating system's secure storage (on Windows, in a file encrypted by the system), and events are held only in memory while Métis runs, refreshed from Google every 10 minutes. They are never written to disk. Google user data never reaches a Métis server. It is not sold, not shared, not used for advertising and not used to develop, improve or train AI or machine learning models, and no person reads it. You can disconnect in the app, which deletes and revokes the authorization, or at myaccount.google.com/permissions.</p>
            <p>Métis's use and transfer of information received from Google APIs will adhere to the <a href={GOOGLE_USER_DATA_POLICY}>Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
          </div>
        </Section>

        <Section id="site" title="O site metisapp.com.br">
          <p>O site não usa cookies nem ferramenta de análise, e as fontes vêm do próprio domínio. A Vercel, que hospeda o site, registra os acessos (IP, navegador e página pedida) pra operar o serviço.</p>
        </Section>

        <Section id="servicos" title="Serviços que recebem dados">
          <ul>
            <li><strong>Sentry:</strong> relatórios de erro, se você ligar.</li>
            <li><strong>PostHog:</strong> estatísticas de uso, se você ligar.</li>
            <li><strong>Google:</strong> sua agenda, se você conectar.</li>
            <li><strong>Vercel:</strong> hospedagem do site e do endereço de atualizações.</li>
            <li><strong>GitHub:</strong> arquivos de atualização e, se você usar, sincronização.</li>
          </ul>
          <p>Esses serviços podem guardar dados fora do Brasil. Os provedores de IA e de Git que você escolher seguem as políticas deles.</p>
        </Section>

        <Section id="direitos" title="Seus direitos">
          <p>Pela LGPD, você pode pedir confirmação de que trato seus dados, acesso, correção, exclusão, portabilidade e a lista de com quem compartilho. Também pode revogar um consentimento a qualquer momento.</p>
          <p>Como quase tudo fica no seu aparelho, você mesmo apaga ou leva seus dados. Pro que está em serviços de terceiros, escreva pra <Mail />. Se você ligou os relatórios, mande junto o identificador anônimo (o campo <code>anonymous_id</code> do arquivo <code>settings.json</code>). É com ele que encontro os seus envios. Respondo em até 15 dias.</p>
          <p>Relatórios de erro e de uso ficam guardados pelo prazo de retenção de cada serviço. Se você pedir, apago antes.</p>
        </Section>

        <Section id="mudancas" title="Mudanças nesta política">
          <p>Quando esta política mudar, atualizo a data no topo da página.</p>
        </Section>
      </main>
      <SiteFooter homeHref={home} />
    </>
  )
}
