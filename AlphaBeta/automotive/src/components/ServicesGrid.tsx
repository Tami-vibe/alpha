import { sectionHeadingId } from '../lib/sectionLayouts'
import { generated, globalDesign, panorama } from '../lib/document'
import { serviceCardCopy } from '../../../platform/ui/sections.json'
import { Section } from '../lib/document'
import {
  Wrench, Disc, Tire, Desktop, ClipboardText,
  Wind, Lightning, Waves, Funnel, Drop, BatteryFull, WaveTriangle,
  Car, Hammer, PaintBrush, CarProfile, SquareHalf,
} from '@phosphor-icons/react'
import ServiceSection from './ServiceSection'
import { SERVICES } from '../data/shop'
import { useRouter } from '../router'

export const SERVICE_ICONS: Record<string, React.ElementType> = {
  lamiera: Hammer, verniciatura: PaintBrush, pdr: CarProfile, cristalli: SquareHalf,
  tagliando:      Wrench,
  freni:          Disc,
  gomme:          Tire,
  diagnosi:       Desktop,
  revisione:      ClipboardText,
  clima:          Wind,
  elettrico:      Lightning,
  ammortizzatori: Waves,
  filtri:         Funnel,
  olio:           Drop,
  batteria:       BatteryFull,
  scarico:        WaveTriangle,
}

export default function ServicesGrid({section}: {section:Section}) {
  const { navigate, page } = useRouter()
  const directory=(panorama||globalDesign)&&page==='services'&&section.variant!=='section'
  const angled=globalDesign&&section.layout.mode==='angled-photo'
  const showPhotos=globalDesign ? section.content.cardMedia==='photo' : section.style?.cardMedia==='photo'||directory&&section.style?.cardMedia!=='icon'
  const compact=globalDesign&&section.layout.mode==='service-cards'
  const copy={...serviceCardCopy,...section.content}
  const services=showPhotos||angled?SERVICES.map(s=>({...s,image:s.img})):SERVICES
  const items=compact&&!generated&&!directory&&copy.courtesyTitle ? [...services,{
    id:'courtesy',name:copy.courtesyTitle,short:copy.courtesyText,recommendedIcon:'car',destination:'estimate'
  }]:services
  const open = (id: string) => navigate('service-detail', { id })
  return <ServiceSection id={section.id} items={items} headingId={sectionHeadingId(section.id,'services')}
    angled={angled} highlights={compact?copy:undefined} rows={1} showDescription={directory} icons={SERVICE_ICONS} fallbackIcon={Wrench}
    heading={section.content.title||''} eyebrow={section.content.eyebrow || (panorama?'':"Cosa facciamo")} subtitle={compact?copy.body:panorama||globalDesign?section.content.body:undefined} arrowGlyph={section.content.arrowGlyph} itemAction={globalDesign?section.content.linkText||'Scopri':'Scopri'} onOpen={open}
    more={!directory && services.length > 8 ? { label: 'Tutti i servizi', activate: () => navigate('services') } : undefined}
    info={angled || compact || generated || directory ? undefined : { id: 'courtesy', icon: Car, name: 'Auto di cortesia', short: 'Disponibile mentre la tua è in officina' }} />
}
