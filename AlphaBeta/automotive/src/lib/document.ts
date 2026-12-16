import {createContext} from 'react'
import seed from '../../../recipes/automotive.json'

export type Section = {
  purpose?: string
  placement?: string; style?: Record<string,string>; hidden?: boolean; variant?: string; id: string; type: string; layout: {mode: string; details?:string}
  content: {eligibility?:string;mediaCorners?:'square'|'soft'|'round';actionIcon?:string;actionSize?:string;secondaryIcon?:string;secondarySize?:string;footerBadge?:string;social?:string;footerHighlights?:string;facebook?:string;instagram?:string;youtube?:string;mapProvince?:string;saleGraphic?:string;discountTone?:string;offerTone?:string;discount?:string;oldPrice?:string;salePrice?:string;validity?:string;highlights?:string;highlightIcons?:string;stepShape?:string;stepSize?:string;socialStyle?:string;concernIcon?:string;benefitDesign?:string; highlightTitle?:string; partsLabel?:string; timeLabel?:string; serviceLabel?:string; courtesyTitle?:string; courtesyText?:string; factLayout?:string;factSource?:string;factHeading?:string;cardMedia?:string;iconBackdrop?:string;iconAlign?:string;iconSize?:string;linkText?:string;linkArrow?:string;columns?:string;alignment?:string;mapEyebrow?:string;areaEyebrow?:string;companyPosition?:string;companyIcon?:string;addressIcon?:string;phoneIcon?:string;hoursIcon?:string;heroButtons?:string;sectionVideo?:string;introTitle?:string;introBody?:string;highlight?:string;specialtyOne?:string;specialtyTwo?:string;detailOne?:string;detailTwo?:string;arrowGlyph?:string;companyDetails?:string;heroLead?:string;brands?:string;secondaryTarget?:string; secondary?:string; trust?:string; info?:string; rating?:string; partners?:string; clip?:string; eyebrowStyle?:string; presentation?:string; title?: string; eyebrow?: string; body?: string; action?: string; target?: string; lat?:string; lng?:string; zoom?:string; radius?:string; provider?:string;notice?:string;phoneText?:string}
  cards?: {rating?:string;initials?:string;source?:string;image?:string;title?:string;body?:string;icon?:string}[]
  items?: {title:string; body:string}[]
  media: {kind?:string;id?: string; asset: string; caption: string; partner?: string}[]
}
export type PatternNode={kind:string;class?:string;text?:string;ref?:string;children?:PatternNode[]}
export type FooterLink = { Slug:string; Label:string }
type FooterDirectory = { Theme:string; Copyright:string; Services:FooterLink[]|null; AllServices:FooterLink[]|null; Guides:FooterLink[]|null; Pages:FooterLink[]|null; Policies:FooterLink[]|null; Hours:string[]|null; Sample:boolean }
type Site = Omit<typeof seed, 'pages'> & { footerDirectory?:FooterDirectory; patterns?:Record<string,PatternNode>;navigation?: string[]; brand?: Record<string,string>; requestEndpoint?:string; uploads?: Record<string,string>; pages: {slug: string; title?:string; sections: Section[]}[] }
export let site!:Site
export const SectionContext=createContext<Section|null>(null)
export let inspectionDesign=false,globalDesign=false,chiavari=false,studio=false,premium=false,editorial=false,panorama=false,routedPages=false,productCatalog=false,generated=false
export let hours:Site['data']['shop'] & {sampleHours?:string;openingHours?:string;specialties?:string}
export let directoryPages:Site['pages'],home:Site['pages'][number],brandLogo:string|undefined
export const footerPages=['estimate','reviews','accessibility','privacy','cookies','terms']
export function pageHref(slug:string,params:Record<string,string>={}){
  const file=slug==='home'?'index':slug==='service-detail'&&params.id?'service-'+params.id:slug
  const query=new URLSearchParams(params)
  if(slug==='service-detail')query.delete('id')
  return './'+encodeURIComponent(file)+'.html'+(query.size?'?'+query:'')
}
export const homeSection = (type: string) => home.sections.find(section => section.type === type)!
const photos = import.meta.glob('../assets/photos/*.jpg', { eager: true, import: 'default' }) as Record<string, string>
export const photo = (name: string) => site.uploads?.[name] || photos['../assets/photos/' + name]
export function applyDocument(next:Site) {
  if(site && !import.meta.env.SSR)for(const key of Object.keys(site.theme))if(!(key in next.theme))document.documentElement.style.removeProperty('--'+key)
  site=next
  const data=site.data as typeof site.data & {chiavariInspection?:number;chiavariDesign?:number;chiavariOutline?:number;designEdition?:number;pageRoutes?:number;productCatalog?:boolean;generated?:boolean}
  const tokens:Record<string,string>=site.theme
  chiavari=data.chiavariOutline===1
  globalDesign=chiavari&&data.chiavariDesign===1
  inspectionDesign=globalDesign&&data.chiavariInspection===1
  studio=Boolean(data.designEdition);premium=data.designEdition===2
  panorama=premium&&tokens['ab-composition']==='panorama';editorial=premium&&tokens['ab-composition']==='editorial'
  routedPages=Boolean(data.pageRoutes);productCatalog=Boolean(data.productCatalog);generated=Boolean(data.generated)
  hours=data.shop;directoryPages=site.pages.filter(p=>p.slug!=='service-detail');home=site.pages.find(p=>p.slug==='home')!
  const logo=site.brand?.[tokens['ab-website-theme']==='dark'?'dark':'light']||site.brand?.light||site.brand?.dark
  brandLogo=logo?photo(logo):undefined
  if(import.meta.env.SSR)return
  for(const [key,value] of Object.entries(tokens))document.documentElement.style.setProperty('--'+key,value)
  const dark=tokens['ab-website-theme']==='dark'
  for(const [name,on] of Object.entries({'ab-panorama':panorama,'ab-reading':editorial,'ab-premium':premium,'ab-studio':studio,'ab-site-dark':dark,'ab-mobile-default':['24px','48px'].includes(tokens['ab-mobile-space'])}))document.documentElement.classList.toggle(name,on)
  let icon=document.querySelector<HTMLLinkElement>('link[data-brand-favicon]')
  if(site.brand?.favicon){
    if(!icon){icon=document.createElement('link');icon.rel='icon';icon.dataset.brandFavicon='';document.head.append(icon)}
    icon.href=photo(site.brand.favicon)
  }else icon?.remove()
}
applyDocument(import.meta.env.SSR ? seed as Site : JSON.parse(document.getElementById('website-document')!.textContent!))

// Supply the same bundled asset URLs to the editor's media inspector.
if(!import.meta.env.SSR && document.querySelector('[name=canvas-page]')){
  const catalog=document.createElement('script')
  catalog.type='application/json'
  catalog.id='editor-photos'
  catalog.textContent=JSON.stringify({...Object.fromEntries(Object.entries(photos).map(([key,value])=>[key.split('/').pop(),value])),...Object.fromEntries(Object.entries(site.uploads||{}).filter(([,v])=>v.startsWith('data:image/')))})
  document.head.append(catalog)
}
