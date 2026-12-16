import SectionEyebrow from '../components/SectionEyebrow'
import { ChatText } from '@phosphor-icons/react'
import { SHOP } from '../data/shop'

export default function ReviewsPage() {
  return (
    <>
      <div className="bg-surface border-b border-border">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="text-accent-ink text-xs font-medium tracking-widest uppercase">Cosa dicono i clienti</SectionEyebrow>
          </div>
          <h1 className="font-display text-5xl lg:text-6xl text-ink">Recensioni</h1>
        </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-16 lg:py-24">
        <div className="max-w-2xl mx-auto text-center">
          <div className="w-20 h-20 border-2 border-border flex items-center justify-center mx-auto mb-8 text-muted">
            <ChatText size={34} weight="duotone" />
          </div>

          <h2 className="font-display text-3xl text-ink mb-4">Le recensioni sono su Google</h2>
          <p className="text-muted leading-relaxed mb-3">
            Non mostriamo medie costruite internamente né stelle senza fonte verificabile. Le recensioni dei nostri clienti sono pubbliche su Google Business Profile, dove potete leggerle integralmente e lasciarne una.
          </p>
          <p className="text-muted leading-relaxed mb-10">
            Questa scelta protegge voi: sapete sempre che state leggendo opinioni reali, non moderate da noi.
          </p>

          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <a
              href={SHOP.gbpUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-accent text-on-accent px-10 py-4 text-sm font-medium tracking-widest uppercase hover:bg-accent-hover hover:text-on-accent-hover transition-colors"
            >
              Leggi le recensioni
            </a>
            <a
              href={SHOP.gbpUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="border border-ink text-ink px-10 py-4 text-sm font-medium tracking-widest uppercase hover:bg-ink hover:text-white transition-colors"
            >
              Lascia una recensione
            </a>
          </div>
          <p className="text-xs text-muted mt-4">Si apre Google Business Profile in una nuova scheda</p>
        </div>
      </div>
    </>
  )
}
