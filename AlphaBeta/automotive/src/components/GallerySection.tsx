import SectionEyebrow from './SectionEyebrow'
import { sectionLayoutProps, sectionHeadingId } from '../lib/sectionLayouts'
import { editorial, generated } from '../lib/document'
import { useState } from 'react'
import { Check } from '@phosphor-icons/react'
import { homeSection, photo, Section } from '../lib/document'
import { HighlightIcon, ButtonIcon } from './ServiceSection'

export const galleryPhotos = () => (homeSection('gallery')?.media ?? []).map(item => ({src: photo(item.asset), alt: item.caption,video:item.kind==='video'}))

const INITIAL_COUNT = 6

interface GallerySectionProps {
  section?:Section; limit?: number
}

export default function GallerySection({ limit,section }: GallerySectionProps) {
  const [expanded, setExpanded] = useState(false)
  const photos=section ? section.media.map(m=>({src:photo(m.asset),alt:m.caption,video:m.kind==='video'})) : galleryPhotos()
  const source = limit ? photos.slice(0, limit) : photos
  const visible = expanded || import.meta.env.SSR ? source : source.slice(0, INITIAL_COUNT)
  const hasMore = source.length > INITIAL_COUNT

  const mosaic=section?.layout.mode==='workshop-mosaic'
  const headingId=sectionHeadingId(section?.id, 'gallery')
  return (
    <section {...(section && sectionLayoutProps(section.id, 'gallery'))} className={mosaic?"ws-gallery":"py-16 lg:py-24 bg-bg"} aria-labelledby={headingId}>
      <div className="max-w-screen-xl mx-auto px-4 lg:px-8">
        <div className="mb-10">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="ab-kicker text-accent-ink text-xs font-medium tracking-widest uppercase">{section?.content.eyebrow||'Galleria'}</SectionEyebrow>
          </div>
          <h2 id={headingId} className="font-display text-4xl lg:text-5xl text-ink">
            {section?.content.title || "L'officina in foto"}
          </h2>
          <p className="text-muted mt-2 text-sm">{section?.content.body || (generated ? 'Immagini illustrative dei servizi.' : 'Foto condivise dai nostri clienti — targhe oscurate per privacy.')}</p>
        </div>

        <div className={mosaic?"ws-mosaic":"grid grid-cols-1 md:grid-cols-3 gap-px bg-border"}>
          {visible.map((p, i) => (
            <figure hidden={import.meta.env.SSR && i>=INITIAL_COUNT || undefined} key={i} className="aspect-[4/3] bg-border overflow-hidden">
              {p.video ? <video src={p.src} controls playsInline preload="metadata" aria-label={p.alt||'Video in officina'} className="w-full h-full object-cover"/> : <img
                src={p.src}
                alt={p.alt}
                className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                loading="lazy"
              />}
              {(editorial||p.video)&&p.alt&& <figcaption>{p.alt}</figcaption>}
            </figure>
          ))}
        </div>

        {mosaic && section.content.highlights && <ul className="ws-highlights">{section.content.highlights.split('·').filter(x=>x.trim()).slice(0,4).map((x,i)=>{
          const iconKey=(section.content.highlightIcons||'').split('·')[i]?.trim()||'auto'
          return <li key={i} data-icon={iconKey}><HighlightIcon icons={section.content.highlightIcons} index={i} fallback={Check}/><span>{x.trim()}</span></li>
        })}</ul>}
        {hasMore && !expanded && (
          <div className="flex justify-center mt-8">
            <button
              data-expand-gallery={import.meta.env.SSR?'':undefined} data-btn-size={section?.content.actionSize} onClick={() => setExpanded(true)}
              className="flex items-center gap-2 border border-ink text-ink px-8 py-3 text-sm font-medium tracking-widest uppercase hover:bg-ink hover:text-white transition-colors"
            >
              <span>{section?.content.action||(mosaic?'Mostra altre foto':'Mostra altri '+(source.length - INITIAL_COUNT)+' elementi')}</span>
              <ButtonIcon name={section?.content.actionIcon} fallback="arrow_downward"/>
            </button>
          </div>
        )}
      </div>
    </section>
  )
}
