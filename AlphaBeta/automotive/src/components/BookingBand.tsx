import { CalendarCheck, FileText, ChatCircleText } from '@phosphor-icons/react'
import {photo,site,type Section} from '../lib/document'
import SectionEyebrow from './SectionEyebrow'
import { HighlightIcon, ButtonIcon } from './ServiceSection'
import { PageLink, type Page } from '../router'

export function BookingLayout({section}:{section:Section}){
  const c=section.content,art=section.media[0],icons=[CalendarCheck,FileText,ChatCircleText]
  return <section id={section.id} className={'ws-booking '+section.layout.mode} data-promo={section.purpose==='maintenance-cta'||undefined} data-outfit={site.theme['font-display'].includes('Outfit')||undefined} aria-labelledby={section.id+'-title'}>
    <div className="ws-booking-copy">
      {c.eyebrow&&<SectionEyebrow className="ab-kicker">{c.eyebrow}</SectionEyebrow>}
      <h2 id={section.id+'-title'}>{c.title}</h2>{c.body&&<p>{c.body}</p>}
      {c.highlights&&<ul>{c.highlights.split('·').filter(t=>t.trim()).slice(0,4).map((text,i)=>{const Icon=icons[i%icons.length];return <li key={i}><HighlightIcon icons={c.highlightIcons} index={i} fallback={Icon}/>{text.trim()}</li>})}</ul>}
      <div className="ws-booking-actions">
        {c.action&&c.target&&<PageLink page={c.target as Page} data-btn-size={c.actionSize}>{c.action}<ButtonIcon name={c.actionIcon} fallback="arrow_forward"/></PageLink>}
        {c.secondary&&c.secondaryTarget&&<PageLink page={c.secondaryTarget as Page} data-btn-size={c.secondarySize}>{c.secondary}<ButtonIcon name={c.secondaryIcon} fallback="none"/></PageLink>}
      </div>
    </div>
    {art&&<div className="ws-booking-image"><img src={photo(art.asset)} alt={art.caption} loading="lazy"/></div>}
  </section>
}
