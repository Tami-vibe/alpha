import SectionEyebrow from '../components/SectionEyebrow'
import { CaretRight, Phone } from '@phosphor-icons/react'
import { COMUNI } from '../data/shop'
import { useRouter } from '../router'
import MapSection from '../components/MapSection'

export default function Area() {
  const { navigate } = useRouter()

  return (
    <>
      <div className="bg-surface border-b border-border">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="text-accent-ink text-xs font-medium tracking-widest uppercase">Zone servite</SectionEyebrow>
          </div>
          <h1 className="font-display text-5xl lg:text-6xl text-ink">Area di intervento</h1>
          <p className="text-muted mt-4 max-w-xl leading-relaxed">
            Serviamo clienti da Milano e da tutti i principali comuni dell'hinterland nord-est. Raccogliamo i veicoli su appuntamento nel raggio di 15 km dall'officina.
          </p>
        </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-16">
        <h2 className="font-display text-2xl text-ink mb-6">Comuni coperti</h2>
        <ul className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-px bg-border" role="list">
          {COMUNI.map((c) => (
            <li key={c}>
              <button
                data-static-href={import.meta.env.SSR ? './comune-'+(COMUNI.indexOf(c)+1)+'.html' : undefined} onClick={() => navigate('comune-detail', { comune: c })}
                className="w-full bg-surface text-left px-5 py-4 text-sm text-ink hover:bg-accent hover:text-on-accent transition-colors group flex justify-between items-center"
              >
                <span>{c}</span>
                <CaretRight
                  size={14}
                  weight="bold"
                  className="opacity-0 group-hover:opacity-100 transition-opacity"
                  aria-hidden
                />
              </button>
            </li>
          ))}
        </ul>

        <div className="mt-12 bg-surface border border-border p-8 max-w-2xl">
          <h2 className="font-display text-xl text-ink mb-3">Non trovi il tuo comune?</h2>
          <p className="text-muted text-sm leading-relaxed mb-4">
            Anche se il tuo comune non è in elenco, contattaci — valutiamo caso per caso. Non rifiutiamo nessun cliente per la distanza senza prima verificare la fattibilità.
          </p>
          <a
            href="tel:+390212345678"
            className="inline-flex items-center gap-2 text-accent-ink text-sm font-medium hover:underline underline-offset-2"
          >
            <Phone size={15} weight="duotone" />
            02 1234 5678
          </a>
        </div>
      </div>

      <MapSection />
    </>
  )
}
