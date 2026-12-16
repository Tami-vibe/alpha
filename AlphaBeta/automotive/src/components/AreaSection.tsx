import SectionEyebrow from './SectionEyebrow'
import { CaretRight } from '@phosphor-icons/react'
import { COMUNI, SHOP } from '../data/shop'
import { useRouter } from '../router'

export default function AreaSection() {
  const { navigate } = useRouter()

  return (
    <section className="py-16 lg:py-24 bg-surface" aria-labelledby="area-heading">
      <div className="max-w-screen-xl mx-auto px-4 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-24 items-start">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <SectionEyebrow field="areaEyebrow" className="text-accent-ink text-xs font-medium tracking-widest uppercase">Area di intervento</SectionEyebrow>
            </div>
            <h2 id="area-heading" className="font-display text-4xl lg:text-5xl text-ink mb-4">
              Serviamo {SHOP.city}<br />e i comuni vicini.
            </h2>
            <p className="text-muted leading-relaxed mb-6">
              La nostra officina è facilmente raggiungibile da {SHOP.city} e dai principali comuni della provincia. Raccogliamo veicoli su appuntamento nel raggio di 15 km.
            </p>
            <button
              data-static-href={import.meta.env.SSR ? './area.html' : undefined} onClick={() => navigate('area')}
              className="border border-ink text-ink px-8 py-4 text-sm font-medium tracking-widest uppercase hover:bg-ink hover:text-white transition-colors"
            >
              Vedi tutti i comuni
            </button>
          </div>

          <div>
            <ul className="grid grid-cols-2 gap-px bg-border" role="list">
              {COMUNI.slice(0, 12).map((c) => (
                <li key={c}>
                  <button
                    data-static-href={import.meta.env.SSR ? './comune-'+(COMUNI.indexOf(c)+1)+'.html' : undefined} onClick={() => navigate('comune-detail', { comune: c })}
                    className="w-full bg-bg text-left px-4 py-3.5 text-sm text-ink hover:bg-accent hover:text-on-accent transition-colors flex items-center justify-between group"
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
          </div>
        </div>
      </div>
    </section>
  )
}
