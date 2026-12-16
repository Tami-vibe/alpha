import { ShieldCheck, Gear, Handshake, ClipboardText, Wrench, Tire, Gauge, Drop, Clock, CalendarBlank, Tag, Car } from '@phosphor-icons/react'
import SectionEyebrow, { WorkshopHeading } from '../components/SectionEyebrow'
import { useEffect,useRef } from 'react'
import {mountRequestForm} from '../../../recipes/request-form.js'
import Hero, { Feature } from '../components/Hero'
import HoursNAP from '../components/HoursNAP'
import ServicesGrid from '../components/ServicesGrid'
import ProcessSection from '../components/ProcessSection'
import MapSection, {BusinessLocation, PulseContact} from '../components/MapSection'
import GallerySection from '../components/GallerySection'
import AreaSection from '../components/AreaSection'
import FAQAccordion from '../components/FAQAccordion'
import ReviewsSection from '../components/ReviewsSection'
import {BookingLayout} from '../components/BookingBand'
import { HighlightIcon, ButtonIcon } from '../components/ServiceSection'

import { SHOP } from '../data/shop'
import { Page, useRouter } from '../router'
import { Section, PatternNode, site, photo, studio, pageHref, hours } from '../lib/document'

function Pattern({node:n}:{node:PatternNode}){
  const children=n.children?.map((node,i)=><Pattern key={i} node={node}/>)
  if(n.kind==='group')return <div className={n.class}>{children}</div>
  if(n.kind==='video')return <figure><video controls playsInline preload="metadata" src={photo(n.ref||'')} aria-label={n.text}/></figure>
  if(n.kind==='image')return <figure><img loading="lazy" src={photo(n.ref||'')} alt={n.text||''}/></figure>
  if(n.kind==='form')return <ContactForm/>
  if(!n.text)return null
  switch(n.kind){
    case 'h2':return <h2>{n.text}</h2>
    case 'h3':return <h3>{n.text}</h3>
    case 'p':return <p className={n.class}>{n.text}</p>
    case 'phone':return <p><a href={'tel:'+n.text}>{n.text}</a></p>
    case 'details':return <details><summary>{n.text}</summary>{children}</details>
    case 'button':return n.ref?<a className="kit-button" href={pageHref(n.ref)}>{n.text}</a>:null
    default:return null
  }
}
function ContactForm(){
    const ref=useRef<HTMLFormElement>(null)
    useEffect(()=>{if(ref.current)mountRequestForm(ref.current)},[])
    const endpoint=site.requestEndpoint
    return <form ref={ref} className="ab-request" data-worksheet={endpoint?undefined:''} data-endpoint={endpoint} onSubmit={e=>e.preventDefault()}>
      <p>{endpoint?'Modulo di prova. Usa solo dati di esempio.':'Prepara una scheda sul tuo dispositivo da portare in officina.'}</p>
      {endpoint?<><label>Nome<input name="name" maxLength={160} required/></label><label>Telefono<input name="phone" type="tel" required/></label><label>Email<input name="email" type="email"/></label></>:<label>Veicolo<input name="vehicle" maxLength={160} required/></label>}
      <label>Servizio<input name="service" maxLength={120} required={!endpoint}/></label>
      <label>Descrizione<textarea name="description" maxLength={4096} required/></label>
      {endpoint&&<label><input name="consent" type="checkbox" required/> Autorizzo la registrazione dei dati di esempio.</label>}
      <button type="submit">{endpoint?'Invia al registro di prova':'Salva la scheda'}</button><p role="status"></p>
    </form>
}

