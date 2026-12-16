import SectionEyebrow, { WorkshopHeading } from './SectionEyebrow'
import { sectionLayoutProps, sectionHeadingId } from '../lib/sectionLayouts'
import { useState } from 'react'
import { Plus, Minus } from '@phosphor-icons/react'
import { FAQ_ITEMS } from '../data/shop'

interface FAQAccordionProps {
  section?: import('../lib/document').Section
  limit?: number
}

export default function FAQAccordion({ limit, section }: FAQAccordionProps) {
  const [open, setOpen] = useState<number | null>(null)
  const source = section?.items?.map(item=>({q:item.title,a:item.body})) ?? FAQ_ITEMS
  const items = limit ? source.slice(0, limit) : source

  const headingId=sectionHeadingId(section?.id, 'faq')
  if(section && (section.layout.mode==='concern-list'||section.id==='service-detail-faq'))return <section id={section.id} className="ws-band ws-concerns" aria-labelledby={section.id+'-heading'}>
    <WorkshopHeading section={section}/>
    <div>{items.map((item,i)=><details key={i}>
      <summary>{item.q}{section.content.concernIcon!=='hidden'&&<Plus className="ws-toggle" aria-hidden/>}</summary>
      <p>{item.a}</p>
    </details>)}</div>
  </section>
  return (
    <section {...(section && sectionLayoutProps(section.id, 'faq'))} className="py-16 lg:py-24 bg-bg" aria-labelledby={headingId}>
      <div className="max-w-screen-xl mx-auto px-4 lg:px-8">
        <div className="flex flex-col lg:flex-row lg:gap-24">

          {/* Left column — sticky label + heading */}
          <div className="lg:w-80 xl:w-96 shrink-0 mb-10 lg:mb-0">
            <div className="lg:sticky lg:top-28">
              <div className="flex items-center gap-3 mb-4">
                <SectionEyebrow className="ab-kicker text-accent-ink text-xs font-medium tracking-widest uppercase">{section?.content.eyebrow||'FAQ'}</SectionEyebrow>
              </div>
              <h2 id={headingId} className="font-display text-4xl lg:text-5xl text-ink">
                {section?.content.title || 'Domande frequenti'}
              </h2>
            </div>
          </div>

          {/* Right column — accordion fills remaining width */}
          <div className="flex-1 min-w-0">
            <dl className="border-t border-border">
              {items.map((item, i) => (
                <div key={i} className="border-b border-border">
                  <dt>
                    <button
                      onClick={() => setOpen(open === i ? null : i)}
                      className="w-full flex items-center justify-between py-6 text-left gap-6 group"
                      aria-expanded={open === i}
                    >
                      <span className="text-ink font-medium leading-snug group-hover:text-accent-ink transition-colors">
                        {item.q}
                      </span>
                      <span
                        className="shrink-0 w-6 h-6 border border-border flex items-center justify-center text-muted group-hover:border-accent group-hover:text-accent-ink transition-colors"
                        aria-hidden
                      >
                        {open === i
                          ? <Minus size={12} weight="bold" />
                          : <Plus size={12} weight="bold" />
                        }
                      </span>
                    </button>
                  </dt>
                  {(open === i || import.meta.env.SSR) && (
                    <dd hidden={import.meta.env.SSR || undefined} className="pb-6 text-muted leading-relaxed text-sm max-w-2xl">
                      {item.a}
                    </dd>
                  )}
                </div>
              ))}
            </dl>
          </div>

        </div>
      </div>
    </section>
  )
}
