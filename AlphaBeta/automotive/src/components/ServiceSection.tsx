import { useRouter } from '../router'
import SectionEyebrow from './SectionEyebrow'
import { site, panorama, premium, routedPages, pageHref } from '../lib/document'
import { ShieldCheck, CalendarBlank, Star } from '@phosphor-icons/react'
import { sectionLayoutProps } from '../lib/sectionLayouts'

import { automotiveIcons, buttonIcons } from '../../../platform/ui/sections.json'

export interface ServiceArtwork { serviceIcon?: string; recommendedIcon?: string }

export function ServiceIllustration({ service, fallback: Icon }: {service: ServiceArtwork; fallback: React.ElementType}) {
  const key = service.serviceIcon || service.recommendedIcon
  const className = "text-white group-hover:text-accent-ink transition-colors"
  if (!key || !Object.prototype.hasOwnProperty.call(automotiveIcons, key)) return <Icon size={20} weight="duotone" aria-hidden="true" className={className} />
  return <svg data-service-icon={key} width="20" height="20" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true" className={className}>
    <path d={automotiveIcons[key as keyof typeof automotiveIcons].path} />
  </svg>
}

export function ButtonIcon({ name, fallback }: { name?: string; fallback: string }) {
  const key = name || fallback
  if (!Object.prototype.hasOwnProperty.call(buttonIcons, key)) return null
  return <svg data-button-icon={key} width="1em" height="1em" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true">
    <path d={buttonIcons[key as keyof typeof buttonIcons].path} />
  </svg>
}

export function HighlightIcon({ icons, index, fallback: Fallback }: { icons?: string; index: number; fallback?: React.ElementType }) {
  const key = (icons || '').split('·')[index]?.trim() || 'auto'
  if (key === 'none') return null
  if (key !== 'auto' && Object.prototype.hasOwnProperty.call(automotiveIcons, key)) {
    return <svg data-highlight-icon={key} className="ab-proof-icon" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true">
      <path d={automotiveIcons[key as keyof typeof automotiveIcons].path} />
    </svg>
  }
  return Fallback ? <Fallback aria-hidden="true" className="ab-proof-icon" /> : null
}

interface ServiceContent {
  instanceId?: string
  id: string
  headingId?: string
  heading: string
  showDescription?: boolean
  angled?: boolean
  highlights?: {highlightTitle:string;partsLabel:string;timeLabel:string;serviceLabel:string}
  subtitle?: string
  arrowGlyph?: string
  eyebrow: string
  items: readonly (ServiceArtwork & { id: string; name: string; short: string; description?:string; icon?: string; symbol?:string; destination?:string; image?: string })[]
  columns?: number
  rows?: number
  icons: Record<string, React.ElementType>
  fallbackIcon: React.ElementType
  info?: { id: string; icon: React.ElementType; name: string; short: string }
  itemAction: string
  compact?: boolean
  onOpen: (id: string) => void
  more?: { label: string; activate: () => void; icon?: string; size?: string }
}

