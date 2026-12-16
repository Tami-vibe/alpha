import { useState, useEffect, useCallback, useRef } from 'react'
import {automotiveIcons} from '../../../platform/ui/sections.json'
import { site, inspectionDesign, generated, type Section } from '../lib/document'
import { openDot } from '../data/shop'
import { sectionLayoutProps } from '../lib/sectionLayouts'
import { ButtonIcon } from './ServiceSection'

const INTERVAL = 6000

interface HeroContent {
  design?:Section['content']
  facts?:string[][]
  video?:string
  id: string
  slides: readonly { id?: string; img: string; sub: string }[]
  eyebrow: string
  title: React.ReactNode
  review?: { label: string; actionLabel: string; activate: () => void }
}

export default function HeroSection({ id, slides, eyebrow, title, review, video, facts, design }: HeroContent) {
  const [current, setCurrent] = useState(0)
  const [progress, setProgress] = useState(0)
  const [captionVisible, setCaptionVisible] = useState(true)
  const rafRef = useRef<number>(0)
  const startRef = useRef<number>(0)

  const goTo = useCallback((idx: number) => {
    setCaptionVisible(false)
    setTimeout(() => {
      setCurrent(idx)
      setProgress(0)
      startRef.current = performance.now()
      setCaptionVisible(true)
    }, 300)
  }, [])

  useEffect(() => {
    if (video || slides.length < 2) return
    startRef.current = performance.now()
    const tick = (now: number) => {
      const elapsed = now - startRef.current
      const pct = Math.min(elapsed / INTERVAL, 1)
      setProgress(pct)
      if (pct < 1) {
        rafRef.current = requestAnimationFrame(tick)
      } else {
        setCurrent(c => {
          const next = (c + 1) % slides.length
          setTimeout(() => goTo(next), 0)
          return c
        })
      }
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafRef.current)
  }, [current, goTo, slides.length, video])

  const lead=design?.heroLead||'eyebrow'
  const iconKeys=design?[design.companyIcon,design.addressIcon,design.phoneIcon,design.hoursIcon]:[]
  const defaults=['building','pin','phone','clock']
  const contact=design?.factLayout==='contact'&&design.factSource!=='reasons'
  if (!slides.length) return null

  return (
    <section
      className={'relative w-full bg-ink overflow-hidden'+(facts?' ab-chiavari-hero':'')}
      style={{ height: 'var(--ab-hero-height)' }}
      data-inspection-hero={inspectionDesign||undefined} data-inspection-type={inspectionDesign&&site.theme['font-display'].includes('Outfit')||undefined} data-company-position={design&&facts?(design.companyPosition||'bottom'):undefined} {...sectionLayoutProps(id, 'hero')} aria-label="Hero"
    >
      {/* Slides with Ken Burns */}
      {video && <video className="ab-hero-video" aria-label="Video di sfondo dell’officina" src={video} poster={slides[0].img} preload="none" playsInline controls/>}
      {!video && slides.map((s, i) => (
        <div
          key={s.id || s.img}
          data-caption={import.meta.env.SSR?s.sub:undefined} data-part="slide" data-item-id={s.id || s.img}
          className="absolute inset-0"
          style={{ opacity: i === current ? 1 : 0, transition: 'opacity 700ms ease' }}
          aria-hidden
        >
          <div
            className="absolute inset-0 bg-center bg-cover"
            style={{
              backgroundImage: `url(${s.img})`,
              animation: i === current && (!inspectionDesign||slides.length>1) ? 'kenBurns 7s ease-out forwards' : 'none',
            }}
          />
        </div>
      ))}

      {/* Scrim — 45% black, left panel on desktop, full on mobile */}
      <div
        data-part="scrim" className="absolute inset-0 hidden lg:block"
        style={{ background: 'linear-gradient(to right, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.45) 62%, rgba(0,0,0,0) 100%)' }}
        aria-hidden
      />
      <div className="absolute inset-0 bg-black/45 lg:hidden" aria-hidden />

      {/* Rating chip — top right, filled variant only */}
      {review && !design && (
        <button
          data-static-href={import.meta.env.SSR ? '#reviews-heading' : undefined} onClick={review.activate}
          aria-label={review.actionLabel}
          className="absolute top-5 right-5 z-20 flex items-center gap-2 bg-white/12 backdrop-blur-sm border border-white/25 text-white hover:bg-white/22 transition-colors cursor-pointer"
          style={{ height: 56, padding: '0 24px', fontSize: 18, fontWeight: 500 }}
        >
          <span style={{ color: '#F5A623' }}>★</span>
          <span>{review.label}</span>
        </button>
      )}

      {/* Type block */}
      <div
        data-part="hero-content" className="relative z-10 flex flex-col justify-end w-full max-w-screen-xl mx-auto px-4 lg:px-8 pb-14 lg:pb-20"
        style={{ height: '100%' }}
      >
        <div data-part="hero-copy" className="max-w-2xl">

          {/* Kicker */}
          {design ? (lead==='eyebrow'&&eyebrow ? <span className="cd-eyebrow cd-hero-eyebrow" data-eyebrow-field="eyebrow">{eyebrow}</span> :
            lead==='reviews'&&review ? <button type="button" className="cd-review" onClick={review.activate} data-static-href={import.meta.env.SSR?'#reviews-heading':undefined}>
              <span aria-hidden="true">★</span> {design.rating||review.label}</button> : null) : <div
            data-part="eyebrow" className="flex items-center gap-3 mb-5 transition-opacity duration-500"
            style={{ opacity: captionVisible ? 1 : 0 }}
          >
            <div className="w-8 h-px bg-white/60" aria-hidden />
            <span
              className="text-white font-medium uppercase"
              style={{ fontSize: 18, letterSpacing: '0.08em' }}
            >
              {eyebrow}
            </span>
          </div>}

          {/* H1 */}
          <h1
            className="font-display text-white leading-[1.05] mb-5"
            style={{ fontSize: generated ? 'var(--ab-hero-title)' : 'clamp(64px, 5vw, 72px)', overflowWrap:'anywhere', fontWeight: 900 }}
          >
            {title}
          </h1>

          {/* Beat line */}
          <p
            className="text-white font-display transition-opacity duration-500"
            style={{ fontSize: inspectionDesign?undefined:28, opacity: captionVisible ? 1 : 0 }}
          >
            {slides[current]?.sub}
          </p>

          {design&&design.heroButtons!=='none'&&<div className="cd-hero-actions">
            <a className="cd-primary" data-btn-size={design.actionSize} href={'#'+(design.target||'estimate')}>{design.action||'Preventivo'}<ButtonIcon name={design.actionIcon} fallback={inspectionDesign?'arrow_forward':'none'}/></a>
            {design.heroButtons==='two'&&<a className="cd-secondary" data-btn-size={design.secondarySize} href={'#'+(design.secondaryTarget||'services')}>{design.secondary||'Scopri i servizi'}<ButtonIcon name={design.secondaryIcon} fallback="none"/></a>}
          </div>}
        </div>

        {/* Progress bar */}
        {!video && (!inspectionDesign||slides.length>1) && <div className="flex items-center gap-2 mt-10" role="tablist" aria-label="Slide">
          {slides.map((_, i) => (
            <button
              key={i}
              role="tab"
              aria-selected={i === current}
              aria-label={`Slide ${i + 1}`}
              onClick={() => goTo(i)}
              className="relative h-0.5 bg-white/25 overflow-hidden transition-all duration-300"
              style={{ width: i === current ? 48 : 16 }}
            >
              {i === current && (
                <span
                  className="absolute inset-y-0 left-0 bg-white"
                  style={{ width: `${progress * 100}%`, transition: 'width 100ms linear' }}
                />
              )}
              {i < current && <span className="absolute inset-0 bg-white/60" />}
            </button>
          ))}
        </div>}
      </div>

      {facts&&<dl className="ab-chiavari-facts" data-fact-layout={design?.factLayout||'classic'} data-fact-source={design?.factSource||'company'}
        style={{'--fact-count':facts.length} as React.CSSProperties}
        aria-label={design?.factHeading||(design?.factSource==='reasons'?'Perché sceglierci':'In officina')}>{facts.map(([label,value,reasonIcon],i)=>{
        const index=contact?i+1:i
        const selected=reasonIcon||iconKeys[index],key=selected&&selected!=='auto'?selected:reasonIcon?'clipboardtext':defaults[index]
        const icon=automotiveIcons[key as keyof typeof automotiveIcons]
        return <div key={i}><dt>{design&&icon&&<svg data-fact-icon={key} width="22" height="22" viewBox="0 0 256 256" aria-hidden="true" fill="currentColor"><path d={icon.path}/></svg>}<span>{label}</span></dt><dd>{label==='Orari'&&!reasonIcon&&openDot()}{value}</dd></div>
      })}</dl>}
      <style>{`
        @keyframes kenBurns {
          from { transform: scale(1.05); }
          to   { transform: scale(1); }
        }
      `}</style>
    </section>
  )
}
