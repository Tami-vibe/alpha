import SectionEyebrow from '../components/SectionEyebrow'
import { useRouter } from '../router'
import { SHOP } from '../data/shop'
import { ButtonIcon } from '../components/ServiceSection'

export default function ComuneDetail() {
  const { params, navigate } = useRouter()
  const comune = params.comune ?? 'Milano'

  const isMilano = comune === 'Milano'
  const distance = isMilano ? 'nel cuore della città' : import.meta.env.SSR ? 'nella zona servita' : `a circa ${Math.floor(Math.random() * 8 + 5)} km dall'officina`

  return (
    <>
      <nav className="bg-surface border-b border-border" aria-label="Breadcrumb">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-3">
          <ol className="flex items-center gap-2 text-sm text-muted">
            <li>
              <button data-static-href={import.meta.env.SSR ? './index.html' : undefined} onClick={() => navigate('home')} className="hover:text-accent-ink transition-colors">Home</button>
            </li>
            <li aria-hidden>/</li>
            <li>
              <button data-static-href={import.meta.env.SSR ? './area.html' : undefined} onClick={() => navigate('area')} className="hover:text-accent-ink transition-colors">Area</button>
            </li>
            <li aria-hidden>/</li>
            <li className="text-ink font-medium">{comune}</li>
          </ol>
        </div>
      </nav>

      <div className="bg-surface border-b border-border">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="text-accent-ink text-xs font-medium tracking-widest uppercase">Officina meccanica</SectionEyebrow>
          </div>
          <h1 className="font-display text-5xl lg:text-6xl text-ink">
            AutoRepair<br />a {comune}
          </h1>
        </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-16">
        <div className="max-w-2xl">
          <p className="text-ink text-lg leading-relaxed mb-6">
            AutoRepair è l'officina meccanica multimarca di riferimento per i clienti di <strong>{comune}</strong>. La nostra sede è {distance}: facilmente raggiungibile con mezzi propri o su appuntamento con servizio di raccolta.
          </p>
          <p className="text-muted leading-relaxed mb-6">
            Effettuiamo tagliandi, riparazioni freni, cambio gomme, diagnosi elettronica e tutti i principali interventi meccanici. I clienti di {comune} usufruiscono degli stessi tempi e delle stesse condizioni di qualsiasi altro cliente: preventivo gratuito, approvazione prima dei lavori, garanzia 12 mesi.
          </p>
          <p className="text-muted leading-relaxed mb-10">
            Per prenotare o richiedere un preventivo, contatta l’officina al {SHOP.phoneDisplay}.
          </p>

          <div className="flex flex-col sm:flex-row gap-4">
            <button
              data-static-href={import.meta.env.SSR ? './estimate.html' : undefined} onClick={() => navigate('estimate')}
              className="bg-accent text-on-accent px-8 py-4 text-sm font-medium tracking-widest uppercase hover:bg-accent-hover hover:text-on-accent-hover transition-colors"
            >
              Preventivo gratuito
            </button>
            <a
              href={`tel:${SHOP.phone}`}
              className="border border-ink text-ink px-8 py-4 text-sm font-medium tracking-widest uppercase hover:bg-ink hover:text-white transition-colors text-center"
            >
              {SHOP.phoneDisplay}
            </a>
          </div>
        </div>

        <div className="mt-16 border-t border-border pt-10">
          <h2 className="font-display text-2xl text-ink mb-6">Servizi disponibili da {comune}</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-px bg-border max-w-2xl">
            {[
              'Tagliando', 'Freni', 'Gomme', 'Diagnosi',
              'Revisione', 'Climatizzatore', 'Batteria', 'Cambio Olio',
            ].map((s) => (
              <div key={s} className="bg-surface px-4 py-3 text-sm text-ink flex items-center gap-2">
                <div className="w-1.5 h-1.5 bg-accent shrink-0" aria-hidden />
                {s}
              </div>
            ))}
          </div>
          <button
            data-static-href={import.meta.env.SSR ? './services.html' : undefined} onClick={() => navigate('services')}
            className="mt-4 text-sm text-accent-ink hover:underline underline-offset-2"
          >
            Tutti i servizi <ButtonIcon fallback="arrow_forward"/>
          </button>
        </div>
      </div>

    </>
  )
}