export default function ServiceSection({ instanceId, id, items, headingId = id + "-heading", heading, eyebrow, subtitle, angled, highlights, showDescription, arrowGlyph, columns, rows, icons, fallbackIcon, info, itemAction, onOpen, more, compact }: ServiceContent) {
  const {navigate}=useRouter()
  const InfoIcon = info?.icon
  const binding = instanceId && typeof document !== 'undefined'
    ? document.querySelector<HTMLMetaElement>('meta[name="pandino-services-heading"]') : null
  const editable = binding?.dataset.mode === 'edit'

  return (
    <section data-service-type={(highlights||angled)&&site.theme['font-display'].includes('Outfit')?'outfit':undefined} data-block-id={binding ? instanceId : undefined} {...sectionLayoutProps(id, 'services')} className={compact?"py-0":"py-16 lg:py-24"} aria-labelledby={heading?headingId:undefined}>
      <div className="max-w-screen-xl mx-auto px-4 lg:px-8">
        {(eyebrow||heading||subtitle)&&<div className={(compact?"mb-5":"mb-12")+" ab-service-intro"}>
          {eyebrow&&<div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="ab-kicker text-accent-ink text-xs font-medium tracking-widest uppercase">{eyebrow}</SectionEyebrow>
          </div>}
          {heading&&<h2 id={headingId} data-slot={binding ? 'title' : undefined} contentEditable={editable || undefined} suppressContentEditableWarning className={"font-display text-ink "+(compact?"text-2xl lg:text-3xl":"text-4xl lg:text-5xl")}>
            {binding?.content ?? heading}
          </h2>}
          {subtitle&&<p>{subtitle}</p>}
        </div>}

        <div data-part="items" data-columns={columns || undefined} style={{ "--card-columns": columns, gridTemplateRows: (rows ?? 1) > 1 ? `repeat(${rows}, auto)` : undefined } as React.CSSProperties} className={highlights||angled?"grid":"grid grid-cols-12 gap-px bg-border"}>
          {items.map((s) => {
            const Card=angled || highlights || import.meta.env.SSR || routedPages&&(premium||!document.querySelector('[name=canvas-page]'))?'a':'article'
            const dest=s.destination==='estimate'||s.destination==='services'?s.destination:'service-detail'
            const target=dest==='service-detail'?{id:s.id}:undefined
            const href=import.meta.env.SSR||routedPages?pageHref(dest,target):'#'+dest+(target?'?id='+encodeURIComponent(s.id):'')
            const activate=()=>{if(dest==='service-detail')onOpen(s.id);else navigate(dest)}
            const Icon = icons[s.icon ?? s.id] ?? fallbackIcon
            return (
              <Card href={Card==='a'?href:undefined}
                key={s.id} data-item-id={s.id} data-symbol={s.symbol}
                className="col-span-6 md:col-span-4 lg:col-span-3 bg-surface p-6 lg:p-8 group cursor-pointer hover:bg-accent transition-colors duration-200"
                role={Card==='a'?undefined:"link"} tabIndex={Card==='a'?undefined:0}
                onClick={Card==='a'?(highlights||angled)&&!import.meta.env.SSR&&!routedPages?event=>{if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();activate()}}:undefined:activate}
                onKeyDown={Card==='a'?undefined:event => { if (event.key === 'Enter') activate() }}
              >
                {angled&&s.image&&<img className="ab-service-slice" src={s.image} alt="" loading="lazy" decoding="async"/>}
                <div data-card-art={!angled&&s.image?"photo":"icon"} className={s.image&&panorama?"ab-card-photo":panorama?"ab-card-icon":"w-10 h-10 bg-ink group-hover:bg-white flex items-center justify-center mb-4 transition-colors shrink-0"}>
                  {!angled&&s.image ? <img src={s.image} alt="" className="w-full h-full object-cover" /> : <ServiceIllustration service={s} fallback={Icon} />}
                </div>
                <h3 className="font-display text-base sm:text-xl text-ink group-hover:text-on-accent mb-1 transition-colors">
                  {s.name}
                </h3>
                <p className="text-muted group-hover:text-on-accent text-sm leading-normal transition-colors">
                  {s.short}
                </p>
                {showDescription&&s.description&&<p className="hidden sm:block text-muted text-xs leading-relaxed line-clamp-3">{s.description}</p>}
                <div className="ab-service-action mt-4 flex items-center gap-2 text-xs font-medium tracking-widest uppercase text-accent-ink group-hover:text-on-accent transition-colors">
                  <span>{itemAction}</span>
                  {panorama?<span className="ab-custom-arrow" aria-hidden="true">{arrowGlyph||'↗'}</span>:<ButtonIcon fallback="arrow_forward"/> }
                </div>
              </Card>
            )
          })}

          {info && InfoIcon && (
            <article data-item-id={info.id} className="col-span-6 md:col-span-4 lg:col-span-3 bg-surface p-6 lg:p-8">
              <div data-card-art="icon" className="w-10 h-10 bg-ink flex items-center justify-center mb-4 shrink-0">
                <InfoIcon size={20} weight="duotone" className="text-white" />
              </div>
              <h3 className="font-display text-base sm:text-xl text-ink mb-1">
                {info.name}
              </h3>
              <p className="text-muted text-sm leading-normal">
                {info.short}
              </p>
            </article>
          )}
        </div>

        {highlights&&[highlights.highlightTitle,highlights.partsLabel,highlights.timeLabel,highlights.serviceLabel].some(Boolean)&&
          <div className="ab-service-highlights">
            {highlights.highlightTitle&&<p>{highlights.highlightTitle}</p>}
            {[{Icon:ShieldCheck,text:highlights.partsLabel},{Icon:CalendarBlank,text:highlights.timeLabel},{Icon:Star,text:highlights.serviceLabel}].map(({Icon,text},index)=>
              text&&<div key={index}><Icon size={29} aria-hidden="true"/><span>{text}</span></div>)}
          </div>}
        {more && (
          <div className="mt-8 text-center">
            <button
              data-static-href={import.meta.env.SSR ? './services.html' : undefined} onClick={more.activate}
              data-btn-size={more.size}
              className="ab-service-more cd-secondary border border-ink text-ink inline-flex items-center justify-center gap-2 px-8 py-4 text-sm font-medium tracking-widest uppercase hover:bg-ink hover:text-white transition-colors"
            >
              {more.label} <ButtonIcon name={more.icon} fallback="arrow_forward" />
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
