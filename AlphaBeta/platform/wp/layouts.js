// Compatible section modes come from the same registry as the AlphaBeta editor.
wp.hooks.addFilter('editor.BlockEdit','alphabeta/recipe-layout',Base=>props=>{
  const el=wp.element.createElement;
  const classes=(props.attributes.className||'').split(/\s+/);
  const owner=classes.find(c=>c.startsWith('ab-owner-'))?.slice('ab-owner-'.length)
  if(owner&&props.name==='core/group'&&props.isSelected){
    const section=wp.data.select('core/block-editor').getBlocks(props.clientId)[0]
    const innerClasses=(section?.attributes.className||'').split(/\s+/)
    const serviceCards=owner==='services'&&innerClasses.includes('ab-service-cards')
    const grid=innerClasses.some(c=>['ab-gallery-grid','ab-night-grid'].includes(c))
    const descendants=wp.data.select('core/block-editor').getClientIdsOfDescendants([props.clientId]).map(id=>wp.data.select('core/block-editor').getBlock(id)).filter(Boolean)
    const hasClass=name=>descendants.some(b=>b.attributes.className?.split(/\s+/).includes(name))
    const hasButton=descendants.some(b=>b.name==='core/button')||hasClass('ab-quote-cta')||hasClass('ab-footer-invite')
    const supports=key=>{
      if(key==='heroButtons')return false
      if(key==='heroSecondary')return owner==='hero'&&hasClass('ab-secondary')
      if(key==='ctaIcon'||key==='ctaDisplay')return hasButton&&!(key==='ctaDisplay'&&owner==='hero')
      if(key==='ctaSecondary')return hasClass('kit-actions')&&descendants.some(b=>b.attributes.className==='kit-actions'&&b.innerBlocks.length>1)
      if(key==='detailIcon')return serviceCards||hasClass('kit-proof')||hasClass('kit-process')||hasClass('kit-faq')||hasClass('ab-rating')||hasClass('kit-score')||hasClass('ab-benefit-reasons')
      if(['overlayTint','overlayAlpha','overlayAngle'].includes(key))return hasClass('ab-feature-art')&&innerClasses.some(v=>['ab-immersive','ab-marketing','ab-spotlight'].includes(v))||hasClass('kit-promotion')||hasClass('kit-final-cta')
      return true
    }
    const controls=Object.entries(window.abDesignControls||{}).filter(([key,c])=>supports(key)&&key!=='footerLayout'&&!(key==='logoDivider'&&classes.includes('ab-site-section'))&&(key!=='aboutMode'||classes.includes('ab-purpose-about-story'))&&!(key==='composition'&&classes.includes('ab-purpose-about-story'))&&(key!=='cardMedia'||serviceCards)&&c.types.includes(owner))
    const picks=controls.map(([key,c])=>{
      const prefix='design-'+key+'-',active=classes.find(name=>name.startsWith(prefix))
      return el(wp.components.SelectControl,{key,label:c.label,value:key==='serviceColumns'&&!grid?'default':active?.slice(prefix.length)||(key==='sectionDivider'&&classes.includes('design-logoDivider-visible')?'full':'default'),
        options:(key==='serviceShade'?['0','100','200','300','400','default','600','700','800','900']:['default',...c.values]).map(value=>({value,label:key==='sectionDivider'?({default:'None',full:'Full width',boxed:'Content boxed'}[value]):key==='aboutMode'?(value==='gallery'?'Image gallery':'Profile'):key==='serviceHover'?(value==='fill'?'Fill with icon color':'Outline'):key==='serviceShade'?(value==='default'?'500 · Brand':value):({default:'Default',soft:'Soft square',round:'Rounded',photo:'Image'}[value]||value[0].toUpperCase()+value.slice(1))})),
        onChange:value=>{
          if(key==='serviceColumns'&&value!=='default'&&!grid&&serviceCards){
            const modes=window.abSectionLayouts.services
            const keep=innerClasses.filter(name=>!modes.some(mode=>name==='ab-'+mode))
            wp.data.dispatch('core/block-editor').updateBlockAttributes(section.clientId,{className:[...keep,'ab-gallery-grid'].join(' ')})
          }
          props.setAttributes({className:[...classes.filter(name=>!name.startsWith(prefix)&&!(key==='sectionDivider'&&name.startsWith('design-logoDivider-'))),...(value==='default'?[]:[prefix+value])].join(' ')})
        }})
    })
    return el(wp.element.Fragment,null,el(Base,props),el(wp.blockEditor.InspectorControls,null,el(wp.components.PanelBody,{title:'Section design'},...picks)))
  }
  const pattern=['process','faq','concerns'].find(t=>classes.includes('kit-'+t))
  if(pattern&&props.name==='core/group'&&props.isSelected){
    const modes=window.abSectionLayouts[pattern==='concerns'?'faq':pattern]||[]
    return el(wp.element.Fragment,null,el(Base,props),el(wp.blockEditor.InspectorControls,null,el(wp.components.PanelBody,{title:'Section layout'},el(wp.components.SelectControl,{
      label:'Layout',value:classes.find(c=>c.startsWith('kit-layout-'))?.slice(11)||'original',options:modes.map(value=>({value,label:({timeline:'Connected steps',stacked:'Vertical list',original:'Columns'}[value]||value)})),
      onChange:value=>props.setAttributes({className:[...classes.filter(c=>!c.startsWith('kit-layout-')),'kit-layout-'+value].join(' ')})
    }))))
  }
  const section=Object.keys(window.abSectionLayouts).find(k=>classes.includes('ab-'+k));
  const eyebrow=classes.find(c=>c.startsWith('ab-eyebrow-'))
  if(props.name!=='core/group'||!props.isSelected||(!section&&!eyebrow))return el(Base,props);
  const modes=window.abSectionLayouts[section]||[];
  const active=classes.includes('ab-marketing')?'marketing':modes.find(m=>classes.includes('ab-'+m))||'original';
  return el(wp.element.Fragment,null,el(Base,props),el(wp.blockEditor.InspectorControls,null,
    el(wp.components.PanelBody,{title:'Section appearance'},eyebrow&&el(wp.components.SelectControl,{label:'Section label style',value:eyebrow.slice(11)||'plain',options:['plain','filled','outline','none'].map(value=>({value,label:value})),onChange:value=>props.setAttributes({className:[...classes.filter(c=>c!==eyebrow),'ab-eyebrow-'+value].join(' ')})}),modes.length>1&&el(wp.components.SelectControl,{
      label:'Layout',value:active,options:modes.map(value=>({value,label:value.replaceAll('-',' ')})),
      onChange:mode=>props.setAttributes({className:[...classes.filter(c=>!modes.some(m=>c==='ab-'+m)),'ab-'+mode].join(' ')})
    }))));
});

