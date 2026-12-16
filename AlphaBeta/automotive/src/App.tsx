import { Fragment, useEffect, useState } from 'react'
import { RouterContext, Page, NavParams } from './router'
import {mountWorkshopControls} from '../../recipes/automotive-controls.js'
import {chiavariControls} from '../../platform/ui/sections.json'
import Nav from './components/Nav'
import Footer, { WorkshopFooter, Sitemap } from './components/Footer'
import CookieBanner from './components/CookieBanner'
import HomeSection from './pages/Home'
import Services from './pages/Services'
import ServiceDetail from './pages/ServiceDetail'
import Estimate from './pages/Estimate'
import Insurance from './pages/Insurance'
import GalleryPage from './pages/GalleryPage'
import About from './pages/About'
import ReviewsPage from './pages/ReviewsPage'
import FAQPage from './pages/FAQPage'
import Area from './pages/Area'
import ComuneDetail from './pages/ComuneDetail'
import Contact from './pages/Contact'
import Legal from './pages/Legal'
import Stock from './pages/Stock'
import { site, Section, studio, premium, panorama, chiavari, globalDesign, SectionContext, routedPages, pageHref } from './lib/document'
import { SHOP, SERVICES } from './data/shop'

export default function App({version=0,staticPage,staticParams}:{version?:number;staticPage?:Page;staticParams?:NavParams}) {
  const [page, setPage] = useState<Page>(staticPage || (document.querySelector<HTMLMetaElement>('[name=canvas-page]')?.content || location.hash.slice(1).split('?')[0] || document.querySelector<HTMLMetaElement>('[name=alphabeta-page]')?.content || 'home') as Page)
  const [params, setParams] = useState<NavParams>(staticParams || {id:(document.querySelector<HTMLMetaElement>('[name=canvas-page]') ?? document.querySelector<HTMLMetaElement>('[name=alphabeta-page]'))?.dataset.service||'',...Object.fromEntries(new URLSearchParams(location.search)),...Object.fromEntries(new URLSearchParams(location.hash.split('?')[1]))})

  useEffect(() => {
    const p=site.pages.find(p=>p.slug===page)
    const detail=page==='service-detail' && SERVICES.find(s=>s.id===params.id)?.name
    document.title=[page==='home'?'':(detail || p?.title || (page==='sitemap'?'Mappa del sito':page)), SHOP.name, SHOP.city].filter(Boolean).join(' · ')
  }, [page,params.id])
  useEffect(()=>{
    if(document.querySelector('[name=canvas-page]')) return
    const load=()=>{
      const [slug,query]=location.hash.slice(1).split('?')
      setPage((slug||document.querySelector<HTMLMetaElement>('[name=alphabeta-page]')?.content||'home') as Page)
      setParams({id:slug?'':document.querySelector<HTMLMetaElement>('[name=alphabeta-page]')?.dataset.service || '',...Object.fromEntries(new URLSearchParams(query))})
    }
    window.addEventListener('hashchange',load)
    return ()=>window.removeEventListener('hashchange',load)
  },[])

  const navigate = (p: Page, par: NavParams = {}) => {
    if(routedPages && !document.querySelector('[name=canvas-page]')) { location.assign(pageHref(p,par));return }
    history.pushState(null,'','#'+p+(Object.keys(par).length?'?'+new URLSearchParams(par):''))
    setPage(p)
    setParams(par)
    setTimeout(() => window.scrollTo({ top: 0, behavior: 'instant' }), 0)
  }

  const renderSection = (section: Section) => {
    switch (section.type) {
      case 'services': return <Services section={section} />
      case 'service-detail': return <ServiceDetail section={section} />
      case 'estimate': return <Estimate />
      case 'insurance': return <Insurance />
      case 'gallery': return <GalleryPage section={chiavari?section:undefined}/>
      case 'about': return <About />
      case 'reviews': return <ReviewsPage />
      case 'faq': return <FAQPage />
      case 'area': return <Area />
      case 'comune-detail': return <ComuneDetail />
      case 'contact': return <Contact />
      case 'legal': return <Legal language={staticParams?.language==='en'?'en':'it'}/>
      case 'stock': return <Stock />
      default: return null
    }
  }

  useEffect(()=>{
    const translations=Object.fromEntries(site.pages.flatMap(p=>p.sections.map(b=>{
      const content:Record<string,string|undefined>=b.content
      return [b.id,Object.fromEntries(Object.entries(content).filter(([k,v])=>k.endsWith('En')&&v&&content[k.slice(0,-2)]).map(([k,v])=>[content[k.slice(0,-2)]!,v]))]
    })))
    return mountWorkshopControls(document.body,translations)
  },[page,version])
  const part=!staticPage && window.parent!==window ? new URLSearchParams(location.search).get('ab-part') : null
  const embedded=part && site.pages.find(p=>p.slug===page)?.sections.some(s=>s.id===part)
  useEffect(()=>{
    if(!part)return
    const main=document.querySelector('main')!
    const observer=new ResizeObserver(()=>parent.postMessage({type:'alphabeta-height',height:main.scrollHeight},location.origin))
    observer.observe(main);return ()=>observer.disconnect()
  },[part])
  const canvas = !staticPage && !!document.querySelector('[name=canvas-page]')
  const editorialSite=globalDesign&&'editorialHomepage' in site.data&&site.data.editorialHomepage===1
  const editorialHome=editorialSite&&page==='home'
  const colors:Record<string,string>=site.theme
  const homeBands:Section[]=editorialSite?[...(site.pages.find(p=>p.slug==='home')?.sections||[]),...site.sharedSections]:[]
  const homeBand=[colors.brandBand||'final-cta','final-cta','partner-logos','footer'].map(kind=>homeBands.find(s=>!s.hidden&&(s.purpose===kind||s.type===kind))).find(Boolean)
  const brandBand=editorialHome||homeBand?.type==='footer'?homeBand:editorialSite?site.pages.find(p=>p.slug===page)?.sections.find(s=>!s.hidden&&s.purpose===(colors.brandBand||'final-cta')):undefined
  const wrap = (b:Section,node:React.ReactNode)=>{
    const styles=Object.entries(b.style||{}).map(([key,value])=>'design-'+key+'-'+value)
    if(premium)styles.push('ab-site-section','ab-owner-'+b.type)
    if(b.purpose)styles.push('ab-purpose-'+b.purpose)
    if(b===brandBand)styles.push('cd-brand-band')
    const video=chiavari&&b.content.sectionVideo&&site.uploads?.[b.content.sectionVideo]
    if(video&&!(b.purpose==='benefit'&&b.media.length&&b.items?.length))node=<>{node}<div className="ab-section-video"><video src={video} aria-label={b.content.title||'Video della sezione'} controls playsInline preload="metadata"/></div></>
    const part=styles.length?<div className={'ab-design '+styles.join(' ')}>{node}</div>:node
    if(globalDesign){
      const shared=site.sharedSections.some(s=>s.id===b.id)
      return <SectionContext.Provider key={b.id} value={b}>{shared&&!canvas?part:<div data-ab-section={canvas?b.id:undefined} data-cd-block={b.type}
        data-media-corners={b.content.mediaCorners} data-card-media={b.content.cardMedia} data-icon-backdrop={b.content.iconBackdrop} data-icon-align={b.content.iconAlign}
        data-icon-size={b.content.iconSize} data-link-arrow={b.content.linkArrow} data-align={b.content.alignment} data-columns={b.content.columns}>{part}</div>}</SectionContext.Provider>
    }
    return canvas?<div key={b.id} data-ab-section={b.id}>{part}</div>:<Fragment key={b.id}>{part}</Fragment>
  }
  const shared=(position:string)=>(site.sharedSections as Section[]).filter(b=>!b.hidden && (b.placement || (b.type==='header'?'top':'bottom'))===position).map(b=>{
    if(b.type==='header')return wrap(b,<Nav title={b.content.title}/>)
    if(b.type==='footer'&&['footer-midnight','footer-white'].includes(b.layout.mode))return wrap(b,<WorkshopFooter section={b}/>)
    if(b.type==='footer')return wrap(b,<Footer title={b.content.title} edition={b.style?.footerLayout}/>)
    return b.type==='consent' ? wrap(b,<CookieBanner/>) : null
  })
  const designClasses=globalDesign?Object.entries(chiavariControls).map(([key,values])=>{
    const legacyGradient=key==='companySurface'&&(colors.companyTone||colors.companyOpacity)
    return 'cd-'+key+'-'+(colors[key]||(legacyGradient?'photo':values[0]))
  }).join(' '):''
  return (
    <RouterContext.Provider value={{ page, params, navigate }}>
      <div data-editorial-home={editorialHome||undefined} className={'min-h-screen flex flex-col bg-bg text-ink font-body'+(globalDesign?' cd-site '+designClasses:'')}>
        {!embedded && shared('top')}
        <main className="flex-1" data-automotive-interior={!studio && !['home','service-detail'].includes(page) ? page : undefined} data-service-type={page==='service-detail'&&site.theme['font-display'].includes('Outfit')?'outfit':undefined}>{page==='404' && <article className="kit-directory"><h1>Pagina non trovata</h1><p>Questo indirizzo non corrisponde a una pagina disponibile.</p><a href={import.meta.env.SSR || routedPages ? pageHref('home') : './#home'}>Torna alla home</a></article>}{page==='sitemap' && !site.pages.some(p=>p.slug===page) && <Sitemap/>}{routedPages && !studio && !['home','services','service-detail','estimate','404','sitemap'].includes(page) && <h1 className="max-w-screen-xl mx-auto px-4 lg:px-8 pt-12 font-display text-5xl">{site.pages.find(p=>p.slug===page)?.title}</h1>}{site.pages.find(p=>p.slug===page)?.sections.filter(s=>!s.hidden && (!embedded || s.id===part)).map(section=>wrap(section,
          page==='home' || panorama && section.type==='services' || section.variant==='section' || section.type!==page ? <HomeSection section={section}/> : renderSection(section)))}</main>
        {!embedded && shared('bottom')}

      </div>
    </RouterContext.Provider>
  )
}
