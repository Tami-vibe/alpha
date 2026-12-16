import { useRef, useState } from 'react'
import { inspectionDesign, globalDesign, chiavari, editorial, generated, studio, panorama, hours, pageHref, site } from '../lib/document'
import clip from '../assets/brake-disc.mp4'
import meter from '../assets/workshop-meter.mp4'
import headlight from '../assets/headlight.mp4'
import HeroSection from './HeroSection'
import { ButtonIcon } from './ServiceSection'
import { Section, photo } from '../lib/document'

export function Feature({section}:{section:Section}){
  const [selection,choose]=useState(0)
  const video=useRef<HTMLVideoElement>(null)
  const [playing,setPlaying]=useState(false)
  const [unavailable,setUnavailable]=useState(false)
  const cinematic=['immersive','spotlight','marketing'].includes(section.layout.mode)
  const c=section.content, images=section.media
  const carry=section.layout.details==='carry'
  const marketing=section.layout.mode==='marketing'
  const review=c.heroLead==='reviews'||(!c.heroLead&&!!c.rating)
  const signature=panorama&&marketing
  const count=section.style?.heroButtons
  const actions=<>{count!=='none'&&c.action&&<a className="ab-cta" data-btn-size={c.actionSize} href={pageHref(c.target||'estimate')}><span data-copy-action>{c.action}</span><ButtonIcon name={c.actionIcon} fallback="arrow_outward"/></a>}
    {count!=='none'&&count!=='one'&&(count==='two' || carry || marketing || editorial && section.layout.mode === 'split')&&c.secondary&&<a className="ab-secondary" data-btn-size={c.secondarySize} href={pageHref(c.secondaryTarget||(c.target==='services'?'estimate':'services'))}>{c.secondary}<ButtonIcon name={c.secondaryIcon} fallback="arrow_outward"/></a>}</>
  const facts=[['Azienda',hours.name],['Dove',c.info||hours.city],['Telefono',hours.phoneDisplay],['Orari',hours.openingHours?.replace(/<br\s*\/?\s*>/gi,'\n')]].filter(([,v])=>v)
  const source=c.clip==='workshop-meter'?meter:c.clip==='headlight'?headlight:site.uploads?.[c.clip||'']||clip
  const many=c.presentation==='slideshow'&&images.length>1
  const current=many?selection%images.length:0
  return <section id={section.id} data-section={section.type} data-layout={section.layout.mode} className={'ab-feature ab-'+section.layout.mode+(marketing?' ab-immersive':'')+' ab-eyebrow-'+(c.eyebrowStyle||'plain')+(!images.length?' ab-no-photo':'')}>
    <div className="ab-feature-copy">
      {review ? c.rating&&<p className="ab-rating">{!panorama && '★ '}{c.rating}</p> : c.eyebrow&&<p className="ab-kicker">{c.eyebrow}</p>}
      <h1>{c.title}</h1><p>{c.body}</p>
      {signature?<div className="ab-hero-actions">{actions}</div>:actions}
      {carry&&!marketing&&[c.trust,c.info,c.partners].filter(Boolean).map((value,i)=><p key={i}>{value}</p>)}
    </div>
    {signature ? c.companyDetails!=='hidden' && facts.length>0 && <div className="ab-hero-facts">{facts.map(([label,value])=><div className="ab-fact" key={label}><span>{label}</span><p>{value}</p></div>)}</div> : marketing&&(c.trust||c.info||c.partners)&&<div className="ab-hero-facts">{[c.trust,c.info,c.partners].filter(Boolean).map((v,i)=><p key={i}>{v}</p>)}</div>}
    {images.length>0&&<div className="ab-feature-art">
      {c.presentation==='video'?<video ref={video} onPlaying={()=>setPlaying(true)} onPause={()=>setPlaying(false)} onEnded={()=>setPlaying(false)} onError={()=>setUnavailable(true)} src={source} controls playsInline preload="none" poster={photo(images[0].asset)} aria-label="Video illustrativo di officina"/>:
        <img data-part="slide" src={photo(images[current].asset)} alt={images[current].caption} fetchPriority="high"/>}
      {cinematic&&c.presentation==='video'&&<button type="button" className="ab-video-switch" disabled={unavailable} onClick={()=>{
        if(!video.current)return
        if(playing)video.current.pause()
        else video.current.play().catch(()=>setPlaying(false))
      }}>{unavailable?'Video non disponibile':playing?'Ⅱ  Pausa video':'▷  Riproduci video'}</button>}
      {many&&<div className="ab-photo-controls">
        <button aria-label="Foto precedente" onClick={()=>choose((current+images.length-1)%images.length)}><ButtonIcon fallback="arrow_forward"/></button>
        <span aria-live="polite">{current+1} / {images.length}</span>
        <button aria-label="Foto successiva" onClick={()=>choose((current+1)%images.length)}><ButtonIcon fallback="arrow_forward"/></button>
      </div>}
    </div>}
  </section>
}
export default function Hero({section: hero}: {section:Section}) {
  if(studio) return <Feature section={hero}/>
  const lines = hero.content.title!.split('\n')
  const slides = (hero.content.presentation==='image'?hero.media.slice(0,1):hero.media).map(({id, asset, caption}) => ({ id, img: photo(asset), sub: caption }))
  const opening=hours.openingHours||(hours.hours||[]).map(h=>h.day+' '+(h.closed?'Chiuso':h.open+'–'+h.close)).join('\n')
  const reasons=globalDesign&&hero.content.factSource==='reasons'
  const entries=reasons?(hero.cards||[]).filter(card=>card.title?.trim()||card.body?.trim()).map(card=>[card.title||'',card.body||'',card.icon||'clipboardtext']):[
    ['Azienda',hours.name],['Dove',[hours.address,hours.city].filter(Boolean).join(', ')],
    ['Telefono',hours.phoneDisplay],['Orari',opening]
  ]
  const shown=hero.content.factLayout==='contact'&&!reasons?entries.slice(1):entries
  const facts=chiavari&&hero.content.companyDetails!=='hidden'&&shown.length?shown:undefined
  const source=site.uploads?.[hero.content.clip||'']||(hero.content.clip==='headlight'?headlight:clip)
  return <HeroSection id={hero.id} slides={slides} facts={facts} design={globalDesign?hero.content:undefined} video={hero.content.presentation==='video'?source:undefined} eyebrow={hero.content.eyebrow!}
    title={lines.map((line, i) => <span key={i}>{i > 0 && <br />}{inspectionDesign&&i===lines.length-1?line.split(/(\S+\s*)$/).map((part,j)=>j===1?<em key={j}>{part}</em>:part):line}</span>)}
    review={generated ? undefined : { label: '4,8 · 12 recensioni', actionLabel: 'Vai alle recensioni', activate: scrollToReviews }} />
}

function scrollToReviews() {
  document.getElementById('reviews-heading')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
