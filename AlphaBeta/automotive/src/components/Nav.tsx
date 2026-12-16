import { inspectionDesign, brandLogo, generated, site, studio, panorama, hours, routedPages, pageHref, directoryPages, SectionContext } from '../lib/document'
import { useContext, useLayoutEffect, useRef, useState } from 'react'
import { Phone, List, X, Car, CalendarBlank } from '@phosphor-icons/react'
import { useRouter } from '../router'
import { SHOP, isShopOpen } from '../data/shop'
import type { Page } from '../router'

const NAV_LINKS: { label: string; page: Page }[] = [
  { label: 'Servizi', page: 'services' },
  { label: 'Area', page: 'area' },
  { label: 'Usato', page: 'stock' },
  { label: 'Preventivo', page: 'estimate' },
]

export default function Nav({title}: {title?:string}) {
  const { navigate, page: currentPage } = useRouter()
  const [open, setOpen] = useState(false)
  const fallbackLinks=inspectionDesign?NAV_LINKS.map(link=>link.page==='area'?{label:'Officina',page:'about' as Page}:link):NAV_LINKS
  const links=site.navigation?.length ? site.navigation.map(slug=>({page:slug as Page,label:directoryPages.find(p=>p.slug===slug)?.title || slug})) : routedPages ? directoryPages.filter(p=>['services','about','gallery','faq'].includes(p.slug)).map(p=>({page:p.slug as Page,label:p.title||p.slug})) : [...fallbackLinks.filter(link=>(!generated || link.page!=='estimate') && site.pages.some(page=>page.slug===link.page)),
    ...site.pages.filter(page=>page.slug.startsWith('page-')).map(page=>({page:page.slug as Page,label:page.title || page.slug}))]
  const menuLinks=panorama?links.filter(link=>link.page!=='estimate'):links
  const shopOpen = isShopOpen()
  const close = () => setOpen(false)
  const headerStyle = useContext(SectionContext)?.style
  const position = headerStyle?.headerPosition
  const surface = headerStyle?.surface
  const pinned = position !== 'normal' && position !== 'overlay'
  const pillMode = !panorama && (headerStyle?.menu === 'pills' || headerStyle?.menu === 'capsule')
  const insidePill = pillMode && (headerStyle?.brandPlacement === 'inside' || (headerStyle?.menu === 'capsule' && headerStyle?.brandPlacement !== 'outside'))
  const outsidePill = pillMode && !insidePill
  const overlay = !panorama && !pillMode && (surface === 'transparent' || position === 'overlay')
  const noBg = pillMode || overlay
  const headerMode = insidePill ? 'inside-pill' : outsidePill ? 'outside-pill' : overlay ? 'overlay' : undefined
  const grouped = pillMode
  const isActive = (slug: Page) => currentPage === slug || (currentPage === 'service-detail' && slug === 'services')
  const navRef = useRef<HTMLElement>(null)
  const [inlineCount, setInlineCount] = useState(menuLinks.length)
  const [moreOpen, setMoreOpen] = useState(false)
  useLayoutEffect(() => {
    if (!grouped) { setInlineCount(menuLinks.length); return }
    const nav = navRef.current
    const row = nav?.parentElement
    if (!nav || !row) return
    const fit = () => {
      const links = [...nav.querySelectorAll<HTMLElement>(':scope > a[data-menu-link]')]
      const more = nav.querySelector<HTMLElement>(':scope > .ab-nav-more')
      links.forEach(link => { link.hidden = false })
      if (more) more.hidden = true
      const styles = getComputedStyle(row)
      const gap = parseFloat(styles.columnGap) || 0
      const siblings = [...row.children].filter(child => child !== nav)
      const siblingWidth = siblings.reduce((sum, child) => sum + child.getBoundingClientRect().width, 0)
      const maxRow = getComputedStyle(row).width === 'auto' ? row.clientWidth : Math.max(row.clientWidth, (row.parentElement?.clientWidth || 0) - 32)
      const available = maxRow - siblingWidth - gap * siblings.length - (parseFloat(styles.paddingLeft) || 0) - (parseFloat(styles.paddingRight) || 0)
      let count = links.length
      const hide = (next: number) => { for (let i = next; i < links.length; i++) links[i].hidden = true }
      const contentWidth = () => {
        const items = [...nav.querySelectorAll<HTMLElement>(':scope > a[data-menu-link], :scope > .ab-nav-more')].filter(item => !item.hidden)
        const linkGap = parseFloat(getComputedStyle(nav).columnGap) || 0
        return items.reduce((sum, item) => sum + item.getBoundingClientRect().width, 0) + linkGap * Math.max(0, items.length - 1)
      }
      const room = () => getComputedStyle(nav).flexGrow !== '0' && nav.clientWidth > 0 ? nav.clientWidth : available
      hide(count)
      while (count > 1 && contentWidth() > room() + 1) { count -= 1; hide(count) }
      if (count < links.length && more) {
        more.hidden = false
        while (count > 1 && contentWidth() > room() + 1) { count -= 1; hide(count) }
      }
      setInlineCount(current => current === count ? current : count)
      if (count >= links.length) setMoreOpen(false)
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(row)
    return () => observer.disconnect()
  }, [grouped, menuLinks.length, headerStyle?.brandPlacement, headerStyle?.menu, headerStyle?.pillWidth])

  return (
    <header data-inspection-menu={inspectionDesign||undefined} data-header-mode={headerMode} className={`${noBg?(pinned?'fixed inset-x-0 top-0 ':'relative h-0 overflow-visible '):(pinned?'sticky top-0 ':'relative ')}${noBg?'bg-transparent border-transparent ':(surface?'':'bg-surface ')+'border-border '}z-50 border-b`}>
      <div className={panorama?'ab-menu-bar':'w-full px-6 lg:px-12'}>
        <div className="ab-nav-row flex items-center justify-between h-16">

          {/* Logo + city */}
          <a href={routedPages?pageHref('home'):'#home'}
            onClick={e => {e.preventDefault();navigate('home'); close() }}
            className="ab-wordmark flex items-center gap-3 shrink-0"
            aria-label={SHOP.name+" — torna alla home"}
          >
            {brandLogo ? <img className={inspectionDesign?"ab-site-logo cd-provider-logo":"ab-site-logo"} src={brandLogo} alt="" /> : inspectionDesign ? null : <div className="w-8 h-8 bg-accent flex items-center justify-center shrink-0">
              <Car size={17} weight="duotone" className="text-on-accent" />
            </div>}
            {inspectionDesign && brandLogo ? null : panorama ? <span className="ab-brand-label">
              {SHOP.city?.trim() && <span className="ab-brand-city">{SHOP.city.trim()}</span>}
              <span className="ab-brand-name">{title || SHOP.name}</span>
            </span> : <><span className="font-display text-[20px] leading-none text-ink">
              {inspectionDesign && (title||SHOP.name)!=='AutoRepair' ? title||SHOP.name : generated ? title || SHOP.name : <>Auto<span className="text-accent-ink">Repair</span></>}
            </span>
            <span className="hidden sm:block text-muted text-sm">{SHOP.city}</span></>}
          </a>

          {/* Desktop nav */}
          <nav ref={navRef} className={(site.navigation?.length?'ab-custom-nav ':'')+(routedPages?'hidden lg:flex':'hidden md:flex')+' items-center gap-8'} aria-label="Navigazione principale">
            {menuLinks.map(({ label, page }, index) => (
              <a href={routedPages?pageHref(page):'#'+page}
                key={page} data-menu-link aria-current={isActive(page)?'page':undefined}
                hidden={grouped && index >= inlineCount ? true : undefined}
                onClick={e => {e.preventDefault();navigate(page)}}
                className={`text-sm font-medium tracking-widest uppercase transition-colors ${
                  isActive(page) ? 'text-accent-ink' : 'text-ink hover:text-accent-ink'
                }`}
              >
                {site.pages.find(p=>p.slug===page)?.title || label}
              </a>
            ))}
            {grouped && <div className="ab-nav-more" hidden={inlineCount >= menuLinks.length ? true : undefined}>
              <button type="button" data-active={menuLinks.slice(inlineCount).some(({ page }) => isActive(page)) || undefined} aria-expanded={moreOpen} aria-haspopup="true" onClick={() => setMoreOpen(open => !open)}>Altro</button>
              {moreOpen && <div className="ab-nav-more-list" role="menu">
                {menuLinks.slice(inlineCount).map(({ label, page }) => (
                  <a href={routedPages?pageHref(page):'#'+page} key={page} role="menuitem" aria-current={isActive(page)?'page':undefined} onClick={e => {e.preventDefault();navigate(page);setMoreOpen(false)}}>
                    {site.pages.find(p=>p.slug===page)?.title || label}
                  </a>
                ))}
              </div>}
            </div>}
          </nav>

          {/* Desktop right — call · hours · one blue button */}
          {!panorama && !inspectionDesign && <div className={(routedPages?'hidden lg:flex':'hidden md:flex')+' items-center gap-5'}>
            {SHOP.phone && <a
              href={`tel:${SHOP.phone}`}
              className="flex items-center gap-2 text-sm text-ink hover:text-accent-ink transition-colors"
            >
              <Phone size={15} weight="duotone" />
              <span className="font-medium">{SHOP.phoneDisplay}</span>
            </a>}
            <div className="text-xs text-muted leading-tight text-right">
              <div>
                <span className={`font-medium ${shopOpen===null ? 'text-muted' : shopOpen ? 'text-green-700' : 'text-alert'}`}>
                  {shopOpen===null ? (studio&&hours.openingHours?'Orari indicati in fondo alla pagina':'Orari da confermare') : shopOpen ? '● Aperto' : '● Chiuso'}
                </span>
              </div>
              {!generated && <div>Lun–Sab 08–18:30</div>}
            </div>
            <button
              data-static-href={import.meta.env.SSR ? './estimate.html' : undefined} onClick={() => navigate('estimate')}
              className="bg-accent text-on-accent px-5 py-2.5 text-xs font-medium tracking-widest uppercase hover:bg-accent-hover hover:text-on-accent-hover transition-colors"
            >
              Preventivo
            </button>
          </div>}

          {inspectionDesign&&<a className="ab-book-visit" href="#estimate" onClick={e=>{e.preventDefault();navigate('estimate');close()}}>
            <CalendarBlank size={20} aria-hidden="true"/><span>Prenota</span>
          </a>}
          {/* Mobile hamburger */}
          <button
            className={(routedPages?'lg:hidden':'md:hidden')+' p-2 text-ink'}
            onClick={() => setOpen(!open)}
            aria-label={open ? 'Chiudi menu' : 'Apri menu'}
            aria-expanded={open}
          >
            {open ? <X size={24} weight="bold" /> : <List size={24} weight="bold" />}
          </button>
        </div>

        {panorama && <div className="ab-menu-tools"><a className="ab-quote-cta" href={pageHref('estimate')} onClick={e=>{e.preventDefault();navigate('estimate');close()}}>Preventivo</a></div>}
        {/* Mobile menu */}
        {(open || import.meta.env.SSR) && (
          <div hidden={import.meta.env.SSR || undefined} className={(routedPages?'lg:hidden':'md:hidden')+' ab-mobile-links border-t border-border py-2 pb-4'}>
            <nav className="flex flex-col" aria-label="Menu mobile">
              {menuLinks.map(({ label, page }) => (
                <a href={routedPages?pageHref(page):'#'+page}
                  key={page} aria-current={isActive(page)?'page':undefined}
                  onClick={e => {e.preventDefault();navigate(page);close()}}
                  className="text-left px-2 py-3.5 text-sm font-medium tracking-widest uppercase text-ink border-b border-border last:border-0 hover:text-accent-ink transition-colors"
                >
                  {site.pages.find(p=>p.slug===page)?.title || label}
                </a>
              ))}
            </nav>
            {!panorama && !inspectionDesign && <div className="mt-4 px-2 flex flex-col gap-3">
              {SHOP.phone && <a
                href={`tel:${SHOP.phone}`}
                className="flex items-center gap-2 text-sm text-ink"
                onClick={close}
              >
                <Phone size={15} weight="duotone" />
                <span className="font-medium">{SHOP.phoneDisplay}</span>
                <span className={`ml-auto text-xs font-medium ${shopOpen===null ? 'text-muted' : shopOpen ? 'text-green-700' : 'text-alert'}`}>
                  {shopOpen===null ? (studio&&hours.openingHours?'Orari indicati in fondo alla pagina':'Orari da confermare') : shopOpen ? '● Aperto' : '● Chiuso'}
                </span>
              </a>}
              <button
                data-static-href={import.meta.env.SSR ? './estimate.html' : undefined} onClick={() => { navigate('estimate'); close() }}
                className="w-full bg-accent text-on-accent py-3 text-sm font-medium tracking-widest uppercase"
              >
                Preventivo
              </button>
            </div>}
          </div>
        )}
      </div>
    </header>
  )
}
