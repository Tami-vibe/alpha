import SectionEyebrow from '../components/SectionEyebrow'
import {useRouter} from '../router'
import { useEffect, useState } from 'react'
import { SHOP } from '../data/shop'

export default function Legal({language='it'}:{language?:'it'|'en'}) {
  const [lang, setLang] = useState<'it' | 'en'>(language)

  const {params}=useRouter()
  useEffect(()=>{
    if(params.topic!=='privacy'&&params.topic!=='cookies')return
    setLang('it')
    const timer=setTimeout(()=>document.getElementById(params.topic)?.scrollIntoView(),0)
    return ()=>clearTimeout(timer)
  },[params])
  return (
    <>
      <div className="bg-surface border-b border-border">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="text-accent-ink text-xs font-medium tracking-widest uppercase">Informativa legale</SectionEyebrow>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <h1 className="font-display text-5xl lg:text-6xl text-ink">
              {lang === 'it' ? 'Note legali' : 'Legal Notice'}
            </h1>
            <div className="flex border border-border">
              <button
                data-static-href={import.meta.env.SSR ? './legal.html' : undefined} onClick={() => setLang('it')}
                className={`px-5 py-2.5 text-sm font-medium tracking-wider transition-colors ${lang === 'it' ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}
              >
                Italiano
              </button>
              <button
                data-static-href={import.meta.env.SSR ? './legal-en.html' : undefined} onClick={() => setLang('en')}
                className={`px-5 py-2.5 text-sm font-medium tracking-wider transition-colors ${lang === 'en' ? 'bg-ink text-white' : 'text-muted hover:text-ink'}`}
              >
                English
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-16">
        <div className="max-w-3xl prose-sm text-muted leading-relaxed space-y-10">
          {lang === 'it' ? <ItalianContent /> : <EnglishContent />}
        </div>
      </div>
    </>
  )
}

function ItalianContent() {
  const now = new Date().toLocaleDateString('it-IT', { year: 'numeric', month: 'long', day: 'numeric' })

  return (
    <>
      <section>
        <h2 className="font-display text-2xl text-ink mb-3">Titolare del trattamento</h2>
        <p>
          <strong className="text-ink">{SHOP.legalName || SHOP.name || '—'}</strong><br />
          {SHOP.address}, {SHOP.cap} {SHOP.city} ({SHOP.province})<br />
          P.IVA: {SHOP.piva}<br />
          Email: <a href={`mailto:${SHOP.email}`} className="text-accent-ink">{SHOP.email}</a>
        </p>
      </section>

      <section id="privacy">
        <h2 className="font-display text-2xl text-ink mb-3">Informativa sulla privacy (GDPR)</h2>
        <p>
          Ai sensi del Regolamento (UE) 2016/679 (GDPR) e del D.Lgs. 196/2003 come modificato dal D.Lgs. 101/2018, il titolare del trattamento è {SHOP.legalName || SHOP.name || '—'}.
        </p>
        <h3 className="font-medium text-ink mt-4 mb-2">Dati raccolti</h3>
        <p>
          Raccogliamo i dati personali (nome, telefono, email, dati del veicolo) esclusivamente quando l'utente li fornisce volontariamente tramite i moduli di contatto o preventivo. Non effettuiamo profilazione.
        </p>
        <h3 className="font-medium text-ink mt-4 mb-2">Finalità e base giuridica</h3>
        <p>
          I dati sono trattati per: (a) rispondere alle richieste di preventivo e informazioni (base giuridica: esecuzione di misure precontrattuali, art. 6(1)(b) GDPR); (b) adempiere obblighi di legge (art. 6(1)(c) GDPR).
        </p>
        <h3 className="font-medium text-ink mt-4 mb-2">Conservazione</h3>
        <p>
          I dati sono conservati per il tempo strettamente necessario alle finalità indicate, e comunque non oltre 10 anni per gli obblighi fiscali e contabili.
        </p>
        <h3 className="font-medium text-ink mt-4 mb-2">Diritti dell'interessato</h3>
        <p>
          Avete diritto di accedere ai vostri dati, rettificarli, cancellarli, limitarne il trattamento, portarli e opporvi al trattamento. Potete esercitare tali diritti scrivendo a{' '}
          <a href={`mailto:${SHOP.email}`} className="text-accent-ink">{SHOP.email}</a>.
          Avete altresì diritto di proporre reclamo al Garante per la protezione dei dati personali (www.gpdp.it).
        </p>
      </section>

      <section id="cookies">
        <h2 className="font-display text-2xl text-ink mb-3">Cookie</h2>
        <p>
          Questo sito utilizza esclusivamente cookie tecnici necessari al funzionamento (sessione, preferenze cookie). Non vengono installati cookie di profilazione o di tracciamento di terze parti. Non viene utilizzato Google Analytics né alcun altro sistema di analisi comportamentale.
        </p>
      </section>

      <section>
        <h2 className="font-display text-2xl text-ink mb-3">Limitazione di responsabilità</h2>
        <p>
          Le informazioni contenute in questo sito hanno carattere puramente indicativo. I prezzi e i tempi di intervento sono soggetti a conferma in sede di preventivo scritto. {SHOP.legalName || SHOP.name || '—'} non risponde di eventuali imprecisioni o errori presenti nelle pagine.
        </p>
      </section>

      <p className="text-xs text-muted/60">Ultimo aggiornamento: {now}</p>
    </>
  )
}

function EnglishContent() {
  return (
    <>
      <section>
        <h2 className="font-display text-2xl text-ink mb-3">Data Controller</h2>
        <p>
          <strong className="text-ink">{SHOP.legalName || SHOP.name || '—'}</strong><br />
          {SHOP.address}, {SHOP.cap} {SHOP.city} ({SHOP.province}) — Italy<br />
          VAT: {SHOP.piva}<br />
          Email: <a href={`mailto:${SHOP.email}`} className="text-accent-ink">{SHOP.email}</a>
        </p>
      </section>

      <section>
        <h2 className="font-display text-2xl text-ink mb-3">Privacy Policy (GDPR)</h2>
        <p>
          Pursuant to Regulation (EU) 2016/679 (GDPR) and Italian Legislative Decree 196/2003 as amended by D.Lgs. 101/2018, the data controller is {SHOP.legalName || SHOP.name || '—'}.
        </p>
        <h3 className="font-medium text-ink mt-4 mb-2">Data collected</h3>
        <p>
          We collect personal data (name, phone, email, vehicle details) only when voluntarily provided through our contact and estimate forms. We do not perform profiling.
        </p>
        <h3 className="font-medium text-ink mt-4 mb-2">Purposes and legal basis</h3>
        <p>
          Data is processed to: (a) respond to estimate and information requests (legal basis: pre-contractual measures, Art. 6(1)(b) GDPR); (b) comply with legal obligations (Art. 6(1)(c) GDPR).
        </p>
        <h3 className="font-medium text-ink mt-4 mb-2">Retention</h3>
        <p>
          Data is retained for the time strictly necessary for the stated purposes, and in any event no longer than 10 years for fiscal and accounting obligations.
        </p>
        <h3 className="font-medium text-ink mt-4 mb-2">Your rights</h3>
        <p>
          You have the right to access, rectify, delete, restrict processing, port, and object to processing of your personal data. Exercise your rights by writing to{' '}
          <a href={`mailto:${SHOP.email}`} className="text-accent-ink">{SHOP.email}</a>.
          You also have the right to lodge a complaint with the Italian data protection authority (www.gpdp.it) or any EU supervisory authority.
        </p>
      </section>

      <section>
        <h2 className="font-display text-2xl text-ink mb-3">Cookies</h2>
        <p>
          This website uses only strictly necessary technical cookies (session, cookie preferences). No profiling or third-party tracking cookies are installed. We do not use Google Analytics or any other behavioral analytics system.
        </p>
      </section>

      <section>
        <h2 className="font-display text-2xl text-ink mb-3">Disclaimer</h2>
        <p>
          Information on this website is for general guidance only. Prices and turnaround times are subject to written estimate confirmation. {SHOP.legalName || SHOP.name || '—'} is not liable for any inaccuracies or errors on these pages.
        </p>
      </section>
    </>
  )
}