function InformationBand({section}: {section: Section}) {
  const { navigate } = useRouter()
  const {type, content, media} = section
  const mode=section.layout.mode
  if(['trust-facts','trust-photo','quote-photo'].includes(mode)){
    const quote=mode==='quote-photo',art=media[0],icons=quote?[Wrench,Tire,Gauge]:[Gauge,Gear,ClipboardText,Handshake]
    const items=quote?(content.highlights||'').split('·').filter(s=>s.trim()).slice(0,4).map(title=>({title:title.trim(),body:''})):section.items||[]
    return <section id={section.id} className={'ws-band ws-'+mode} aria-labelledby={section.id+'-heading'}>
      <WorkshopHeading section={section}/>
      {!!items.length&&<ul>{items.map((item,i)=>{const Icon=icons[i%icons.length];return <li key={i}><HighlightIcon icons={content.highlightIcons} index={i} fallback={Icon}/><div><h3>{item.title}</h3>{item.body&&<p>{item.body}</p>}</div></li>})}</ul>}
      {quote&&<div className="ws-actions">{[[content.action,content.target,content.actionIcon,content.actionSize],[content.secondary,content.secondaryTarget,content.secondaryIcon,content.secondarySize]].map(([label,target,icon,size],i)=>label&&target&&<a key={i} data-btn-size={size} href={pageHref(target)} onClick={e=>{if(!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();navigate(target as Page)}}}>{label}<ButtonIcon name={icon} fallback="arrow_outward"/></a>)}</div>}
      {mode!=='trust-facts'&&art&&<img className="ws-panel-photo" src={photo(art.asset)} alt={art.caption} loading="lazy"/>}
    </section>
  }
  if(mode==='offer-dark'||mode==='offer-light'||section.purpose==='family-plan'){
    const family=section.purpose==='family-plan'
    const c=content,art=media[0],icons=family?[Tag,Car,CalendarBlank]:[Drop,Clock,ShieldCheck]
    return <section id={section.id} className={'ws-offer '+(family?'offer-light ab-family-plan':mode)} data-promo-tone={c.offerTone||undefined} aria-labelledby={section.id+'-title'}>
      {art&&<img className="ws-offer-photo" src={photo(art.asset)} alt={art.caption} loading="lazy"/>}
      <div className="ws-offer-copy">
        <SectionEyebrow className="ab-kicker">{c.eyebrow||''}</SectionEyebrow>
        <h2 id={section.id+'-title'}>{c.title}</h2>{c.body&&<p>{c.body}</p>}
        {c.eligibility&&<p>{c.eligibility}</p>}
        {(c.oldPrice||c.salePrice)&&<div className="ws-prices">{c.oldPrice&&<del>{c.oldPrice}</del>} <strong>{c.salePrice}</strong></div>}
        <div className="ws-offer-actions">{[[c.action,c.target,c.actionIcon,c.actionSize],[c.secondary,c.secondaryTarget,c.secondaryIcon,c.secondarySize]].map(([label,target,icon,size],i)=>label&&target&&<a key={i} data-btn-size={size} href={pageHref(target)} onClick={e=>{if(!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey){e.preventDefault();navigate(target as Page)}}}>{label}<ButtonIcon name={icon} fallback={i?'none':'arrow_outward'}/></a>)}</div>
        {c.validity&&<small><CalendarBlank/>{c.validity}</small>}
      </div>
      <ul>{(c.highlights||'').split('·').filter(x=>x.trim()).slice(0,4).map((x,i)=>{const Icon=icons[i%3];return <li key={i}><HighlightIcon icons={c.highlightIcons} index={i} fallback={Icon}/>{x.trim()}</li>})}</ul>
      {!family&&c.saleGraphic!=='hidden'&&<div data-promo-tone={c.discountTone||'red'} className={'ws-discount '+(c.saleGraphic==='tag'?'with-tag':'plain-percent')}>
        {c.saleGraphic==='tag'&&<span>{c.eyebrow}</span>}<strong>−{c.discount}%</strong>
      </div>}
    </section>
  }
  const booking = type === 'booking'
  return <section id={section.id} aria-labelledby={section.id+'-heading'}
    data-eyebrow={content.eyebrowStyle||'plain'} className={booking ? 'bg-accent text-on-accent' : 'bg-surface text-ink border-b border-border'}>
    <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16 grid md:grid-cols-2 gap-8 lg:gap-20 items-center">
      <div>
        <p className={'ab-kicker text-xs font-medium tracking-widest uppercase mb-4 '+(booking?'text-on-accent':'text-accent-ink')}>{content.eyebrow}</p>
        <h2 id={section.id+'-heading'} className="font-display text-4xl lg:text-5xl">{content.title}</h2>
        <p className={'mt-4 max-w-xl leading-relaxed '+(booking?'text-on-accent':'text-muted')}>{content.body}</p>
      </div>
      {media[0] && <img src={photo(media[0].asset)} alt={media[0].caption} loading="lazy" className="w-full aspect-[2/1] object-cover" />}
      {type==='area' && <address className="not-italic border-l-2 border-accent pl-6">
        <strong className="font-display text-2xl">{SHOP.city || 'Località da confermare'}</strong>
        <p className="mt-2">{SHOP.address || 'Indirizzo e zona servita da confermare'}</p>
        {studio && (hours.openingHours||hours.sampleHours) && <div className="ab-sample-hours"><strong>{hours.openingHours?'Orari indicati':'Orario di esempio · da confermare'}</strong>{hours.openingHours||hours.sampleHours}</div>}
        {SHOP.phone && <a className="text-accent-ink underline" href={'tel:'+SHOP.phone}>{SHOP.phoneDisplay}</a>}
      </address>}
      {booking && <button data-static-href={import.meta.env.SSR ? pageHref(content.target||'estimate') : undefined} onClick={()=>navigate(content.target as Page)} className="justify-self-start md:justify-self-end bg-white text-accent-ink px-8 py-4 text-sm font-medium tracking-widest uppercase">{content.action}</button>}
    </div>
  </section>
}

