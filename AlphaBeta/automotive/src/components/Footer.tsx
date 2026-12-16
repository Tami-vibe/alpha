import { site, type Section, photo,type FooterLink, brandLogo, premium, generated, studio, footerPages, hours, directoryPages, routedPages, pageHref } from '../lib/document'
import { Car, MapPin, Phone, Envelope, CalendarBlank, ShieldCheck, Wrench, Star } from '@phosphor-icons/react'
import { socialNetworks } from '../../../platform/ui/sections.json'
import { SHOP, openDot } from '../data/shop'
import { PageLink, useRouter } from '../router'
import { ButtonIcon } from './ServiceSection'

function DirectoryLinks({links}: {links:FooterLink[]|null}) {
  return <ul>{links?.map(({Slug,Label})=><li key={Slug}><a href={pageHref(Slug)}>{Label}</a></li>)}</ul>
}

export function Sitemap(){
  const dir=site.footerDirectory
  if(!dir){
    const link=(slug:string,id?:string)=>import.meta.env.SSR||routedPages ? pageHref(slug,id?{id}:{}) : './#'+slug+(id?'?id='+encodeURIComponent(id):'')
    return <article className="kit-directory"><h1>Mappa del sito</h1><div>
      <section><h2>Pagine</h2><ul>{directoryPages.map(p=><li key={p.slug}><a href={link(p.slug)}>{p.title}</a></li>)}</ul></section>
      <section><h2>Interventi</h2><ul>{site.data.services.map(s=><li key={s.id}><a href={link('service-detail',s.id)}>{s.name}</a></li>)}</ul></section>
    </div></article>
  }
  return <article className="kit-directory"><h1>Mappa del sito</h1><div><section><h2>Pagine</h2><DirectoryLinks links={dir.Pages}/></section>
    {!!dir.AllServices?.length&&<section><h2>Interventi</h2><DirectoryLinks links={dir.AllServices}/></section>}</div></article>
}

export function WorkshopFooter({section}:{section:Section}){
  const c=section.content,dark=section.layout.mode==='footer-midnight'
  const art=section.media[0],brand=SHOP.name,logo=site.brand?.[dark?'dark':'light']||site.brand?.light||site.brand?.dark
  const tags=(dark?c.footerBadge:c.footerHighlights)?.split('·').filter(t=>t.trim())||[]
  const icons=[ShieldCheck,Wrench,Star]
  const canvas=!import.meta.env.SSR&&!!document.querySelector('meta[name=canvas-page]')
  const entries=c.social!==undefined?c.social.split('·').filter(Boolean).map(e=>e.split('|')):[['facebook',c.facebook],['instagram',c.instagram],['youtube',c.youtube]].filter(([,href])=>href)
  const solid=['solid','brand','network'].includes(c.socialStyle||'')
  const profiles=entries.flatMap(([id,href,label],i)=>{
    const net=(Object.prototype.hasOwnProperty.call(socialNetworks,id||'')?socialNetworks[id as keyof typeof socialNetworks]:undefined) as {label:string;path:string;fill:string;color?:string}|undefined
    return net&&href?.startsWith('https://')?[{id,href,i,name:label||net.label,path:solid?net.fill:net.path,color:c.socialStyle==='network'?net.color:undefined}]:[]
  })
  return <footer id={section.id} className={'ws-footer '+section.layout.mode} data-outfit={site.theme['font-display'].includes('Outfit')||undefined} aria-label="Piè di pagina">
    {art&&<img className="ws-footer-photo" src={photo(art.asset)} alt="" loading="lazy"/>}
    <div className="ws-footer-grid">
      <div className="ws-footer-company">
        <div className="ws-footer-brand">{logo||brandLogo?<img src={logo?photo(logo):brandLogo} alt=""/>:<span><Car aria-hidden/></span>}
          <strong>{brand==='AutoRepair'?<>Auto<em>Repair</em></>:brand}</strong></div>
        {SHOP.tagline&&<p>{SHOP.tagline}</p>}
        {!!tags.length&&<ul className="ws-footer-facts">{tags.map((tag,i)=>{const Icon=icons[i%icons.length];return <li key={i}><Icon aria-hidden/>{tag.trim()}</li>})}</ul>}
      </div>
      <div><h2>Contatti</h2><address>
        {(SHOP.address||SHOP.city)&&<p><MapPin aria-hidden/><span>{SHOP.address}<br/>{[SHOP.cap,SHOP.city].filter(Boolean).join(' ')} {SHOP.province&&'('+SHOP.province+')'}</span></p>}
        {SHOP.phone&&<a href={'tel:'+SHOP.phone}><Phone aria-hidden/>{SHOP.phoneDisplay||SHOP.phone}</a>}
        {SHOP.email&&<a href={'mailto:'+SHOP.email}><Envelope aria-hidden/>{SHOP.email}</a>}
      </address></div>
      <div><h2>Orari</h2>{hours.openingHours?<p className="ws-footer-time"><CalendarBlank aria-hidden/><span>{openDot()}{hours.openingHours}</span></p>:SHOP.hours?.length?SHOP.hours.map(h=><p key={h.day} className="ws-footer-time"><CalendarBlank aria-hidden/><span>{h.day}<br/>{h.closed?'Chiuso':h.open+' – '+h.close}</span></p>):<p>{hours.sampleHours?'Esempio · '+hours.sampleHours:'Orari da confermare'}</p>}</div>
      <nav aria-label="Link utili" data-link-arrow={c.linkArrow}><h2>Link utili</h2>
        {site.pages.some(p=>p.slug==='services')&&<PageLink page="services">Listino servizi<ButtonIcon fallback="arrow_forward"/></PageLink>}
        {site.pages.some(p=>p.slug==='legal')&&<><PageLink page="legal">Note legali<ButtonIcon fallback="arrow_forward"/></PageLink>
          <PageLink page="legal" topic="privacy">Privacy Policy (IT)<ButtonIcon fallback="arrow_forward"/></PageLink><PageLink page="legal" topic="cookies">Cookie (IT)<ButtonIcon fallback="arrow_forward"/></PageLink></>}
      </nav>
    </div>
    <div className="ws-footer-base"><p><span>© {new Date().getFullYear()} {SHOP.legalName||brand}</span>{SHOP.piva&&<span>P.IVA {SHOP.piva}</span>}<span>Tutti i diritti riservati</span></p>
      {!!profiles.length&&<div className="ws-socials" role="group" aria-label="Social media" data-style={c.socialStyle}>{profiles.map(({id,href,i,name,path,color})=>{const icon=<svg viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><path d={path}/></svg>;return <span key={i} className="ws-social" data-brand={id} style={color?{'--brand':color} as import('react').CSSProperties:undefined}>
        <a href={href} aria-label={name} target="_blank" rel="noopener noreferrer">{icon}</a>
        {canvas&&<button type="button" data-edit-profile={'social-'+i} aria-label={'Edit '+name+' link'} title={'Edit '+name+' link'}>{icon}</button>}
      </span>})}</div>}
    </div>
  </footer>
}

