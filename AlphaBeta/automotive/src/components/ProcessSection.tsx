import SectionEyebrow, { WorkshopHeading } from './SectionEyebrow'
import { sectionLayoutProps, sectionHeadingId } from '../lib/sectionLayouts'
import { photo, type Section } from "../lib/document"

export default function ProcessSection({section}: {section?:Section}) {
  const steps = section?.items?.map((item,i)=>({...item,n:String(i+1).padStart(2,'0')})) ?? [
    {
      n: '01',
      title: 'Fotografa la tua auto',
      body: "Scatta una foto al veicolo — una spia accesa, un rumore strano, un danno visibile. Nessuna competenza tecnica richiesta.",
    },
    {
      n: '02',
      title: 'Descrivi il problema',
      body: "Indica il modello della tua auto e descrivi il problema nel modulo di preventivo.",
    },
    {
      n: '03',
      title: "L'officina conferma",
      body: "Approvi il preventivo, fissiamo la data. Nessun lavoro inizia senza il tuo consenso scritto. Ti aggiorniamo ad ogni passaggio.",
    },
  ]

  const headingId=sectionHeadingId(section?.id, 'process')
  if(section?.layout.mode==='photo-steps')return <section id={section.id} className="ws-band ws-process" aria-labelledby={section.id+'-heading'}>
    <WorkshopHeading section={section}/>
    <ol data-shape={section.content.stepShape} data-size={section.content.stepSize}>{steps.map((step,i)=>{
      const media=section.media[i]
      return <li key={i} style={{'--step-delay':(i*.65)+'s','--step-cycle':(steps.length*.65)+'s'} as import('react').CSSProperties}>
        <div className="ws-step-art">{media&&<img src={photo(media.asset)} alt={media.caption} loading="lazy"/>}<span>{step.n}</span></div>
        <h3>{step.title}</h3><p>{step.body}</p>
      </li>
    })}</ol>
  </section>
  return (
    <section {...(section && sectionLayoutProps(section.id, 'process'))} className="bg-ink py-16 lg:py-24" aria-labelledby={headingId}>
      <div className="max-w-screen-xl mx-auto px-4 lg:px-8">
        <div className="mb-12">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="ab-kicker text-accent-ink text-xs font-medium tracking-widest uppercase">{section?.content.eyebrow || 'Come funziona'}</SectionEyebrow>
          </div>
          <h2 id={headingId} className="font-display text-4xl lg:text-5xl text-white">
            {section?.content.title || <>Tre passi,<br />zero stress.</>}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-px bg-white/10">
          {steps.map((s, i) => (
            <div key={i} className="bg-ink p-8 lg:p-10 relative">
              <span className="font-display text-7xl text-white/10 leading-none select-none absolute top-6 right-6">
                {s.n}
              </span>
              <div className="relative z-10">
                <div className="w-12 h-12 border border-accent flex items-center justify-center mb-6">
                  <span className="font-display text-accent-ink text-xl">{s.n}</span>
                </div>
                <h3 className="font-display text-2xl text-white mb-3">{s.title}</h3>
                <p className="text-white/60 leading-relaxed text-sm">{s.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
