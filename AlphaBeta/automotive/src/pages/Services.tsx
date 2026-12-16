import SectionEyebrow from '../components/SectionEyebrow'
import ServicesGrid from '../components/ServicesGrid'
import {studio,site,globalDesign,type Section} from '../lib/document'
import { routedPages, pageHref } from '../lib/document'
import { generated, productCatalog } from '../lib/document'
import { Wrench } from '@phosphor-icons/react'
import { ButtonIcon } from '../components/ServiceSection'
import { ServiceIllustration } from '../components/ServiceSection'
import { SERVICE_ICONS } from '../components/ServicesGrid'
import { SERVICES } from '../data/shop'
import { useRouter } from '../router'

export default function Services({section}:{section:Section}) {
  const { navigate } = useRouter()
  const showPhoto=studio && site.pages.find(p=>p.slug==='services')?.sections.find(s=>s.type==='services')?.style?.cardMedia!=='icon'

  if(globalDesign && (Object.keys(section.content).some(key=>key!=='sectionVideo') || SERVICES.some(s=>'destination' in s))){
    const content={eyebrow:'Officina meccanica',title:'Tutti i servizi',body:'Interveniamo su tutte le marche. Preventivo gratuito, ricambi garantiti 12 mesi, nessun lavoro senza approvazione scritta.',...section.content}
    return <ServicesGrid section={{...section,content}}/>
  }
  return (
    <>
      {!studio&&<div className="bg-surface border-b border-border">
        <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-12 lg:py-16">
          <div className="flex items-center gap-3 mb-4">
            <SectionEyebrow className="text-accent-ink text-xs font-medium tracking-widest uppercase">{productCatalog ? 'Catalogo' : generated ? 'Interventi' : 'Officina meccanica'}</SectionEyebrow>
          </div>
          <h1 className="font-display text-5xl lg:text-6xl text-ink">{productCatalog?'Prodotti e disponibilità':'Tutti i servizi'}</h1>
          <p className="text-muted mt-4 max-w-xl leading-relaxed">
            {productCatalog ? 'Scegli una proposta e prepara una richiesta di disponibilità.' : generated ? 'Esempi di interventi da valutare con l’officina.' : 'Interveniamo su tutte le marche. Preventivo gratuito, ricambi garantiti 12 mesi, nessun lavoro senza approvazione scritta.'}
          </p>
        </div>
      </div>}
      <div className="max-w-screen-xl mx-auto px-4 lg:px-8 py-16">
        <div className="ab-offer-grid grid grid-cols-12 gap-px bg-border">
          {SERVICES.map((s) => {
            const Card=import.meta.env.SSR || routedPages&&!document.querySelector('[name=canvas-page]')?'a':'article'
            const Icon = SERVICE_ICONS[s.id] ?? Wrench
            return (
              <Card href={Card==='a'?pageHref('service-detail',{id:s.id}):undefined}
                key={s.id}
                className="col-span-6 lg:col-span-4 bg-surface p-6 lg:p-8 group cursor-pointer hover:bg-accent transition-colors duration-200"
                role={Card==='a'?undefined:"link"} tabIndex={Card==='a'?undefined:0}
                onKeyDown={Card==='a'?undefined:e=>{if(e.key==='Enter')navigate('service-detail',{id:s.id})}}
                onClick={Card==='a'?undefined:() => navigate('service-detail', { id: s.id })}
              >
                {showPhoto&&<img className="ab-offer-photo" src={s.img} alt={s.name} />}
                {!showPhoto&&<div className="w-10 h-10 bg-ink group-hover:bg-white flex items-center justify-center mb-4 transition-colors shrink-0">
                  <ServiceIllustration service={s} fallback={Icon} />
                </div>}
                <h2 className="font-display text-xl text-ink group-hover:text-on-accent mb-1 transition-colors">
                  {s.name}
                </h2>
                <p className="text-muted group-hover:text-on-accent text-sm leading-normal mb-4 transition-colors">
                  {s.short}
                </p>
                <p className="hidden sm:block text-muted group-hover:text-on-accent text-xs leading-relaxed line-clamp-3 transition-colors">
                  {s.description}
                </p>
                <div className="ab-service-action mt-4 flex items-center gap-2 text-xs font-medium tracking-widest uppercase text-accent-ink group-hover:text-on-accent transition-colors">
                  <span>Scopri</span>
                  <ButtonIcon fallback="arrow_forward"/>
                </div>
              </Card>
            )
          })}
        </div>
      </div>

    </>
  )
}
