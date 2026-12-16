import {photo, type Section} from "../lib/document"
import SectionEyebrow, { WorkshopHeading } from './SectionEyebrow'
// v2
const FILLED = true

const TOP_CATEGORIES = [
  { label: 'Preventivo chiaro', score: 4.9 },
  { label: 'Puntualità',        score: 4.8 },
  { label: 'Qualità del lavoro', score: 4.8 },
]

const REVIEWS = [
  {
    dots: 5,
    quote: "Ho portato la mia Golf per un tagliando completo. Preventivo preciso, nessuna sorpresa in fattura. Tornerò sicuramente.",
    chips: ['Preventivo chiaro', 'Puntualità', 'Qualità del lavoro'],
    author: 'Marco',
    city: 'Chiavari',
  },
  {
    dots: 5,
    quote: "Professionali e puntuali. Hanno diagnosticato un problema che un'altra officina non aveva trovato. Ottimo lavoro.",
    chips: ['Qualità del lavoro', "Cura dell'auto", 'Comunicazione'],
    author: 'Elena',
    city: 'Rapallo',
  },
]

function Star({ filled }: { filled: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill={filled ? '#F5A623' : 'none'} stroke={filled ? '#F5A623' : '#D1D5DB'} strokeWidth="1.5" aria-hidden>
      <path strokeLinejoin="round" d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z" />
    </svg>
  )
}

function ScoreBar({ score }: { score: number }) {
  const pct = (score / 5) * 100
  return (
    <div className="flex-1 h-1 bg-border overflow-hidden">
      <div className="h-full bg-ink transition-all" style={{ width: `${pct}%` }} />
    </div>
  )
}

export default function ReviewsSection({section}:{section?:Section}={}) {
  if(section){
    const cards=section.cards||[],quotes=section.layout.mode==='review-quotes'
    const rated=cards.filter(c=>Number(c.rating)>=1 && Number(c.rating)<=5)
    const average=rated.length?(rated.reduce((sum,c)=>sum+Number(c.rating),0)/rated.length).toLocaleString('it-IT',{maximumFractionDigits:1}):''
    return <section id={section.id} className={'ws-band ws-reviews '+(quotes?'ws-quotes':'ws-cards')} aria-labelledby={section.id+'-heading'}>
      <div><WorkshopHeading section={section}/>{!quotes&&average&&<p className="ws-score"><Star filled/> <strong>{average}</strong> / 5</p>}</div>
      <div className="ws-rail"><div className="ws-review-track" tabIndex={0} role="region" aria-label="Recensioni dei clienti">
        {cards.map((c,i)=><figure key={i}>
          {c.rating&&<div className="ws-stars" aria-label={c.rating+' su 5'}>{Array.from({length:5},(_,j)=><Star key={j} filled={j<Number(c.rating)}/>)}</div>}
          <blockquote>{c.body}</blockquote>
          <figcaption>{c.image?<img loading="lazy" src={photo(c.image)} alt=""/>:<span>{c.initials}</span>}
            <div><strong>{c.title}</strong><small>{c.source}</small></div>
          </figcaption>
        </figure>)}
      </div></div>
    </section>
  }
  return (
    <section className="py-16 lg:py-24 bg-surface" aria-labelledby="reviews-heading">
      <div className="max-w-screen-xl mx-auto px-4 lg:px-8">

        {/* Heading */}
        <div className="mb-12">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="text-accent-ink text-xs font-medium tracking-widest uppercase">Recensioni</SectionEyebrow>
          </div>
          <h2 id="reviews-heading" className="font-display text-4xl lg:text-5xl text-ink">
            Recensioni
          </h2>
        </div>

        {FILLED ? (
          <div className="flex flex-col lg:flex-row gap-16 lg:gap-24">

            {/* Left — overall score + top 3 bars */}
            <div className="lg:w-72 shrink-0">
              <div className="mb-8">
                <p className="font-display text-6xl text-ink leading-none">4,8</p>
                <p className="text-muted text-sm mt-1">su 5 · 12 recensioni</p>
              </div>

              <ul className="flex flex-col gap-4">
                {TOP_CATEGORIES.map((c) => (
                  <li key={c.label} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-ink">{c.label}</span>
                      <span className="text-muted tabular-nums">{c.score.toFixed(1)}</span>
                    </div>
                    <ScoreBar score={c.score} />
                  </li>
                ))}
              </ul>
            </div>

            {/* Right — two review cards */}
            <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-px bg-border">
              {REVIEWS.map((r) => (
                <figure key={r.author} className="bg-bg p-8 flex flex-col gap-6">

                  {/* Stars */}
                  <div className="flex items-center gap-0.5" aria-label={`Voto: ${r.dots} su 5`}>
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} filled={i < r.dots} />
                    ))}
                  </div>

                  {/* Quote */}
                  <blockquote className="text-ink leading-relaxed flex-1">
                    "{r.quote}"
                  </blockquote>

                  {/* Chips */}
                  <div className="flex flex-wrap gap-2">
                    {r.chips.map((chip) => (
                      <span
                        key={chip}
                        className="text-xs text-muted border border-border px-2.5 py-1 leading-none"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>

                  {/* Author */}
                  <figcaption>
                    <p className="text-ink font-medium text-sm">{r.author}</p>
                    <p className="text-muted text-xs">{r.city}</p>
                  </figcaption>

                </figure>
              ))}
            </div>

          </div>
        ) : (
          <p className="text-muted">
            Le recensioni compaiono dopo un lavoro completato.
          </p>
        )}

      </div>
    </section>
  )
}
