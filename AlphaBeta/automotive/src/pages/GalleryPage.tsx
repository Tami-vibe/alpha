import SectionEyebrow from '../components/SectionEyebrow'
import { useState } from 'react'
import { ButtonIcon } from '../components/ServiceSection'
import {photo, type Section} from '../lib/document'
import { galleryPhotos } from '../components/GallerySection'

const INITIAL_COUNT = 6

export default function GalleryPage({section}:{section?:Section}) {
  const [expanded, setExpanded] = useState(false)
  const ALL_PHOTOS=[...galleryPhotos(),...(section?.media||[]).map(m=>({src:photo(m.asset),alt:m.caption,video:m.kind==='video'}))]
  const visible = expanded || import.meta.env.SSR ? ALL_PHOTOS : ALL_PHOTOS.slice(0, INITIAL_COUNT)

  return (
    <>
      <div className="bg-surface border-b border-border">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="text-accent-ink text-xs font-medium tracking-widest uppercase">Foto officina</SectionEyebrow>
          </div>
          <h1 className="font-display text-5xl lg:text-6xl text-ink">Galleria</h1>
          <p className="text-muted mt-4 max-w-xl leading-relaxed">
            Foto dei lavori condivise dai nostri clienti con il loro consenso. Le targhe e i dati personali sono oscurati per garantire la privacy.
          </p>
        </div>
      </div>

      <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-16">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-border">
          {visible.map((p, i) => (
            <figure hidden={import.meta.env.SSR && i>=INITIAL_COUNT || undefined} key={p.src} className="group overflow-hidden bg-border">
              <div className="aspect-[4/3] overflow-hidden">
                {p.video ? <video src={p.src} controls playsInline preload="metadata" aria-label={p.alt||'Video in officina'} className="w-full h-full object-cover"/> : <img
                  src={p.src}
                  alt={p.alt}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  loading={i < INITIAL_COUNT ? 'eager' : 'lazy'}
                />}
              </div>
              <figcaption className="bg-surface px-4 py-3 text-sm text-muted">
                {p.alt}
              </figcaption>
            </figure>
          ))}
        </div>

        {!expanded && ALL_PHOTOS.length>INITIAL_COUNT && (
          <div className="flex justify-center mt-10">
            <button
              data-expand-gallery={import.meta.env.SSR?'':undefined} onClick={() => setExpanded(true)}
              className="flex items-center gap-2 border border-ink text-ink px-8 py-3 text-sm font-medium tracking-widest uppercase hover:bg-ink hover:text-white transition-colors"
            >
              <span>Mostra altre {ALL_PHOTOS.length - INITIAL_COUNT} elementi</span>
              <ButtonIcon fallback="arrow_downward"/>
            </button>
          </div>
        )}
      </div>
    </>
  )
}