export default function Footer({edition,title}: {edition?:string;title?:string}) {
  const { navigate } = useRouter()
  const year = new Date().getFullYear()

  const dir=site.footerDirectory
  if(dir){
    const place=[SHOP.cap,SHOP.city,SHOP.province].filter(Boolean).join(' ')
    const company=SHOP.legalName
    const brand=title||SHOP.name
    const consent=site.sharedSections.some(b=>b.type==='consent'&&!(b as {hidden?:boolean}).hidden)
    return <footer className="kit-footer" aria-label="Piè di pagina">
      <div className="kit-footer-main">
        <div className="kit-footer-company">
          <div className="kit-footer-brand">{brandLogo&&<img src={brandLogo} alt=""/>}<p>{brand}</p></div>
          {SHOP.tagline&&<p>{SHOP.tagline}</p>}
          {hours.specialties&&<p>{hours.specialties}</p>}
          <div className="kit-footer-record">
            {company&&company!==brand&&<p>{company}</p>}
            {SHOP.piva&&<p>P.IVA {SHOP.piva}</p>}
            {(SHOP.address||place)&&<p>{[SHOP.address,place].filter(Boolean).join(' · ')}</p>}
            {SHOP.phone&&<a href={'tel:'+SHOP.phone}>{SHOP.phoneDisplay||SHOP.phone}</a>}
          </div>
        </div>
        {!!dir.Services?.length&&<nav aria-label="Interventi"><h3>Interventi</h3><DirectoryLinks links={dir.Services}/></nav>}
        <nav aria-label="Risorse"><h3>Risorse</h3><DirectoryLinks links={dir.Guides}/>
          <a className="kit-directory-link" href={pageHref('sitemap')}>Mappa del sito</a>
        </nav>
        <div className="kit-footer-hours"><h3>Orari di apertura</h3>{dir.Sample&&<small>Orario di esempio · da confermare</small>}
          {dir.Hours?.length?dir.Hours.map((line,i)=><p key={i}>{line}</p>):<p>Orari da confermare</p>}
          {SHOP.phone&&<div className="ab-footer-invite"><a href={'tel:'+SHOP.phone}>Chiama l’officina <ButtonIcon fallback="arrow_outward"/></a></div>}
        </div>
      </div>
      <div className="kit-footer-base"><p>{dir.Copyright}</p><nav aria-label="Informazioni legali"><DirectoryLinks links={dir.Policies}/>
        {consent&&<button type="button" onClick={()=>window.dispatchEvent(new Event('ab-open-preferences'))}>Preferenze cookie</button>}
        {premium&&<a href={new URL('workshop-photography.txt',new URL('.',import.meta.url)).href}>Crediti fotografici</a>}
      </nav><p>{dir.Theme}</p></div>
    </footer>
  }
  return (
    <footer className="bg-ink text-white" aria-label="Piè di pagina">
      {edition&&<div className="ab-footer-invite"><div><p className="ab-kicker">{SHOP.name}</p><h2>Parliamo della tua auto.</h2></div><a className="ab-footer-cta" href={pageHref('estimate')}>Prepara la richiesta <ButtonIcon fallback="arrow_outward"/></a></div>}
      {!premium && <div className="h-px w-full bg-accent" />}

      <div className="w-full px-6 lg:px-12 pt-16 pb-10">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-12 pb-14 border-b border-white/10">

          {/* Col 1 — Brand + P.IVA */}
          <div>
            <div className="flex items-center gap-3 mb-6">
              {brandLogo ? <img className="ab-site-logo" src={brandLogo} alt="" /> : <div className="w-9 h-9 bg-accent flex items-center justify-center shrink-0">
                <Car size={18} weight="duotone" className="text-on-accent" />
              </div>}
              <span className="font-display text-2xl tracking-tight">
                {generated ? title || SHOP.name : <>Auto<span className="text-accent-ink">Repair</span></>}
              </span>
            </div>
            <p className="text-white/50 text-sm leading-relaxed mb-4 max-w-xs">
              {SHOP.tagline}{!generated && '. Qualità certificata, prezzi trasparenti, garanzia 12 mesi.'}
            </p>
            {(SHOP as {specialties?:string}).specialties&&<p className="ab-specialties">{(SHOP as {specialties?:string}).specialties}</p>}
            <p className="text-white/30 text-xs tracking-widest uppercase">P.IVA {SHOP.piva || 'da confermare'}</p>
          </div>

          {/* Col 2 — Address + Phone */}
          <div>
            <h3 className="text-[10px] font-semibold tracking-[0.2em] uppercase text-white/35 mb-6">Contatti</h3>
            <address className="not-italic flex flex-col gap-4">
              <div className="flex items-start gap-3">
                <MapPin size={15} weight="duotone" className="text-accent-ink mt-0.5 shrink-0" />
                <div className="text-sm text-white/65 leading-snug">
                  <p>{SHOP.address}</p>
                  <p>{SHOP.cap} {SHOP.city}{SHOP.province && ' ('+SHOP.province+')'}</p>
                </div>
              </div>
              {SHOP.phone && <div className="flex items-center gap-3">
                <Phone size={15} weight="duotone" className="text-accent-ink shrink-0" />
                <a href={`tel:${SHOP.phone}`} className="text-sm text-white/65 hover:text-white transition-colors">
                  {SHOP.phoneDisplay}
                </a>
              </div>}
            </address>
          </div>

          {/* Col 3 — Hours */}
          <div>
            <h3 className="text-[10px] font-semibold tracking-[0.2em] uppercase text-white/35 mb-6">Orari</h3>
            {!SHOP.hours.length && <p className="text-white/65 text-sm">{studio?(hours.openingHours||('Esempio da confermare · '+(hours.sampleHours||'Orari da definire'))):'Orari da confermare'}</p>}
            <table className="w-full text-sm">
              <tbody>
                {SHOP.hours.map((h) => (
                  <tr key={h.day} className="border-b border-white/10 last:border-0">
                    <td className="py-2 text-white/55 text-xs">{h.day}</td>
                    <td className="py-2 text-right text-xs">
                      {h.closed
                        ? <span className="text-white/30">Chiuso</span>
                        : <span className="text-white/65">{h.open}–{h.close}</span>
                      }
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {routedPages && <nav aria-label="Pagine del sito"><h3 className="text-xs uppercase mb-4">{studio?'Informazioni':'Pagine del sito'}</h3><ul className="grid gap-2">{directoryPages.filter(p=>!studio||footerPages.includes(p.slug)).map(p=><li key={p.slug}><a href={pageHref(p.slug)}>{p.title||p.slug}</a></li>)}</ul></nav>}
          {!generated && (
          <div>
            <h3 className="text-[10px] font-semibold tracking-[0.2em] uppercase text-white/35 mb-6">Legale</h3>
            <ul className="flex flex-col gap-2">
              {[
                'Note legali',
                'Privacy Policy (IT)',
                'Cookie (IT)',
                'Legal Notice (EN)',
                'Privacy Policy (EN)',
              ].map((label) => (
                <li key={label}>
                  <button
                    data-static-href={import.meta.env.SSR ? './legal.html' : undefined} onClick={() => navigate('legal')}
                    className="text-sm text-white/45 hover:text-white transition-colors"
                  >
                    {label}
                  </button>
                </li>
              ))}
            </ul>
          </div>)}

        </div>

        {/* Bottom bar */}
        <div className="pt-8 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <p className="text-xs text-white/25 tracking-wide">
            © {year} {SHOP.name}{SHOP.piva && ' · P.IVA '+SHOP.piva}
          </p>
          {premium&&<a href={new URL('workshop-photography.txt',new URL('.',import.meta.url)).href}>Crediti fotografici</a>}
          {edition&&<button className="ab-preferences" onClick={()=>window.dispatchEvent(new Event('ab-open-preferences'))}>Preferenze cookie</button>}
          <p className="text-xs text-white/20">
            Tutti i diritti riservati
          </p>
        </div>
      </div>
    </footer>
  )
}