export default function HomeSection({section}: {section:Section}) {
  if(section.purpose==='maintenance-cta'||['booking-angle','booking-inset'].includes(section.layout.mode))return <BookingLayout section={section}/>
  if(section.layout.mode==='pulse-contact')return <PulseContact section={section}/>
  if(section.purpose==='family-plan'||['offer-dark','offer-light','trust-facts','trust-photo','quote-photo'].includes(section.layout.mode))return <InformationBand section={section}/>
  if(['review-quotes','review-cards'].includes(section.layout.mode))return <ReviewsSection section={section}/>
  if(section.purpose==='workshop-contact')return <section id={section.id} aria-labelledby={section.id+'-heading'}>
    <h2 id={section.id+'-heading'} className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 font-display text-4xl lg:text-5xl">{section.content.title}</h2>
    <HoursNAP/><MapSection/><AreaSection/>
  </section>
  if(section.id==='service-detail-faq')return <FAQAccordion section={section}/>
  const pattern=site.patterns?.[section.id]
  if(pattern)return <section id={section.id} className="ab-pattern" data-eyebrow={section.content.eyebrowStyle||'plain'}><Pattern node={pattern}/></section>
  if(section.purpose==='about-story' && section.content.introTitle!==undefined){
    const c=section.content
    return <section id={section.id} className="ab-about-profile" data-eyebrow={c.eyebrowStyle||'plain'}>
      <div className="ab-about-intro">
        {c.eyebrow&&<p data-about-field="eyebrow" className="ab-kicker">{c.eyebrow}</p>}
        {c.introTitle&&<h2 data-about-field="introTitle">{c.introTitle}</h2>}
        {c.introBody&&<p data-about-field="introBody">{c.introBody}</p>}
      </div>
      <div className="ab-about-row">
        <div className="ab-about-photos">{section.media.map((m,i)=><figure key={i}><img src={photo(m.asset)} alt={m.caption} loading="lazy"/></figure>)}</div>
        <div className="ab-about-story">
          {c.highlight&&<p data-about-field="highlight" className="ab-about-pill">{c.highlight}</p>}
          <h3 data-about-field="title">{c.title}</h3><p data-about-field="body">{c.body}</p>
          <div className="ab-specialties">{[[c.specialtyOne,c.detailOne],[c.specialtyTwo,c.detailTwo]].map(([title,detail],i)=>(title||detail)&&<div key={i}>{title&&<h4 data-about-field={i?'specialtyTwo':'specialtyOne'}>{title}</h4>}{detail&&<p data-about-field={i?'detailTwo':'detailOne'}>{detail}</p>}</div>)}</div>
          {c.action&&c.target&&<a data-about-field="action" className="ab-cta" href={pageHref(c.target)}>{c.action}</a>}
        </div>
      </div>
    </section>
  }
  if(studio && section.variant==='introduction')return <Feature section={section}/>
  if(studio && section.variant==='next')return <section id={section.id} className="ab-next"><h2>{section.content.title}</h2><a className="ab-cta" href={pageHref(section.content.target||'estimate')}>{section.content.action} <ButtonIcon fallback="arrow_outward"/></a></section>
  if(section.type==='text' && section.purpose==='benefit' && section.media[0] && section.items?.length){
    const image=section.media[0]
    const video=section.content.sectionVideo&&site.uploads?.[section.content.sectionVideo]
    const mediaClass=section.content.benefitDesign==='band'?'ab-benefit-backdrop':undefined
    const visual=video?<video className={mediaClass} controls playsInline preload="metadata" src={video} poster={photo(image.asset)} aria-label={section.content.title}/>:
      <img className={mediaClass} src={photo(image.asset)} alt={image.caption} loading="lazy"/>
    if(section.content.benefitDesign==='band'){
      const icons=[ShieldCheck,Gear,Handshake],title=section.content.title||''
      return <section id={section.id} className="ab-benefit-band" data-benefit-type={site.theme['font-display'].includes('Outfit')?'outfit':undefined} aria-labelledby={section.id+'-heading'}>
        {visual}
        <div className="ab-benefit-heading">
          {section.content.eyebrow&&<SectionEyebrow className="ab-kicker">{section.content.eyebrow}</SectionEyebrow>}
          <h2 id={section.id+'-heading'}>{title.endsWith('.')?<>{title.slice(0,-1)}<span>.</span></>:title}</h2>
          {section.content.body&&<p>{section.content.body}</p>}
        </div>
        <ul>{section.items.map((item,i)=>{
          const Icon=icons[i%icons.length]
          return <li key={i}><span className="ab-benefit-symbol"><Icon aria-hidden="true"/></span><h3>{item.title}</h3>{item.body&&<p>{item.body}</p>}</li>
        })}</ul>
      </section>
    }
    return <section id={section.id} className="ab-workshop-benefits" data-eyebrow={section.content.eyebrowStyle||'plain'} aria-labelledby={section.id+'-heading'}>
      <figure className="ab-benefit-photo">{visual}</figure>
      <div className="ab-benefit-copy">
        {section.content.eyebrow&&<p className="ab-kicker">{section.content.eyebrow}</p>}
        <h2 id={section.id+'-heading'}>{section.content.title}</h2>
        <p>{section.content.body}</p>
        <ul className="ab-benefit-reasons">{section.items.map((item,i)=><li key={i}>{item.title}</li>)}</ul>
      </div>
    </section>
  }
  if(studio && section.type==='text')return <section id={section.id} className="ab-editorial"><h2>{section.content.title}</h2><p>{section.content.body}</p></section>
  if (section.content.title && ['hours','area','reviews','booking'].includes(section.type)) return <InformationBand section={section}/>
  switch(section.type){
    case 'hero': return <Hero section={section}/>
    case 'services': return <ServicesGrid section={section}/>
    case 'partner-logos': {
      const named = new Map(section.media.map(logo => [logo.partner, logo]))
      const names = [...new Set(section.content.brands?.split('\n').map(name => name.trim()).filter(Boolean))]
      const heading = section.content.title?.trim()
      return <section id={section.id} className={'ab-partner-logos ab-'+section.layout.mode}>
        {heading ? <h2>{heading}</h2> : null}{section.content.body && <p>{section.content.body}</p>}
        <div className="ab-logos">
          {section.media.filter(logo => !logo.partner).map((logo,i) => <figure key={i}><img src={photo(logo.asset)} alt={logo.caption}/>{logo.caption && <figcaption>{logo.caption}</figcaption>}</figure>)}
          {names.map(name => {
            const logo = named.get(name)
            return logo ? <figure key={name}><img src={photo(logo.asset)} alt={name}/></figure> : <p key={name}>{name}</p>
          })}
        </div>
      </section>
    }
    case 'gallery': return <GallerySection section={section}/>
    case 'text': return <section id={section.id} className="max-w-screen-xl mx-auto px-4 py-16"><h2 className="font-display text-4xl">{section.content.title}</h2><p className="mt-4 whitespace-pre-line">{section.content.body}</p></section>
    case 'hours': return <HoursNAP/>
    case 'process': return <ProcessSection section={section}/>
    case 'map': return section.content.provider ? <BusinessLocation section={section}/> : <MapSection/>
    case 'area': return <AreaSection/>
    case 'faq': return <FAQAccordion section={section} limit={section.items?.length ?? 5}/>
    case 'reviews': return <ReviewsSection/>
    case 'booking': return <BookingLayout section={section}/>
    default: return null
  }
}
