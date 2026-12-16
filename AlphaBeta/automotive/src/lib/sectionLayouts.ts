import './sectionLayouts.css'
import { globalDesign, site } from './document'

import { sections, chiavariServiceLayouts, workshopLayouts } from '../../../platform/ui/sections.json'

export function sectionLayoutProps(id: string, type: keyof typeof sections) {
  const base=sections[type].layouts
  const layouts: string[] = globalDesign&&type==='services'?[...base,...chiavariServiceLayouts]:base
  const block = site.pages.flatMap(p=>p.sections).find(section => section.id === id)
  if(globalDesign && block){
    const group=workshopLayouts.find(g=>g.type===type && (g.purpose||'')===(block.purpose||''))
    if(group)return {id,'data-section':type,'data-eyebrow':block.content.eyebrowStyle||'plain',
      'data-layout':block.layout.mode,'data-layout-options':JSON.stringify([...base,...group.modes])}
  }
  const value=block?.layout.mode
  return {
    id,
    'data-section': type,
    'data-eyebrow':block?.content.eyebrowStyle||'plain',
    'data-layout': value && layouts.includes(value) ? value : 'original',
    'data-layout-options': JSON.stringify(layouts),
  }
}

// Preserve published anchors for the original recipe and give repeatable sections unique labels.
export function sectionHeadingId(id: string | undefined, type: string) {
  return !id || id === 'home-'+type ? type+'-heading' : id+'-heading'
}
