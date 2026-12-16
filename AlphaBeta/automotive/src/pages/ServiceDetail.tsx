import { serviceIncludesPhotos } from '../../../platform/ui/sections.json'
import SectionEyebrow from '../components/SectionEyebrow'
import { generated, globalDesign, productCatalog, pageHref, site, Section, photo } from '../lib/document'
import { Check, Star, Wrench, Clock, ShieldCheck, Drop, Medal, MapPin } from '@phosphor-icons/react'
import { SERVICES, SHOP } from '../data/shop'
import { PageLink, useRouter } from '../router'
import ServiceSection, { ButtonIcon, HighlightIcon } from '../components/ServiceSection'
import { SERVICE_ICONS } from '../components/ServicesGrid'
import { saveCallIntent } from '../lib/leadIntent'

export default function ServiceDetail({ section }: { section?: Section }) {
  const { params, navigate } = useRouter()
  const service = SERVICES.find((s) => s.id === params.id)
  if (!service) return <div role="alert">Servizio non disponibile. <button data-static-href={import.meta.env.SSR ? './services.html' : undefined} onClick={() => navigate('services')}>Tutti i servizi</button></div>
  const c = section?.content || {}

  if(section?.variant==='related'){
    const index = SERVICES.findIndex((s) => s.id === service.id)
    const hub = site.pages.find((p) => p.slug === 'services')?.sections.find((b) => b.type === 'services')
    const photos = globalDesign ? hub?.content.cardMedia === 'photo' : hub?.style?.cardMedia === 'photo'
    const others = SERVICES.length > 1 ? Array.from({ length: Math.min(4, SERVICES.length - 1) }, (_, k) => SERVICES[(index + 1 + k) % SERVICES.length]) : []
    return (
      <>
        {others.length > 0 && <div className="ab-service-related"><ServiceSection id={section.id} items={photos ? others.map((s) => ({ ...s, image: s.img })) : others} columns={4} rows={1}
          icons={SERVICE_ICONS} fallbackIcon={Wrench} heading={c.title ?? (productCatalog ? 'Altre proposte' : 'Altri servizi')} eyebrow="" itemAction="" compact
          onOpen={(id) => navigate('service-detail', { id })} /></div>}
      </>
    )
  }
  const offer = service as typeof service & { price?: string; duration?: string; includes?: string; highlights?: string; highlightIcons?: string }
  const includes = (offer.includes || '').split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 8)
  const durationText = (value: string) => value.trim().toLowerCase().replace(/^(?:circa\s+|[≈~]\s*)/, '')
  const duration = durationText(offer.duration || '')
  const highlights = (offer.highlights || '').split('·').slice(0, 4).map((entry, index) => {
    const line = entry.trim()
    const note = line.match(/\s*\(([^()]*)\)$/)
    const label = note && duration && durationText(note[1]) === duration ? line.slice(0, note.index).trim() : line
    return { label, index }
  }).filter(({ label }) => label && durationText(label) !== duration)
  const includesPhoto = photo(serviceIncludesPhotos[service.id as keyof typeof serviceIncludesPhotos] || '')
  const proofIcons = [ShieldCheck, service.id === 'tagliando' || service.id === 'olio' ? Drop : Wrench, Clock, Medal]
  const offerHighlight = (line: string) => /sconto|membership|%/i.test(line)
  const gbp = typeof SHOP.gbpUrl === 'string' && /^https:\/\//i.test(SHOP.gbpUrl) ? SHOP.gbpUrl : ''
  const hasRating = /^[1-4]([.,]\d)?$|^5([.,]0)?$/.test(SHOP.googleRating) && /^[1-9]\d{0,8}$/.test(SHOP.googleReviewCount)
  const estimate = !SHOP.phone && site.pages.some(page => page.slug === 'estimate')
  const callLabel = c.phoneText || 'Chiama ora'
  const eyebrow = c.eyebrow ?? (productCatalog ? 'Catalogo' : generated ? 'Esempio di intervento' : 'Servizio')
  const corners = c.mediaCorners === 'soft' || c.mediaCorners === 'round' || c.mediaCorners === 'square' ? c.mediaCorners : 'soft'
  return (
    <>
      <div className="ab-service-page">
        <div id={section?.id} className="ab-service-hero">
          <div className="ab-service-hero-band">
            <div className="ab-service-hero-grid ab-service-page-inner max-w-screen-xl mx-auto px-4 lg:px-8">
              <div className="ab-service-hero-copy">
                <nav aria-label="Percorso di navigazione" className="ab-service-hero-crumbs">
                  <PageLink page="home">Home</PageLink><span aria-hidden>/</span>
                  <PageLink page="services">{productCatalog ? 'Catalogo' : 'Servizi'}</PageLink><span aria-hidden>/</span><span aria-current="page">{service.name}</span>
                </nav>
                <div data-service-field="eyebrow"><SectionEyebrow className="text-sm font-medium tracking-widest uppercase">{eyebrow}</SectionEyebrow></div>
                <h1 data-service-field="name" className="font-display">{service.name}</h1>
                {service.description && <p data-service-field="description" className="ab-service-hero-lead">{service.description}</p>}
                {(offer.price || offer.duration) && <div className="ab-service-hero-offer">
                  {offer.price && <p data-service-field="price" className="font-display ab-service-hero-price">{offer.price}</p>}
                  {offer.price && offer.duration && <span className="ab-service-hero-offer-rule" aria-hidden />}
                  {offer.duration && <p data-service-field="duration" className="ab-service-hero-duration ab-service-muted">
                    <Clock weight="regular" aria-hidden className="ab-service-hero-clock" />
                    <span>{offer.duration}</span>
                  </p>}
                </div>}
                {(SHOP.phone || estimate || gbp) && <div className="ab-service-hero-actions">
                  {(SHOP.phone || estimate) && <a
                    href={SHOP.phone ? `tel:${SHOP.phone}` : pageHref('estimate', {service: service.id})}
                    data-service-field={SHOP.phone ? "phoneText" : "action"}
                    data-btn-size={c.secondarySize || c.actionSize}
                    onClick={event => {
                      if (SHOP.phone) saveCallIntent({ service: service.id, shopName: SHOP.name, shopCity: SHOP.city })
                      else if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                        event.preventDefault()
                        navigate('estimate', {service: service.id})
                      }
                    }}
                    className="cd-primary ab-service-hero-call"
                  >
                    <ButtonIcon name={SHOP.phone ? c.secondaryIcon || c.actionIcon : c.actionIcon} fallback={SHOP.phone ? "call" : "arrow_outward"} />
                    {SHOP.phone ? callLabel : c.action || 'Richiedi un preventivo'}
                  </a>}
                  {gbp && <a className="ab-service-review-chip" href={gbp}>
                    {hasRating ? <><span><Star weight="fill" aria-hidden/> <strong>{String(SHOP.googleRating).replace('.', ',')} / 5</strong> · Google</span>
                      <small>{SHOP.googleReviewCount} {SHOP.googleReviewCount === '1' ? 'recensione' : 'recensioni'}</small></> : <span><MapPin aria-hidden/> Vedi su Google Maps</span>}
                  </a>}
                </div>}
              </div>
              {service.img && <div className="ab-service-hero-art" data-media-corners={corners}>
                <figure className="ab-service-hero-photo">
                  <img src={service.img} alt="" fetchPriority="high" />
                </figure>
              </div>}
            </div>
            {highlights.length > 0 && <ul className="ab-service-proof-bar ab-service-page-inner max-w-screen-xl mx-auto px-4 lg:px-8">
              {highlights.map(({ label: line, index: i }) => (
                <li key={i} className={offerHighlight(line) ? 'ab-service-proof-offer' : undefined}>
                  {offerHighlight(line)
                    ? <span className="ab-service-highlight-offer"><HighlightIcon icons={offer.highlightIcons} index={i} fallback={proofIcons[i]} />{line}</span>
                    : <><HighlightIcon icons={offer.highlightIcons} index={i} fallback={proofIcons[i]} /><span>{line}</span></>}
                </li>
              ))}
            </ul>}
          </div>
          {includes.length > 0 && <div data-service-field="includes" className="ab-service-includes ab-service-page-inner px-4 lg:px-8">
            <div className="ab-service-includes-split">
              <div className="ab-service-includes-copy">
                <h2 className="font-display">Cosa è incluso</h2>
                <ul>
                  {includes.map((line) => <li key={line} className="flex items-start gap-2.5"><span className="ab-include-check mt-0.5" aria-hidden><Check weight="bold" className="ab-proof-icon" /></span>{line}</li>)}
                </ul>
              </div>
              {includesPhoto && includesPhoto !== service.img && <figure className="ab-service-includes-art">
                <img src={includesPhoto} alt="" loading="lazy" />
              </figure>}
            </div>
          </div>}
        </div>
      </div>
    </>
  )
}