if(window.abLocationAvailable)wp.blocks.registerBlockType('alphabeta/location',{
  apiVersion:3,title:'Business location',category:'widgets',icon:'location-alt',
  attributes:Object.fromEntries(Object.entries({lat:'',lng:'',zoom:'6',radius:'0',provider:'atlas',label:'Sede'}).map(([key,value])=>[key,{type:'string',default:value}])),
  edit:({attributes,setAttributes})=>{
    const el=wp.element.createElement
    return el('div',wp.blockEditor.useBlockProps(),el('strong',{},'Business location'),
      ...Object.entries({lat:'Latitude',lng:'Longitude',zoom:'Zoom (2–18)',radius:'Service radius (km)'}).map(([key,label])=>el(wp.components.TextControl,{key,label,value:attributes[key],onChange:value=>setAttributes({[key]:value})})),
      el(wp.components.SelectControl,{label:'Map provider',value:attributes.provider,options:[{value:'atlas',label:'Offline regional atlas'},{value:'osm',label:'OpenStreetMap street tiles (online)'}],onChange:provider=>setAttributes({provider})}))
  },save:()=>null
})

for(const [type,title] of [['request','Workshop request'],['consent','Cookie preferences']]){
  const name='alphabeta/'+type,el=wp.element.createElement
  wp.blocks.registerBlockType(name,{
    apiVersion:3,title,category:'widgets',icon:type==='request'?'feedback':'privacy',
    attributes:{intro:{type:'string'}},
    edit:({attributes,setAttributes})=>el('div',wp.blockEditor.useBlockProps({className:'ab-functional-preview'}),
      el(wp.blockEditor.InspectorControls,null,el(wp.components.PanelBody,{title},
        el(wp.components.TextareaControl,{label:'Introductory text',value:attributes.intro??'',onChange:intro=>setAttributes({intro})}))),
      el(wp.serverSideRender,{block:name,attributes})),
    save:()=>null
  })
}
