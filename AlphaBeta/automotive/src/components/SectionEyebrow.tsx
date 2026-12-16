import {useContext} from 'react'
import {globalDesign, SectionContext} from '../lib/document'

export default function SectionEyebrow({children, className, field='eyebrow'}:{
  children: string; className: string; field?: 'eyebrow'|'mapEyebrow'|'areaEyebrow'
}){
  const section=useContext(SectionContext)
  if(!globalDesign)return <><div className="w-8 h-px bg-accent" aria-hidden/><span className={className}>{children}</span></>
  const key=section?.purpose==='workshop-contact'?field:'eyebrow'
  const text=section?.content[key]??children
  return text?<span className={'cd-eyebrow '+className} data-eyebrow-field={key}>{text}</span>:null
}

export function WorkshopHeading({section}:{section:import('../lib/document').Section}){
  const {eyebrow,title,body}=section.content
  return <div className="ws-heading">
    {eyebrow&&<SectionEyebrow className="ab-kicker">{eyebrow}</SectionEyebrow>}
    <h2 id={section.id+'-heading'}>{title}</h2>
    {body&&<p>{body}</p>}
  </div>
}
