const $ = id => document.getElementById(id)
const endpoint = '/api/projects/'+encodeURIComponent(location.pathname.split('/').pop())
const frame=$('canvas'), status=$('status')
let heroDataLayouts=[],chiavariControls={},homeOrder=[],previewKeys=[],premiumTokens, premiumLayouts, cardIcons, presets, controls, library, families, saved, draft, template, page='home', selected='', restore=0, groups=[], queue=Promise.resolve()
let automotiveIcons={}, buttonIcons={}, socialNetworks={}, socialDraft=[], workshopServices=[], serviceCardCopy={}, chiavariServiceLayouts=[], workshopLayouts=[],pulseProvinces={}
let designOpen=false, photos={}
const labels={presentation:'Hero media',slideshow:'Image slideshow',video:'Video · illustrated brake disc',provider:'Map provider',atlas:'Offline regional atlas',osm:'OpenStreetMap street tiles (online)',lat:'Latitude',lng:'Longitude',zoom:'Map zoom (2–18)',radius:'Service radius (km)',title:'Heading',body:'Description',eyebrow:'Section label',action:'Button text',target:'Button destination',legalName:'Legal name',name:'Name',city:'City',phone:'Phone',lamiera:'Riparazione lamiera',verniciatura:'Verniciatura',pdr:'Piccole ammaccature',cristalli:'Cristalli auto',piva:'VAT number',address:'Street address',tagline:'Tagline',short:'Card summary',description:'Detail page text','font-display':'Heading font','font-body':'Body font',original:'Original',split:'Split',centered:'Centered','two-column':'Two columns','three-column':'Three columns',alternating:'Alternating list',stacked:'Stacked',estimate:'Quote form',services:'Services'}
Object.assign(labels,{'booking-angle':'Booking · angled photo','booking-inset':'Booking · rounded photo','footer-midnight':'Dark automotive footer','footer-white':'White automotive footer',footerBadge:'Badge text',footerHighlights:'Highlights · separate with a middle dot',facebook:'Facebook profile URL',instagram:'Instagram profile URL',youtube:'YouTube channel URL','pulse-contact':'Pulse Italy · map and contact card','offer-light':'Promotion · white','offer-dark':'Promotion · dark',salePrice:'Offer price',oldPrice:'Previous price',validity:'Validity line',mapEyebrow:'Map eyebrow',areaEyebrow:'Service area eyebrow',immersive:'Full-viewport media',spotlight:'Centered overlay',default:'Default',screen:'Full viewport',mist:'Soft tint',ink:'Dark ink',paper:'Light paper',display:'Display',lifted:'Raised',image:'Single image',eyebrowStyle:'Section label style',plain:'Plain text',filled:'Filled pill',outline:'Outlined pill',none:'Hidden',sampleHours:'Illustrative hours · unconfirmed',openingHours:'Confirmed opening hours',original:'Default'})
Object.assign(labels,{arrow_forward:'Arrow',arrow_outward:'Diagonal arrow',chevron_right:'Chevron',east:'Long arrow',arrow_right_alt:'Slim arrow',calendar_month:'Calendar',call:'Phone',play_arrow:'Play',arrow_downward:'Down arrow',expand_more:'Down chevron',add:'Plus',actionIcon:'Button icon',secondaryIcon:'Second button icon',actionSize:'Button text size',secondarySize:'Second button text size'});
Object.assign(labels,{'workshop-mosaic':'Workshop photo mosaic','photo-steps':'Photo sequence','trust-facts':'Four trust facts','trust-photo':'Trust facts with photo','review-cards':'Review cards','review-quotes':'Editorial quotes','concern-list':'Expandable concerns','quote-photo':'Services and estimate','angled-photo':'Angled photo cards','service-cards':'Service cards & highlights',highlightTitle:'Strip heading',partsLabel:'Parts label',timeLabel:'Timing label',serviceLabel:'Service label',courtesyTitle:'Courtesy car title',courtesyText:'Courtesy car description',marketing:'Marketing hero',secondary:'Second button text',trust:'Trust strip',rating:'Review score and source',partners:'Partner or brand strip',info:'Business information row',clip:'Video clip',headlight:'Headlamp detail',video:'MP4 video','brake-disc':'Illustrated brake disc','gallery-grid':'Image cards · 3 columns','four-up':'Image cards · 4 columns',rail:'Service carousel','night-grid':'Dark image cards',pills:'Menu bar',capsule:'Logo inside navigation',overlay:'Over the Hero',mapFrame:'Map arrangement'})
Object.assign(labels,{uppercase:'ALL CAPS',sentence:'First letter uppercase',inside:'Inside pill',outside:'Outside pill'})
const fontNames={"'Outfit', sans-serif":'Outfit',"'Roboto', sans-serif":'Roboto','Georgia, serif':'Georgia','system-ui, sans-serif':'System sans'}
labels.notice='Notice under the description';labels.price='Price shown on the page';labels.duration='Time needed';labels.includes='What is included · one per line';labels.phoneText='Call button text';labels['workshop-meter']='Battery inspection';labels.detail='Service detail page'
Object.assign(labels,{gbpUrl:'Google Maps listing URL',googleRating:'Google rating from the listing (1–5)',googleReviewCount:'Review count on the listing'})
labels.specialties='Specialties or service categories'
const labelFor=key=>labels[key]||fontNames[key]||key.charAt(0).toUpperCase()+key.slice(1)
const pageNames={faq:'FAQ','comune-detail':'Town page','service-detail':'Service details'}
const pageLabel=slug=>draft?.pages?.find(p=>p.slug===slug)?.title||pageNames[slug]||labelFor(slug)
function showPanel(name){
  document.body.dataset.panel=name
  document.querySelectorAll('.mobile-nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.panel===name))
}
function showDesign(open){
  if(designOpen!==open)$('settings').scrollTop=0
  designOpen=open
  $('inspector').hidden=open;$('theme').hidden=!open
  $('propsTab').setAttribute('aria-pressed',!open);$('designTab').setAttribute('aria-pressed',open)
}
$('propsTab').onclick=()=>showDesign(false);$('designTab').onclick=()=>showDesign(true)
document.querySelectorAll('.mobile-nav button').forEach(b=>b.onclick=()=>showPanel(b.dataset.panel))
let viewport=matchMedia('(max-width:760px)').matches?390:1440
let past=[],future=[],inspectorTab='Content'
const uid = prefix => prefix+'-'+crypto.randomUUID().slice(0,12)
const dirty = () => groups.length>0 || restore>0
const modePicker=$('editingMode')
modePicker.value=localStorage.getItem('ab-editor-mode')==='advanced'?'advanced':'simple'
const advancedMode=()=>modePicker.value==='advanced'
modePicker.onchange=()=>{localStorage.setItem('ab-editor-mode',modePicker.value);render()}
const placement=b=>b.placement||(b.type==='header'?'top':'bottom')
const currentPage = () => draft.pages.find(p=>p.slug===page)
const blocks = () => [...draft.sharedSections,...currentPage().sections]
const block = () => blocks().find(s=>s.id===selected)
const element = (tag,text) => {const el=document.createElement(tag);el.textContent=text??'';return el}
function options(select,rows,value){
  select.replaceChildren(...rows.map(([key,label])=>new Option(label,key)))
  if(value!==undefined)select.value=value
}
async function api(path='',body){
  const r=await fetch(endpoint+path,body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  const data=await r.json()
  if(!r.ok)throw Error(data.error||'Project request failed.')
  return data
}
function run(task){queue=queue.then(task).catch(e=>{status.dataset.state='error';status.textContent=e.message});return queue}
function payload(next=groups,rev=restore){return {baseRevision:saved.revision,restoreRevision:rev,edits:next.flat()}}
async function stage(next,rev=restore,remember=true){
  const d=await api('/editor/draft',payload(next,rev))
  if(remember){past.push({groups,restore});future=[]}
  groups=next;restore=rev;draft=d;render()
}
function change(...ops){return run(()=>{
  const last=groups.at(-1),a=ops[0],b=last?.[0]
  const sameField=ops.length===1&&last?.length===1&&['text','entry','business','pattern-card'].includes(a.operation)&&
    ['operation','section','page','index','key'].every(k=>a[k]===b[k])
  return stage([...(sameField?groups.slice(0,-1):groups),ops])
})}
function edit(operation,extra={}){return {operation,page:draft.sharedSections.some(b=>b.id===selected)?'shared':page,section:selected,...extra}}
function previewColor(input,name){input.oninput=()=>{
  const style=frame.contentDocument?.documentElement.style
  if(!style)return
  style.setProperty('--'+name,input.value)
  if(name==='color-accent')for(let i=0;i<=900;i+=100)style.removeProperty('--ab-palette-'+i)
}}
function button(host,text,onClick,disabled=false){
  const b=element('button',text);b.disabled=disabled;b.onclick=onClick;host.append(b);return b
}
function field(host,label,value,apply,choices){
  const wrap=element('label',labelFor(label)),input=element(choices?'select':'textarea')
  if(choices)options(input,choices.map(v=>[v,draft?.pages?.some(p=>p.slug===v)?pageLabel(v):labelFor(v)]),value);else {input.rows=2;input.value=value}
  input.dataset.field=label
  if(choices)input.onchange=()=>apply(input.value)
  else{
    let timer,last=value,composing=false
    const commit=()=>{clearTimeout(timer);if(!composing&&last!==input.value){last=input.value;apply(last)}}
    input.oncompositionstart=()=>{composing=true;clearTimeout(timer)}
    input.oncompositionend=()=>{composing=false;commit()}
    input.oninput=()=>{clearTimeout(timer);if(!composing)timer=setTimeout(commit,100)}
    input.onchange=commit;input.onblur=commit
  }
  wrap.append(input);host.append(wrap);return input
}
function pathIcon(d,box='0 0 256 256'){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
  svg.setAttribute('viewBox',box);svg.setAttribute('aria-hidden','true');svg.classList.add('service-glyph')
  path.setAttribute('d',d);svg.append(path);return svg
}
function illustration(key){return pathIcon(automotiveIcons[key].path)}
function openIconLibrary(card,index,selectIcon){
  const dlg=$('serviceIcons'),search=$('iconSearch'),list=$('iconChoices')
  const active=card.serviceIcon||'auto',recommended=card.recommendedIcon||'wrench'
  const auto=card.auto||{label:automotiveIcons[recommended].label,glyph:()=>illustration(recommended)}
  const prio=card.priority||Object.keys(automotiveIcons).filter(k=>automotiveIcons[k].group===automotiveIcons[recommended].group)
  const rank=k=>{const i=prio.indexOf(k);return i<0?prio.length:i}
  const keys=Object.keys(automotiveIcons).sort((a,b)=>rank(a)-rank(b))
  $('serviceIconTitle').replaceChildren(card.heading||'Choose icon',element('small',card.name))
  $('closeIconLibrary').onclick=()=>dlg.close()
  function pick(host,key,label,tile){
    const action=button(host,tile?'':label,async()=>{
      dlg.close()
      if(selectIcon)await selectIcon(key)
      else await change(edit('card',{key:'serviceIcon',index,value:key}))
      document.querySelector('[data-icon-for="'+CSS.escape(card.id)+'"]')?.focus()
    })
    if(tile){action.setAttribute('aria-label',label);action.title=label}
    if(key!=='none')action.prepend(key==='auto'?auto.glyph():illustration(key));action.dataset.iconKey=key
    action.setAttribute('aria-pressed',String(active===key))
  }
  function filter(){
    const query=search.value.trim().toLowerCase(),groups=new Map()
    list.replaceChildren()
    if(!query){pick(list,'auto','Automatic · '+auto.label);if(selectIcon)pick(list,'none','No icon')}
    for(const key of keys){
      const icon=automotiveIcons[key]
      if(![icon.label,icon.group,key,...icon.terms].join(' ').toLowerCase().includes(query))continue
      const heading=card.priority&&prio.includes(key)?'Suggested':icon.group
      if(!groups.has(heading)){
        const group=element('div');group.className='glyph-grid'
        list.append(element('h3',heading),group);groups.set(heading,group)
      }
      pick(groups.get(heading),key,icon.label,true)
    }
    if(!list.childElementCount)list.append(element('p','No matching icons. Try percent, discount, or another keyword.'))
  }
  search.value='';search.oninput=filter;filter();dlg.showModal();search.focus()
}
const WEEK=['Lun','Mar','Mer','Gio','Ven','Sab','Dom'],WEEK_KEYS=['lun','mar','mer','gio','ven','sab','dom','mon','tue','wed','thu','fri','sat','sun'],ONLINE='Online 24/7',APPOINTMENT='Su appuntamento'
function parseHours(text){
  const t=(text||'').trim(),days=Array(7).fill(null)
  if(t.toLowerCase()===ONLINE.toLowerCase())return{mode:'online'}
  if(t.toLowerCase()===APPOINTMENT.toLowerCase())return{mode:'appointment'}
  for(const line of t.split(/\n|·|\||<br\s*\/?>/i).map(l=>l.trim()).filter(Boolean)){
    const m=/^(\p{L}+)(?:\s*[-–—]\s*(\p{L}+))?\.?:?\s+(?:(?:([01]?\d|2[0-3]):([0-5]\d)\s*[-–—]\s*([01]?\d|2[0-3]):([0-5]\d))|(chiuso|closed))$/iu.exec(line)
    const at=name=>name?WEEK_KEYS.indexOf(name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').slice(0,3).toLowerCase())%7:-2
    const a=m&&at(m[1]),z=m&&(m[2]?at(m[2]):a)
    if(!m||a<0||z<0||(a>z&&m[2]))return{mode:'custom',text:t}
    const pad=n=>String(n).padStart(2,'0'),value=m[7]?{closed:true}:{from:pad(m[3])+':'+m[4],to:pad(m[5])+':'+m[6]}
    for(let i=a;i<=z;i++)days[i]=value
  }
  return{mode:'week',days}
}
function formatHours(days){
  const lines=[]
  for(let i=0;i<7;i++){
    if(!days[i])continue
    let j=i;while(j+1<7&&days[j+1]&&JSON.stringify(days[j+1])===JSON.stringify(days[i]))j++
    lines.push((i===j?WEEK[i]:WEEK[i]+'–'+WEEK[j])+' '+(days[i].closed?'chiuso':days[i].from+'–'+days[i].to))
    i=j
  }
  return [lines[0],lines.slice(1).join(' | ')].filter(Boolean).join('\n')
}
function renderHoursEditor(host,value,apply){
  const state=parseHours(value),wrap=element('div'),days=state.days||Array(7).fill(null),standard={from:'09:00',to:'18:00'}
  wrap.className='hrs-editor';host.append(wrap)
  wrap.append(element('span','Opening hours'))
  const modes=element('div');modes.className='hrs-modes';modes.setAttribute('role','group');modes.setAttribute('aria-label','Opening hours type');wrap.append(modes)
  for(const [mode,label,text] of [['week','Weekly hours',formatHours(days.map((d,i)=>d||(i<5?standard:null)))],['online','Online 24/7',ONLINE],['appointment','By appointment',APPOINTMENT]]){
    const b=button(modes,label,()=>state.mode===mode||apply(text));b.setAttribute('aria-pressed',String(state.mode===mode));b.dataset.hoursMode=mode
  }
  if(state.mode==='custom'){
    const note=element('p','Saved schedule kept as written: '+state.text);note.className='hrs-note';wrap.append(note)
    return
  }
  if(state.mode!=='week')return
  const write=next=>apply(formatHours(next))
  const grid=element('div');grid.className='hrs-grid';wrap.append(grid)
  days.forEach((day,i)=>{
    const row=element('div');row.className='hrs-row';row.dataset.day=WEEK[i];grid.append(row)
    row.append(element('strong',WEEK[i]))
    const open=!!day&&!day.closed
    const toggle=button(row,open?'Open':'Closed',()=>write(days.map((d,k)=>k===i?(open?{closed:true}:standard):d)));toggle.setAttribute('aria-pressed',String(open));toggle.dataset.hoursToggle=WEEK[i]
    for(const [key,label] of [['from','From'],['to','To']]){
      const input=document.createElement('input');input.type='time';input.value=open?day[key]:'';input.disabled=!open;input.setAttribute('aria-label',label+' · '+WEEK[i])
      input.onchange=()=>{if(input.value)write(days.map((d,k)=>k===i?{...day,[key]:input.value}:d))}
      row.append(input)
    }
  })
  const copy=button(wrap,'Copy Monday to weekdays',()=>write(days.map((d,i)=>i>0&&i<5?days[0]:d)),!days[0]);copy.className='hrs-copy'
}
function renderHighlightsEditor(host,content,section,makeEdit=(key,value)=>edit('text',{key,value})){
  const MAX=4
  const parse=()=>({
    texts:(content.highlights||'').split('·').map(s=>s.trim()).filter(Boolean).slice(0,MAX),
    icons:(content.highlightIcons||'').split('·').map(s=>s.trim())
  })
  const canvasGlyph=text=>{
    const root=frame.contentDocument?.getElementById(section?.id)||frame.contentDocument?.querySelector('[data-ab-section="'+CSS.escape(section?.id||'')+'"]')
    const li=[...(root?.querySelectorAll('li')||[])].find(el=>el.textContent.trim()===text.trim())
    const svg=li?.querySelector(':scope>svg:not([data-highlight-icon])')?.cloneNode(true)
    if(svg){svg.setAttribute('width','16');svg.setAttribute('height','16');svg.removeAttribute('class');svg.removeAttribute('style')}
    return svg
  }
  const makeGlyph=(key,text='')=>{
    if(key&&key!=='auto'&&key!=='none'&&automotiveIcons[key])return illustration(key)
    if(key==='auto'){const live=canvasGlyph(text);if(live)return live}
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','16');svg.setAttribute('height','16');svg.setAttribute('aria-hidden','true')
    svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','2.2');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round')
    const path=document.createElementNS('http://www.w3.org/2000/svg','path')
    path.setAttribute('d',key==='none'?'M5 12h14':'M5 13l4 4L19 7')
    svg.append(path);return svg
  }
  const wrap=element('div');wrap.className='hl-editor';host.append(wrap)
  const head=element('div');head.className='hl-head';wrap.append(head)
  head.append(element('span','Highlights'))
  const count=element('span');count.className='hl-count';head.append(count)
  const list=element('div');list.className='hl-list';wrap.append(list)
  const addBtn=document.createElement('button');addBtn.type='button';addBtn.className='hl-add'
  addBtn.innerHTML='<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M10 4v12M4 10h12"/></svg><span>Add highlight</span>'
  wrap.append(addBtn)

  const parsed=parse()
  let rows=parsed.texts.map((text,i)=>({text,icon:parsed.icons[i]||'auto'}))
  const commit=async()=>{
    const clean=rows.map(r=>({text:r.text.replace(/·/g,' ').trim(),icon:r.icon||'auto'})).filter(r=>r.text).slice(0,MAX)
    const nextText=clean.map(r=>r.text).join(' · ')
    const hasCustom=clean.some(r=>r.icon&&r.icon!=='auto')
    const nextIcons=hasCustom?clean.map(r=>r.icon||'auto').join(' · '):''
    const ops=[]
    if(nextText!==(content.highlights||''))ops.push(makeEdit('highlights',nextText))
    if(nextIcons!==(content.highlightIcons||''))ops.push(makeEdit('highlightIcons',nextIcons))
    content.highlights=nextText;content.highlightIcons=nextIcons
    if(ops.length)await change(...ops)
  }
  const draw=(focusIndex=-1)=>{
    list.replaceChildren()
    count.textContent=rows.length+' / '+MAX
    count.dataset.full=rows.length>=MAX?'true':'false'
    addBtn.hidden=rows.length>=MAX
    if(!rows.length){
      const empty=element('p','No highlights yet. Add up to 4 short points.');empty.className='hl-empty';list.append(empty)
    }
    rows.forEach((row,i)=>{
      const item=element('div');item.className='hl-row';list.append(item)
      const iconBtn=document.createElement('button');iconBtn.type='button';iconBtn.className='hl-icon-btn'
      iconBtn.dataset.iconFor='hl-'+i;iconBtn.dataset.state=row.icon==='none'?'none':row.icon==='auto'?'auto':'custom'
      iconBtn.title=row.icon==='none'?'No icon · click to change':row.icon==='auto'?'Default icon · click to change':(automotiveIcons[row.icon]?.label||row.icon)+' · click to change'
      iconBtn.setAttribute('aria-label','Change icon for highlight '+(i+1))
      iconBtn.append(makeGlyph(row.icon,row.text))
      if(row.icon==='auto')setTimeout(()=>{const live=canvasGlyph(row.text);if(live&&iconBtn.isConnected)iconBtn.firstChild.replaceWith(live)},350)
      iconBtn.onclick=()=>openIconLibrary({id:'hl-'+i,heading:'Choose highlight icon',name:row.text||'Highlight '+(i+1),serviceIcon:row.icon||'auto',recommendedIcon:'wrench',priority:['seatbelt','clipboardtext','sparkle','clock','garage','key','building'],auto:{label:'Default icon',glyph:()=>makeGlyph('auto',row.text)}},i,async picked=>{
        rows[i].icon=picked||'auto'
        if(rows[i].text.trim())await commit()
        else draw(i)
      })
      const input=document.createElement('input');input.type='text';input.className='hl-input'
      input.value=row.text;input.placeholder='Type a highlight…';input.maxLength=90
      input.setAttribute('aria-label','Highlight '+(i+1)+' text')
      let timer
      input.oninput=()=>{rows[i].text=input.value.replace(/·/g,' ');clearTimeout(timer);if(rows[i].text.trim())timer=setTimeout(commit,100)}
      input.onchange=()=>commit()
      input.onkeydown=e=>{
        if(e.key==='Enter'){e.preventDefault();input.blur()}
        else if(e.key==='Escape'){input.value=row.text;input.blur()}
      }
      input.onblur=async e=>{
        if(!rows[i].text.trim()){if(e.relatedTarget&&item.contains(e.relatedTarget))return;rows.splice(i,1);draw();await commit();return}
        await commit()
      }
      const del=document.createElement('button');del.type='button';del.className='hl-remove'
      del.setAttribute('aria-label','Remove highlight '+(i+1));del.title='Remove highlight'
      del.innerHTML='<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>'
      del.onclick=async()=>{rows.splice(i,1);draw();await commit()}
      item.append(iconBtn,input,del)
      if(i===focusIndex)requestAnimationFrame(()=>input.focus())
    })
  }
  addBtn.onclick=()=>{
    if(rows.length>=MAX)return
    rows.push({text:'',icon:'auto'})
    draw(rows.length-1)
  }
  draw()
}
function openPartnerLogo(name,index){
  const dlg=$('partnerLogo'),base=draft,op=edit('logo-set',{key:name,index})
  const media=index>=0?block().media[index]:null, use=$('logoUse'),clean=$('logoClean')
  let worker, result, timer
  function stop(){clearTimeout(timer);worker?.terminate();worker=null}
  function preview(){
    const src=result && (clean.checked && result.clean || result.original)
    $('logoPreviews').hidden=!src
    for(const img of $('logoPreviews').children){if(src)img.src=src;else img.removeAttribute('src')}
    $('logoCleanup').hidden=!result?.clean
    use.disabled=!src
  }
  function reset(){stop();result=null;clean.checked=false;preview();$('logoMessage').textContent=''}
  function load(source,originalKey){
    reset()
    $('logoMessage').textContent='Preparing preview…'
    const job=worker=new Worker('/partner-logo-worker.js')
    function finish(error,data){
      if(job!==worker)return
      stop();result=data;if(result)result.originalKey=originalKey;preview()
      $('logoMessage').textContent=error || (result.clean?'Compare both backgrounds before applying.':'Ready to use with its original background.')
    }
    job.onmessage=({data})=>finish(data.error,data.original?data:null)
    job.onerror=()=>finish('The image could not be prepared. Try another file.')
    timer=setTimeout(()=>finish('Preview timed out. Try a smaller file.'),15000)
    const file=source.file
    if(file instanceof File&&!['image/png','image/jpeg'].includes(file.type)){
      // Decode in the browser's isolated image context. Only pixels reach the document.
      if(!file.size||file.size>8*1024*1024){finish('Choose a nonempty image under 8 MiB.');return}
      const image=new Image(),url=URL.createObjectURL(file)
      image.src=url
      image.decode().then(async()=>{
        if(job!==worker)return
        const w=image.naturalWidth,h=image.naturalHeight
        if(!w||!h||w*h>12000000||Math.max(w,h)>8192)throw Error('Choose a logo up to 12 megapixels and 8192 pixels per side.')
        const ratio=Math.min(1,1024/Math.max(w,h)),canvas=document.createElement('canvas')
        canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio))
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
        const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
        if(!png)throw Error('The logo could not be converted.')
        if(job===worker)job.postMessage({file:png})
      }).catch(e=>finish(e.name==='EncodingError'?'This browser cannot read that file. Choose another image format.':e.message)).finally(()=>URL.revokeObjectURL(url))
    }else job.postMessage(source)
  }
  $('logoTitle').textContent=name?name+' logo':'Partner logo'
  $('logoLink').value='';$('logoFile').value='';reset()
  $('logoLink').oninput=()=>{reset();$('logoFile').value=''}
  $('logoFetch').onclick=()=>load({url:$('logoLink').value.trim()})
  $('logoFile').onchange=()=>{const file=$('logoFile').files[0];if(file){$('logoLink').value='';load({file})}}
  clean.onchange=preview
  $('logoCancel').onclick=()=>dlg.close()
  dlg.onclose=reset
  use.onclick=()=>{
    if(!result||base!==draft){$('logoMessage').textContent='Reopen the logo after the project finishes updating.';return}
    const ops=[]
    function upload(src){
      const existing=Object.keys(base.uploads||{}).find(k=>base.uploads[k]===src)
      if(existing)return existing
      const key=uid('image');ops.push({operation:'upload',key,value:src.split(',')[1]});return key
    }
    const original=result.originalKey||upload(result.original)
    const cleaned=clean.checked&&result.clean
    ops.push({...op,value:cleaned?upload(cleaned):original,original:cleaned?original:''})
    dlg.close();change(...ops)
  }
  dlg.showModal()
  if(media){
    const original=base.uploads?.[media.original||media.asset],current=base.uploads?.[media.asset]
    if(original&&media.original){result={original,clean:current,originalKey:media.original};clean.checked=true;preview()}
    else if(original){load({file:new Blob([Uint8Array.from(atob(original.split(',')[1]),c=>c.charCodeAt(0))])},media.asset)}
  }
}
function videoUpload(host,label,formats,operation){
  const wrap=element('label',label),input=element('input')
  input.type='file';input.accept=formats;wrap.append(input);host.append(wrap)
  input.onchange=async()=>{
    const file=input.files[0],base=draft;if(!file)return
    if(file.size>4*1024*1024){status.textContent='Choose a clip up to 4 MiB.';return}
    const reader=new FileReader()
    reader.onerror=()=>{status.textContent='The video could not be read.'}
    reader.onload=()=>{
      if(base!==draft){status.textContent='Select the clip again after the document change.';return}
      const key=uid('video'),original=file.name.toLowerCase().endsWith('.webm')?'webm':'mp4'
      const edits=[{operation:'upload-video',key,original,value:String(reader.result).split(',')[1]},{...operation,value:key}]
      if(operation.key==='clip')edits.push({...operation,key:'presentation',value:'video'})
      change(...edits)
    }
    reader.readAsDataURL(file)
  }
}
function imageField(details,asset,caption,operation){
  if((operation.operation==='pattern-card'&&block()?.purpose==='promotion')||(operation.operation==='media'&&block()?.purpose==='final-cta'&&draft.data.designEdition===2)){
    videoUpload(details,'Replace with video · MP4 or WebM · up to 4 MiB','video/mp4,video/webm',operation)
  }
  const assets=[...new Set([...(draft.data.designEdition===2?[]:['workshop-lift.jpg','workshop-consultation.jpg','workshop-tools.jpg']),...draft.pages.flatMap(p=>p.sections.flatMap(b=>(b.media||[]).filter(m=>m.kind!=='video').map(m=>m.asset))),...(draft.data.services||[]).map(c=>c.img),...Object.keys(draft.uploads||{}).filter(k=>draft.uploads[k].startsWith('data:image/'))])]
    const thumb=element('img');thumb.className='media-thumb';thumb.loading='lazy';thumb.dataset.asset=asset;thumb.alt=caption;thumb.hidden=true;details.append(thumb)
    if(photos[asset]){thumb.src=photos[asset];thumb.hidden=false}
    if(draft.data.designEdition||draft.data.chiavariDesign===1){
      const choices=element('div');choices.className='photo-choices';details.append(choices)
      for(const [i,key] of assets.entries()){
        const pick=button(choices,'',()=>change({...operation,value:key}))
        pick.setAttribute('aria-label','Choose photo '+(i+1));pick.setAttribute('aria-pressed',String(key===asset))
        const img=element('img');img.className='media-thumb';img.loading='lazy';img.dataset.asset=key;img.alt='';if(photos[key])img.src=photos[key];pick.append(img)
      }
    }else field(details,'Image',asset,value=>change({...operation,value}),assets)
    if(operation.operation==='logo-add'||operation.operation==='media'&&block()?.type==='partner-logos'){
      button(details,'Import logo from link or file',()=>openPartnerLogo('',operation.operation==='logo-add'?-1:operation.index))
      return
    }
    const label=element('label','Replace photo · JPEG or PNG · up to 8 MiB'),file=element('input');file.type='file';file.accept='image/jpeg,image/png';label.append(file);details.append(label)
    file.onchange=async()=>{
      try{
        const base=draft;const img=file.files[0];if(!img)return
        if(img.size>8*1024*1024 || !['image/jpeg','image/png'].includes(img.type))throw Error('Choose a JPEG or PNG under 8 MiB.')
        const bitmap=await createImageBitmap(img), c=document.createElement('canvas'),scale=Math.min(1,960/Math.max(bitmap.width,bitmap.height))
        c.width=Math.max(1,Math.round(bitmap.width*scale));c.height=Math.max(1,Math.round(bitmap.height*scale))
        const transparent=operation.operation==='brand'&&img.type==='image/png'
        const ctx=c.getContext('2d');if(!transparent){ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)}ctx.drawImage(bitmap,0,0,c.width,c.height);bitmap.close()
        const value=c.toDataURL(transparent?'image/png':'image/jpeg',0.72).split(',')[1]
        if(value.length>180000)throw Error('Choose a smaller image.')
        if(draft!==base)throw Error('The document changed. Select the image again.')
        const key=uid('image');change({operation:'upload',key,value},{...operation,value:key})
      }catch(e){status.textContent=e.message}
    }
}
function mark(scroll){
  const doc=frame.contentDocument
  if(!doc)return
  for(const el of doc.querySelectorAll('[data-ab-section]')){
    el.style.outline=!previewing&&el.dataset.abSection===selected?'2px solid #dc3448':''
    el.style.outlineOffset='-3px';el.toggleAttribute('data-selected-section',!previewing&&el.dataset.abSection===selected)
    if(scroll&&el.dataset.abSection===selected)el.scrollIntoView({block:'nearest'})
  }
}
function select(id,scroll=false){
  $('rowActions').hidePopover()
  if(id!==selected){inspectorTab='Content';$('settings').scrollTop=0}
  selected=id;showDesign(false);panels();mark(scroll)
  if(scroll){
    const group=$('tree').querySelector('[data-section="'+CSS.escape(id)+'"]')?.closest('details')
    if(group)group.open=true
    if(matchMedia('(max-width:760px)').matches)showPanel('settings')
  }
}
const opened=new Map()
function groupPanel(host,b,name,expanded=false,stateKey=name){
  const box=element('details'),key=b.id+'/'+stateKey
  box.className='property-group';box.open=opened.get(key)??expanded
  box.append(element('summary',name));box.ontoggle=()=>{if(box.isConnected)opened.set(key,box.open)}
  host.append(box);return box
}
// A named details group handles mouse, keyboard, and programmatic selection alike.
const activeItems=new Map()
function repeatPanel(host,section,collection,item,title){
  const panel=element('details'),group=page+'/'+section.id+'/'+collection,key=String(item)
  panel.className='property-group repeat-item'
  panel.name=group;panel.dataset.itemKey=key;panel.open=activeItems.get(group)===key
  panel.append(element('summary',title));host.append(panel)
  panel.ontoggle=()=>{
    if(!panel.isConnected)return
    if(panel.open)activeItems.set(group,key)
    else if(activeItems.get(group)===key)activeItems.delete(group)
  }
  return panel
}
function partnerBrandNames(brands){
  return [...new Set((brands||'').split('\n').map(name=>name.trim()).filter(Boolean))]
}
function fillPartnerLogoRows(host,b){
  const open=host.querySelector('details.repeat-item[open]')?.dataset.itemKey
  host.replaceChildren()
  for(const name of partnerBrandNames(b.content.brands)){
    const index=b.media.findIndex(m=>m.partner===name)
    const row=repeatPanel(host,b,'partners',name,name)
    if(index>=0){const img=element('img');img.src=draft.uploads?.[b.media[index].asset]||photos[b.media[index].asset];img.alt='';row.firstElementChild.prepend(img)}
    const action=button(row,index<0?'Add logo':'Edit logo',()=>openPartnerLogo(name,index),index<0&&b.media.length>=24)
    action.setAttribute('aria-label',action.textContent+' for '+name)
    if(index>=0)button(row,'Remove',()=>change(edit('logo-remove',{index}))).setAttribute('aria-label','Remove logo for '+name)
  }
  if(open){const keep=host.querySelector('details.repeat-item[data-item-key="'+CSS.escape(open)+'"]');if(keep)keep.open=true}
}
function refreshPartnerLogoRows(){
  const section=block()
  const host=$('inspector')?.querySelector('[data-partner-rows]')
  if(section?.type==='partner-logos'&&host)fillPartnerLogoRows(host,section)
}
function originalHero(p,b){return p.slug==='home'&&b.id==='home-hero'&&b.type==='hero'}
function canMove(p,from,to){
  if(from<0||to<0||to>=p.sections.length||from===to||originalHero(p,p.sections[from]))return false
  const hero=p.sections.findIndex(b=>originalHero(p,b))
  return from<hero||to>hero
}
function addSectionActions(row,b,p){
  const apply=(operation,extra={})=>change({operation,page:draft.sharedSections.includes(b)?'shared':p.slug,section:b.id,...extra})
  button(row,b.hidden?'Show':'Hide',()=>apply('visibility'))
  const index=p.sections.findIndex(s=>s.id===b.id)
  if(index>=0){
    if(!originalHero(p,b)){
      button(row,'Move up',()=>apply('move',{index:index-1}),!canMove(p,index,index-1))
      button(row,'Move down',()=>apply('move',{index:index+1}),!canMove(p,index,index+1))
    }
    button(row,'Duplicate',()=>apply('duplicate',{key:uid('section')}))
    button(row,'Remove',()=>apply('remove'))
  }
  if(index<0 && draft.data.designEdition===2 && ['header','footer'].includes(b.type)){
    const shared=draft.sharedSections, position=placement(b)
    const siblings=shared.filter(s=>['header','footer'].includes(s.type)&&placement(s)===position)
    const i=siblings.indexOf(b)
    const move=(delta)=>{
      const neighbor=siblings[i+delta]
      const next=neighbor?position:position==='top'?'bottom':'top'
      const at=neighbor?shared.indexOf(neighbor):next==='bottom'?0:shared.length-1
      apply('move',{index:at,value:next})
    }
    button(row,'Move up',()=>move(-1),position==='top'&&i===0)
    button(row,'Move down',()=>move(1),position==='bottom'&&i===siblings.length-1)
    button(row,'Duplicate',()=>apply('duplicate',{key:uid('section')}))
    if(shared.filter(s=>s.type===b.type).length>1)button(row,'Remove',()=>apply('remove'))
  }
}
function sectionKey(b){
  if(b.id==='home-benefits')return 'benefit'
  if(b.id==='home-trust')return 'proof'
  return b.purpose||b.type
}
function outlineName(b){
  return ({services:'Services',booking:'Quote Request',faq:'FAQ','final-cta':'Final CTA','workshop-contact':'Contact','about-gallery':'About Gallery'})[sectionKey(b)]||sectionName(b)
}
const sectionActionPaths={
  Section:'M160-160q-33 0-56.5-23.5T80-240v-480q0-33 23.5-56.5T160-800h640q33 0 56.5 23.5T880-720v480q0 33-23.5 56.5T800-160H160Zm0-80h640v-400H160v400Z',
  'Site design':'M440-120v-240h80v80h320v80H520v80h-80Zm-320-80v-80h240v80H120Zm160-160v-80H120v-80h160v-80h80v240h-80Zm160-80v-80h400v80H440Zm160-160v-240h80v80h160v80H680v80h-80Zm-480-80v-80h400v80H120Z',
  'Edit logo':'M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm0-80h560v-560H200v560Zm40-80h480L570-480 450-320l-90-120-120 160Zm-40 80v-560 560Z',
  'Menu links':'M360-200v-80h480v80H360Zm0-240v-80h480v80H360Zm0-240v-80h480v80H360ZM200-160q-33 0-56.5-23.5T120-240q0-33 23.5-56.5T200-320q33 0 56.5 23.5T280-240q0 33-23.5 56.5T200-160Zm0-240q-33 0-56.5-23.5T120-480q0-33 23.5-56.5T200-560q33 0 56.5 23.5T280-480q0 33-23.5 56.5T200-400Zm0-240q-33 0-56.5-23.5T120-720q0-33 23.5-56.5T200-800q33 0 56.5 23.5T280-720q0 33-23.5 56.5T200-640Z',
  Content:'M160-200v-80h400v80H160Zm0-160v-80h640v80H160Zm0-160v-80h640v80H160Zm0-160v-80h640v80H160Z',
  Appearance:'M480-80q-82 0-155-31.5t-127.5-86Q143-252 111.5-325T80-480q0-83 32.5-156t88-127Q256-817 330-848.5T488-880q80 0 151 27.5t124.5 76q53.5 48.5 85 115T880-518q0 115-70 176.5T640-280h-74q-9 0-12.5 5t-3.5 11q0 12 15 34.5t15 51.5q0 50-27.5 74T480-80Zm0-400Zm-220 40q26 0 43-17t17-43q0-26-17-43t-43-17q-26 0-43 17t-17 43q0 26 17 43t43 17Zm120-160q26 0 43-17t17-43q0-26-17-43t-43-17q-26 0-43 17t-17 43q0 26 17 43t43 17Zm200 0q26 0 43-17t17-43q0-26-17-43t-43-17q-26 0-43 17t-17 43q0 26 17 43t43 17Zm120 160q26 0 43-17t17-43q0-26-17-43t-43-17q-26 0-43 17t-17 43q0 26 17 43t43 17ZM480-160q9 0 14.5-5t5.5-13q0-14-15-33t-15-57q0-42 29-67t71-25h70q66 0 113-38.5T800-518q0-121-92.5-201.5T488-800q-136 0-232 93t-96 227q0 133 93.5 226.5T480-160Z',
  Layout:'M120-280v-400q0-33 23.5-56.5T200-760h560q33 0 56.5 23.5T840-680v400q0 33-23.5 56.5T760-200H200q-33 0-56.5-23.5T120-280Zm293-240h347v-160H413v160Zm214 240h133v-160H627v160Zm-214 0h134v-160H413v160Zm-213 0h133v-400H200v400Z',
  'Media Studio':'M360-400h400L622-580l-92 120-62-80-108 140Zm-40 160q-33 0-56.5-23.5T240-320v-480q0-33 23.5-56.5T320-880h480q33 0 56.5 23.5T880-800v480q0 33-23.5 56.5T800-240H320Zm0-80h480v-480H320v480ZM160-80q-33 0-56.5-23.5T80-160v-560h80v560h560v80H160Zm160-720v480-480Z',
  'Edit content':'M200-200h57l391-391-57-57-391 391v57Zm-80 80v-170l528-527q12-11 26.5-17t30.5-6q16 0 31 6t26 18l55 56q12 11 17.5 26t5.5 30q0 16-5.5 30.5T817-647L290-120H120Zm640-584-56-56 56 56Zm-141 85-28-29 57 57-29-28Z',
  'Change layout':'M120-840h320v320H120v-320Zm80 80v160-160Zm320-80h320v320H520v-320Zm80 80v160-160ZM120-440h320v320H120v-320Zm80 80v160-160Zm440-80h80v120h120v80H720v120h-80v-120H520v-80h120v-120Zm-40-320v160h160v-160H600Zm-400 0v160h160v-160H200Zm0 400v160h160v-160H200Z',
  Show:'M480-320q75 0 127.5-52.5T660-500q0-75-52.5-127.5T480-680q-75 0-127.5 52.5T300-500q0 75 52.5 127.5T480-320Zm0-72q-45 0-76.5-31.5T372-500q0-45 31.5-76.5T480-608q45 0 76.5 31.5T588-500q0 45-31.5 76.5T480-392Zm0 192q-146 0-266-81.5T40-500q54-137 174-218.5T480-800q146 0 266 81.5T920-500q-54 137-174 218.5T480-200Zm0-300Zm0 220q113 0 207.5-59.5T832-500q-50-101-144.5-160.5T480-720q-113 0-207.5 59.5T128-500q50 101 144.5 160.5T480-280Z',
  Hide:'m644-428-58-58q9-47-27-88t-93-32l-58-58q17-8 34.5-12t37.5-4q75 0 127.5 52.5T660-500q0 20-4 37.5T644-428Zm128 126-58-56q38-29 67.5-63.5T832-500q-50-101-143.5-160.5T480-720q-29 0-57 4t-55 12l-62-62q41-17 84-25.5t90-8.5q151 0 269 83.5T920-500q-23 59-60.5 109.5T772-302Zm20 246L624-222q-35 11-70.5 16.5T480-200q-151 0-269-83.5T40-500q21-53 53-98.5t73-81.5L56-792l56-56 736 736-56 56ZM222-624q-29 26-53 57t-41 67q50 101 143.5 160.5T480-280q20 0 39-2.5t39-5.5l-36-38q-11 3-21 4.5t-21 1.5q-75 0-127.5-52.5T300-500q0-11 1.5-21t4.5-21l-84-82Zm319 93Zm-151 75Z',
  'Move up':'M440-160v-487L216-423l-56-57 320-320 320 320-56 57-224-224v487h-80Z',
  'Move down':'M440-800v487L216-537l-56 57 320 320 320-320-56-57-224 224v-487h-80Z',
  Duplicate:'M360-240q-33 0-56.5-23.5T280-320v-480q0-33 23.5-56.5T360-880h360q33 0 56.5 23.5T800-800v480q0 33-23.5 56.5T720-240H360Zm0-80h360v-480H360v480ZM200-80q-33 0-56.5-23.5T120-160v-560h80v560h440v80H200Zm160-240v-480 480Z',
  'Add service':'M440-440H200v-80h240v-240h80v240h240v80H520v240h-80v-240Z',
  Auto:'M204-318q-22-38-33-78t-11-82q0-134 93-228t227-94h7l-64-64 56-56 160 160-160 160-56-56 64-64h-7q-100 0-170 70.5T240-478q0 26 6 51t18 49l-60 60ZM481-40 321-200l160-160 56 56-64 64h7q100 0 170-70.5T720-482q0-26-6-51t-18-49l60-60q22 38 33 78t11 82q0 134-93 228t-227 94h-7l64 64-56 56Z',
  Image:'M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm0-80h560v-560H200v560Zm40-80h480L570-480 450-320l-90-120-120 160Zm-40 80v-560 560Z',
  Icon:'m354-287 126-76 126 77-33-144 111-96-146-13-58-136-58 135-146 13 111 97-33 143ZM233-120l65-281L80-590l288-25 112-265 112 265 288 25-218 189 65 281-247-149-247 149Zm247-350Z',
  Square:'M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm0-80h560v-560H200v560Zm0 0v-560 560Z',
  'Soft square':'M200-120q-33 0-56.5-23.5T120-200v-560q0-33 23.5-56.5T200-840h560q33 0 56.5 23.5T840-760v560q0 33-23.5 56.5T760-120H200Zm0-80h560v-560H200v560Z',
  Rounded:'M480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q134 0 227-93t93-227q0-134-93-227t-227-93q-134 0-227 93t-93 227q0 134 93 227t227 93Zm0-320Z',
  Left:'M120-120v-80h720v80H120Zm0-160v-80h480v80H120Zm0-160v-80h720v80H120Zm0-160v-80h480v80H120Zm0-160v-80h720v80H120Z',
  Center:'M120-120v-80h720v80H120Zm160-160v-80h400v80H280ZM120-440v-80h720v80H120Zm160-160v-80h400v80H280ZM120-760v-80h720v80H120Z',
  Right:'M120-760v-80h720v80H120Zm240 160v-80h480v80H360ZM120-440v-80h720v80H120Zm240 160v-80h480v80H360ZM120-120v-80h720v80H120Z',
  Eyebrow:'M840-480 666-234q-11 16-28.5 25t-37.5 9H200q-33 0-56.5-23.5T120-280v-400q0-33 23.5-56.5T200-760h400q20 0 37.5 9t28.5 25l174 246Zm-98 0L600-680H200v400h400l142-200Zm-542 0v200-400 200Z',
  Heading:'M420-160v-520H200v-120h560v120H540v520H420Z',
  Subtitle:'M160-360v-80h400v80H160Zm0-160v-80h640v80H160Z',
  Remove:'M280-120q-33 0-56.5-23.5T200-200v-520h-40v-80h200v-40h240v40h200v80h-40v520q0 33-23.5 56.5T680-120H280Zm400-600H280v520h400v-520ZM360-280h80v-360h-80v360Zm160 0h80v-360h-80v360ZM280-720v520-520Z',
  None:'M480-80q-83 0-156-31.5T197-197q-54-54-85.5-127T80-480q0-83 31.5-156T197-763q54-54 127-85.5T480-880q83 0 156 31.5T763-763q54 54 85.5 127T880-480q0 83-31.5 156T763-197q-54 54-127 85.5T480-80Zm0-80q54 0 104-17.5t92-50.5L228-676q-33 42-50.5 92T160-480q0 134 93 227t227 93Zm252-124q33-42 50.5-92T800-480q0-134-93-227t-227-93q-54 0-104 17.5T284-732l448 448Z'
}
const outlineGlyphs={header:'web_asset',hero:'view_carousel','partner-logos':'handshake',services:'grid_view',benefit:'verified','about-gallery':'photo_library',gallery:'photo_library','about-story':'photo_library',concerns:'forum',process:'format_list_numbered',proof:'verified_user',reviews:'star',booking:'request_quote',faq:'help_outline','workshop-contact':'location_on',contact:'location_on',promotion:'sell','final-cta':'ads_click',footer:'bottom_panel_open'}
function outlineIcon(label){
  const ns='http://www.w3.org/2000/svg'
  const icon=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path')
  path.setAttribute('d',sectionActionPaths[label]);icon.append(path)
  icon.setAttribute('class','outline-icon');icon.setAttribute('viewBox','0 -960 960 960');icon.setAttribute('aria-hidden','true')
  return icon
}
function inspectorIcon(action,caption=false,iconName=action.textContent){
  const label=action.textContent
  action.setAttribute('aria-label',label);action.title=label;action.replaceChildren(outlineIcon(iconName))
  if(caption)action.append(element('span',label))
}
for(const id of ['propsTab','designTab'])inspectorIcon($(id),true)
function headerChoice(host,b,key,label,choices){
  const group=element('fieldset'),row=element('div');group.className='header-choice'
  group.append(element('legend',label),row);host.append(group)
  for(const [value,caption] of choices){
    const option=element('label'),input=element('input'),preview=element('span')
    input.type='radio';input.name=key;input.value=value
    input.checked=(b.style?.[key]||choices[0][0])===value
    input.onchange=async()=>{
      await change(edit('style',{key,value:value===choices[0][0]?'default':value}))
      if(selected===b.id&&document.activeElement===document.body)host.querySelector('input[name="'+key+'"]:checked')?.focus({preventScroll:true})
    }
    preview.className='header-diagram';preview.dataset.choice=value;preview.ariaHidden='true'
    option.append(input,preview,element('span',caption));row.append(option)
  }
}
function visualChoice(host,key,value,apply){
  const spec=controls[key],group=element('fieldset'),row=element('div')
  group.className='visual-choice';group.dataset.field=spec.label
  group.append(element('legend',spec.label),row);host.append(group)
  const names={default:'Auto',photo:'Image',icon:'Icon',soft:'Soft square',round:'Rounded'}
  for(const option of ['default',...spec.values]){
    const caption=names[option]||labelFor(option),label=element('label'),input=element('input')
    input.type='radio';input.name=key;input.value=option;input.checked=option===value
    input.onchange=()=>apply(option)
    label.title=option==='default'?'Use default':caption
    if(key==='serviceColumns'&&option!=='default'){
      const diagram=element('span');diagram.className='column-diagram';diagram.ariaHidden='true'
      for(let n=0;n<Number(option);n++)diagram.append(element('i'))
      label.append(input,diagram)
    }else label.append(input,outlineIcon(caption))
    label.append(element('span',({soft:'Soft',round:'Round'})[option]||caption));row.append(label)
  }
}
const designLabels={
  caps:'ALL CAPS',sentence:'First letter cap',plain:'Plain',solid:'Solid',outline:'Outline',tight:'Tight',normal:'Normal',wide:'Wide',
  square:'Square',soft:'Soft square',round:'Round',black:'Black',white:'White',photo:'Photo overlay',light:'Light',dark:'Dark',
  border:'Border',accent:'Brand',muted:'Muted',ink:'Ink',gradient:'Soft gradient',dotted:'Dotted',none:'None',
  left:'Left',right:'Right',bottom:'Bottom',center:'Center',hidden:'Hidden',eyebrow:'Eyebrow',reviews:'Reviews',one:'One',two:'Two'
}
function designChoices(host,key,title,values,selectedValue,apply){
  const group=element('fieldset'),choices=element('div')
  group.className='cd-picker';group.dataset.field=key
  group.append(element('legend',title),choices);host.append(group)
  group.style.setProperty('--color-accent',draft.theme['color-accent'])
  if(key==='heroLead'&&host.id!=='lookOptions'){
    const compare=button(group,'Compare looks',()=>{
      const dlg=$('lookCompare'),panel=$('lookOptions');panel.replaceChildren()
      panel.style.setProperty('--color-accent',draft.theme['color-accent'])
      designChoices(panel,key,'Hero lead',values,selectedValue,async value=>{dlg.close();await apply(value)})
      dlg.showModal()
    })
    compare.className='compare-looks';compare.setAttribute('aria-haspopup','dialog')
  }
  for(const value of values){
    const label=element('label'),input=element('input'),sample=element('span')
    input.type='radio';input.name=host.id==='lookOptions'?'compare-'+key:key;input.value=value;input.checked=value===selectedValue
    const caption=({highlightIconColor:{brand:'Brand color',ink:'Text color'},offerHighlightIcon:{auto:'Match offer text',white:'White',ink:'Text color'},serviceDetailSurface:{canvas:'Page grey',white:'White',dark:'Dark',brand:'Brand color'},includeCheckStyle:{plain:'Plain check',circle:'Circle outline',filled:'Filled circle'},siteWidth:{boxed:'Content boxed',full:'Full width'},socialStyle:{outline:'Outline',solid:'Solid',brand:'Brand color',network:'Network colors'},offerTone:{layout:'Layout default',brand:'Brand color'},discountTone:{brand:'Brand color'},brandBand:{'final-cta':'Final CTA','partner-logos':'Partner logos',footer:'Footer'},buttonShape:{square:'Square',soft:'Rounded square',round:'Fully rounded'},saleGraphic:{tag:'Campaign tag',percent:'Percentage only',hidden:'None'},stepShape:{circle:'Circle',square:'Square',rounded:'Rounded square',soft:'Very rounded'},factLayout:{contact:'Contact strip',classic:'Classic strip',editorial:'Editorial rail',spotlight:'Spotlight',tiles:'Icon tiles',cards:'Accent cards'},factSource:{company:'Company details',reasons:'Reasons to choose us'},companySurface:{layout:'Layout default',photo:'Photo gradient',light:'Light surface',dark:'Dark surface'},companyOpacity:{soft:'Soft',balanced:'Balanced',strong:'Strong'},companyHover:{none:'Off',fill:'Brand fill'},cardMedia:{photo:'Photo',icon:'Icon'},iconBackdrop:{filled:'With fill',plain:'No fill'},linkArrow:{right:'Straight',diagonal:'Diagonal',hidden:'No arrow'}})[key]?.[value]||designLabels[value]||fontNames[value]||labelFor(value)
    input.setAttribute('aria-label',caption)
    label.title=caption;sample.className='cd-sample';sample.dataset.kind=key;sample.dataset.value=value;sample.ariaHidden='true'
    if(key.startsWith('eyebrow'))sample.textContent=value==='sentence'?'Cosa facciamo':'COSA FACCIAMO'
    else if(key.startsWith('font-')){sample.textContent='Aa';sample.style.fontFamily=value}
    else if(key==='buttonShape'||key==='secondaryButton'||key==='buttonCase')sample.textContent=value==='caps'?'PRENOTA':'Prenota'
    else if(key==='highlightIconColor')sample.textContent=value==='ink'?'Aa':'●'
    else if(key==='offerHighlightIcon')sample.textContent=value==='white'?'○':value==='ink'?'Aa':'●'
    else if(key==='serviceDetailSurface')sample.textContent=value==='white'?'W':value==='dark'?'D':value==='brand'?'B':'G'
    else if(key==='includeCheckStyle')sample.textContent=value==='filled'?'●✓':value==='circle'?'○✓':'✓'
    else if(key==='siteWidth')sample.textContent=value==='full'?'Full':'Box'
    else if(key==='heroLead'){
      const hero=block(),c=hero.content
      const photo=element('img'),asset=hero.media?.[0]?.asset
      photo.alt='';photo.loading='lazy';photo.dataset.asset=asset||'';photo.className='media-thumb'
      photo.src=photos[asset]||'/automotive-preview.webp'
      const lead=element('i',value==='reviews'?'★ '+(c.rating||'4,8 · 12 recensioni'):value==='eyebrow'?c.eyebrow||'Officina a Chiavari':'')
      sample.append(photo,lead,element('strong',c.title||'La tua auto in mani sicure.'))
      if(c.heroButtons!=='none')sample.append(element('b',c.action||'Preventivo'))
    }
    else if(key==='discountTone'||key==='offerTone'){
      sample.classList.add('promo-swatch');sample.dataset.promoTone=value;sample.textContent=value==='layout'?'Auto':'%'
    }else if(key==='brandBand')sample.append(outlineIcon(value==='footer'?'Footer':value==='partner-logos'?'Image':'Button'))
    else if(key==='saleGraphic'){if(value==='hidden')sample.append(outlineIcon('None'));else sample.textContent=value==='tag'?'🏷':'%'}
    else if(key==='stepShape'){
      const photo=element('img');photo.alt='';photo.loading='lazy';photo.dataset.asset=block().media?.[0]?.asset||''
      if(photos[photo.dataset.asset])photo.src=photos[photo.dataset.asset]
      sample.append(photo)
    }
    else if(key==='stepSize')sample.append(element('i'))
    else if(key==='concernIcon')sample.append(outlineIcon(value==='visible'?'Show':'Hide'))
    else if(key==='lineStyle')sample.append(element('i'))
    else if(key==='lineColor')sample.style.background='var(--color-'+value+')'
    else if(key==='factLayout'){
      for(let n=0;n<3;n++){const cell=element('i');cell.append(element('b'),element('em'));sample.append(cell)}
    }else if(key==='factSource'){sample.append(illustration(value==='company'?'building':'clipboardtext'))}
    else if(key==='companyShade'){
      sample.classList.add('cd-scale')
      sample.style.backgroundColor='var(--ab-accent-'+value+')'
    }else if(key==='companyTone'||key==='companyHover'){
      sample.append(illustration('building'))
      if(value==='brand'||value==='fill'){
        sample.classList.add('cd-scale')
        sample.style.backgroundColor='var(--ab-accent-'+(draft.theme.companyShade||'500')+')'
      }
    }else if(key==='companyOpacity'){
      sample.classList.add('cd-opacity')
    }else if(key==='companySurface'){
      sample.append(illustration('building'),element('strong',draft.data.shop.name||'Azienda'))
    }else if(key==='companyPosition'){
      const band=element('i'),headline=element('strong',block().content.title||'La tua auto')
      band.append(illustration('building'),illustration('pin'),illustration('clock'))
      sample.append(band,headline)
    }else if(key==='columns'){
      const count=Number(value)
      for(let n=0;n<count;n++)sample.append(element('i'))
    }else if(key==='iconSize'||key==='iconBackdrop'||key==='iconAlign'||key==='cardMedia'){
      if(value==='photo'){sample.classList.add('cd-photo-tile')}
      else sample.append(illustration('wrench'))
    }else if(key.endsWith('Icon')&&buttonIcons[value]){
      sample.append(pathIcon(buttonIcons[value].path,'0 -960 960 960'))
    }else if(key.endsWith('Icon'))sample.append(outlineIcon('None'))
    else if(key.endsWith('Size')){sample.textContent='Aa';sample.style.fontSize=value==='large'?'1.5em':'1em'}
    else if(key==='socialStyle'){const fb=socialNetworks.facebook;sample.append(pathIcon(value==='outline'?fb.path:fb.fill));if(value==='brand')sample.style.color=draft.theme['color-accent'];if(value==='network')sample.style.color=fb.color}
    else if(key==='linkArrow')sample.append(value==='hidden'?outlineIcon('None'):pathIcon(buttonIcons[value==='right'?'arrow_forward':'arrow_outward'].path,'0 -960 960 960'))
    else if(key==='alignment')sample.append(outlineIcon(labelFor(value)))
    else if(key==='heroButtons'){if(value==='none')sample.append(outlineIcon('None'));else sample.textContent=value==='one'?'▰':'▰ ▱'}
    label.append(input)
    if(key==='heroLead'&&host.id==='lookOptions'){
      const heading=element('span'),sketch=element('i')
      heading.className='look-heading';heading.ariaHidden='true'
      sketch.className='look-sketch';sketch.dataset.lead=value
      if(value!=='hidden')sketch.append(element('small',value==='reviews'?'★ 4,8':'OFFICINA'))
      sketch.append(element('i'),element('i'));heading.append(sketch,element('strong',caption))
      label.append(heading)
    }
    label.append(sample,element('small',caption));choices.append(label)
    input.onchange=async()=>{await apply(value);if(document.activeElement===document.body)document.querySelector('input[name="'+CSS.escape(key)+'"]:checked')?.focus({preventScroll:true})}
  }
}
function globalSettings(theme){
  const colors=draft.theme
  for(const [key,value] of Object.entries(colors))if(key.startsWith('color-')||key.startsWith('ab-palette-'))theme.style.setProperty('--'+key,value)
  theme.append(element('h2','Global Settings'))
  if(!draft.data.editorialHomepage)button(theme,'Apply editorial homepage design',()=>change({operation:'apply-editorial-homepage'}))
  const group=(title,open=false)=>groupPanel(theme,{id:'global'},title,open)
  const palette=group('Brand palette',true)
  field(palette,'Website appearance',colors['ab-website-theme']||'light',value=>change({operation:'token',key:'ab-website-theme',value}),['light','dark'])
  const chips=element('div');chips.className='cd-palette';palette.append(chips)
  for(const [key,label] of Object.entries({accent:'Brand',bg:'Page',surface:'Surface',ink:'Text',muted:'Muted',border:'Border',alert:'Alert'})){
    const name='color-'+key,input=element('input'),wrap=element('label')
    input.type='color';input.value=colors[name];input.dataset.field=name;previewColor(input,name);input.onchange=()=>change({operation:'theme',key:name,value:input.value})
    wrap.append(input,element('small',label));chips.append(wrap)
  }
  const scale=element('div');scale.className='cd-scale';scale.setAttribute('aria-label','Brand shades')
  for(let i=0;i<=900;i+=100){const shade=element('i');shade.style.background='var(--ab-accent-'+i+')';shade.title='Brand '+i;scale.append(shade)}
  palette.append(scale)
  const fonts=group('Typography')
  for(const [key,label] of [['font-display','Headings'],['font-body','Body']])designChoices(fonts,key,label,Object.keys(fontNames),colors[key],value=>change({operation:'font',key,value}))
  const pick=(host,key,label)=>designChoices(host,key,label,chiavariControls[key],colors[key]||chiavariControls[key][0],value=>change({operation:'global-design',key,value}))
  const buttons=group('Buttons')
  pick(buttons,'buttonShape','Shape')
  pick(buttons,'buttonCase','Case')
  const primary=element('p','Primary · Brand color');primary.className='cd-primary-sample';buttons.append(primary)
  pick(buttons,'secondaryButton','Secondary style')
  const proof=group('List & highlight icons')
  field(proof,'Size',colors.highlightIconSize||'M',value=>change({operation:'global-design',key:'highlightIconSize',value}),['S','M','L'])
  pick(proof,'highlightIconColor','Color')
  pick(proof,'offerHighlightIcon','Offer tile icon')
  pick(proof,'includeCheckStyle','Included list checks')
  pick(proof,'siteWidth','Website width')
  pick(proof,'serviceDetailSurface','Service detail background')
  const brows=group('Eyebrows')
  field(brows,'Size',colors.eyebrowSize||'M',value=>change({operation:'global-design',key:'eyebrowSize',value}),['S','M','L'])
  pick(brows,'eyebrowCase','Case');pick(brows,'eyebrowFill','Background');pick(brows,'eyebrowSpacing','Character spacing')
  const lines=group('Lines & backgrounds')
  pick(lines,'lineStyle','Lines');pick(lines,'lineColor','Line color');pick(lines,'sectionBackground','Section backgrounds')
  if(colors.sectionBackground==='gradient'){
    const samples=element('div');samples.className='cd-gradients'
    samples.append(element('span','Pearl'),element('span','Ink'));lines.append(samples)
  }
  if(draft.data.editorialHomepage)pick(lines,'brandBand','Solid brand-color section')
  const company=group('Company Data');company.id='company-data-design'
  const surface=colors.companySurface||(colors.companyTone||colors.companyOpacity?'photo':'layout')
  designChoices(company,'companySurface','Background',chiavariControls.companySurface,surface,value=>change({operation:'global-design',key:'companySurface',value}))
  const gradient=surface==='photo'
  if(gradient){
    pick(company,'companyTone','Gradient color')
    designChoices(company,'companyOpacity','Gradient opacity',['soft','balanced','strong'],colors.companyOpacity||'balanced',value=>change({operation:'global-design',key:'companyOpacity',value}))
  }
  pick(company,'companyHover','Column hover')
  if(!gradient||['brand','light'].includes(colors.companyTone)||colors.companyHover==='fill'){
    const shades=chiavariControls.companyShade.toSorted((a,b)=>Number(a)-Number(b))
    designChoices(company,'companyShade','Brand shade',shades,colors.companyShade||'500',value=>change({operation:'global-design',key:'companyShade',value}))
  }
}
function openSiteSetting(id){
  showDesign(true)
  const panel=$(id);panel.open=true;panel.querySelector('summary').focus();panel.scrollIntoView({block:'nearest'})
}
function openRowActions(trigger,b,p){
  const menu=$('rowActions');menu.hidePopover();menu.replaceChildren()
  button(menu,'Edit content',()=>select(b.id,true))
  if(layoutOptions(b).length>1)button(menu,'Change layout',()=>{select(b.id,true);openCatalog('layout')})
  addSectionActions(menu,b,p)
  for(const action of menu.children)inspectorIcon(action,true)
  const box=trigger.getBoundingClientRect()
  menu.showPopover({source:trigger})
  menu.style.left=Math.min(box.right-12,innerWidth-menu.offsetWidth-6)+'px'
  menu.style.top=Math.max(4,Math.min(box.top,innerHeight-menu.offsetHeight-6))+'px'
  menu.querySelector('button').focus()
  menu.onkeydown=e=>{
    const items=[...menu.querySelectorAll('button:enabled')],i=items.indexOf(document.activeElement)
    if(e.key==='Escape'){menu.hidePopover();trigger.focus();return}
    const pos={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:items.length-1}[e.key]
    if(pos!==undefined){e.preventDefault();items[(pos+items.length)%items.length].focus()}
  }
}
$('rowActions').onclick=e=>{if(e.target.closest('button'))$('rowActions').hidePopover()}
addEventListener('blur',()=>$('rowActions').hidePopover())
function outlineGroup(host,label,key,full=label){
  const details=element('details'),summary=element('summary',label);summary.title=full
  details.className='outline-group';details.open=opened.get(key)||false
  details.ontoggle=()=>{if(details.isConnected)opened.set(key,details.open)}
  details.append(summary);host.append(details);return details
}
const refreshPanels=()=>panels()
function panels(){
  const p=currentPage(), tree=$('tree'), inspector=$('inspector')
  const active=inspector.contains(document.activeElement)?document.activeElement:null
  const focusGroup=active?.closest('.visual-choice')?active.name:''
  const focusField=active?.dataset.field
  const fieldIndex=focusField?[...inspector.querySelectorAll('[data-field="'+CSS.escape(focusField)+'"]')].indexOf(active):-1
  for(const panel of inspector.querySelectorAll('details.repeat-item')){
    if(panel.open)activeItems.set(panel.name,panel.dataset.itemKey)
    else if(activeItems.get(panel.name)===panel.dataset.itemKey)activeItems.delete(panel.name)
  }
  tree.replaceChildren();inspector.replaceChildren()
  const sections=[...draft.sharedSections.filter(s=>placement(s)==='top'),...p.sections,...draft.sharedSections.filter(s=>placement(s)==='bottom')]
  const siteControl=b=>draft.data.chiavariOutline===1&&b.type==='consent'
  const count=sections.filter(b=>!siteControl(b)).length
  $('blockCount').textContent=count+(count===1?' block':' blocks')
  $('siteControlRows').replaceChildren()
  $('siteControls').hidden=!sections.some(siteControl)
  const addChoice=$('addSectionChoice')
  addChoice.options.length=1
  for(const item of catalogSections())if(!item.shared)addChoice.add(new Option(item.label,item.id))
  addChoice.disabled=addChoice.options.length===1
  let aboutGroup,additional
  for(const [i,b] of sections.entries()){
    const key=sectionKey(b),home=page==='home'&&draft.data.designEdition===2
    const isAbout=key==='about-story'||key==='gallery'
    const grouped=home&&isAbout&&[sections[i-1],sections[i+1]].some(s=>s&&['about-story','gallery'].includes(sectionKey(s)))
    if(!grouped)aboutGroup=null
    if(grouped&&!aboutGroup)aboutGroup=outlineGroup(tree,'Gallery','about-gallery','About Gallery')
    const extra=home&&!homeOrder.includes(key)
    if(extra&&!additional)additional=outlineGroup(tree,'Additional sections','other-sections')
    const host=siteControl(b)?$('siteControlRows'):extra?additional:aboutGroup||tree
    const row=element('div');row.className='outline-row';host.append(row)
    const name=outlineName(b)
    const nav=button(row,'',()=>select(b.id,true))
    const g=element('span',outlineGlyphs[key]||outlineGlyphs[b.type]||'');g.className='symbol outline-glyph';g.ariaHidden='true';nav.append(g)
    nav.append(element('span',{concerns:'Concerns','about-gallery':'Gallery'}[key]||name));nav.title=name;nav.setAttribute('aria-label',name)
    if(b.hidden){const off=outlineIcon('Hide');off.classList.add('outline-hidden');off.insertAdjacentHTML('afterbegin','<title>Hidden on the website</title>');nav.append(off);nav.title=name+' · hidden on the website';nav.setAttribute('aria-label',name+', hidden on the website')}
    nav.setAttribute('aria-current',String(b.id===selected));nav.dataset.section=b.id;nav.dataset.type=b.type
    const more=button(row,'',()=>openRowActions(more,b,p));more.className='row-more'
    more.setAttribute('aria-label',name+' actions');more.setAttribute('aria-controls','rowActions')
    const dots=element('span','more_vert');dots.className='symbol';dots.ariaHidden='true';more.append(dots)
    if(p.sections.includes(b)&&!originalHero(p,b)){
      nav.draggable=true;nav.ondragstart=e=>e.dataTransfer.setData('text/plain',b.id)
      nav.ondragover=e=>{e.preventDefault();nav.classList.add('drop-here')};nav.ondragleave=()=>nav.classList.remove('drop-here')
      nav.ondrop=e=>{e.preventDefault();nav.classList.remove('drop-here');const id=e.dataTransfer.getData('text/plain'),index=p.sections.indexOf(b);if(canMove(p,p.sections.findIndex(s=>s.id===id),index))change({operation:'move',page,section:id,index})}
    }
  }

  if(additional)tree.append(additional)

  const b=block()
  $('settings').toggleAttribute('data-header',b?.type==='header')
  if(!b)return
  const spec=library[b.type] || {}
  const title=element('div');title.className='inspector-title';title.append(element('small',draft.sharedSections.includes(b)?'Shared across pages':(p.title||pageLabel(p.slug))+' · Section'),element('strong',sectionName(b)));inspector.append(title)
  const header=b.type==='header',panoramaHeader=header && draft.theme['ab-composition']==='panorama'
  const choices=layoutOptions(b)
  if(choices.length>1){const pick=button(header?title:inspector,'Change layout',()=>openCatalog('layout'));pick.className='browse';pick.id='changeLayout';inspectorIcon(pick,true)}
  if(panoramaHeader){
    headerChoice(inspector,b,'brandPlacement','Logo and city',[['inside','Inside pill'],['outside','Outside pill']])
    headerChoice(inspector,b,'pillWidth','Menu width',[['compact','Compact'],['full','Full width']])
  }
  if(header){
    const bar=groupPanel(inspector,b,'Header layout',true)
    const menuMode=b.style?.menu||'default'
    const pillMode=panoramaHeader||menuMode==='pills'||menuMode==='capsule'
    for(const key of ['headerPosition','menu','brandPlacement','pillWidth','menuFill','surface','menuCase','menuWeight','menuTracking']){
      if(panoramaHeader&&(key==='brandPlacement'||key==='pillWidth'))continue
      if(!pillMode&&['brandPlacement','pillWidth','menuFill'].includes(key))continue
      if(pillMode&&key==='surface')continue
      const c=controls[key]
      const values=key==='menu'?['default',...c.values.filter(v=>v!=='capsule')]:['default',...c.values]
      const current=key==='menu'&&menuMode==='capsule'?'pills':(key==='brandPlacement'&&menuMode==='capsule'&&!b.style?.brandPlacement?'inside':(b.style?.[key]||'default'))
      const select=field(bar,c.label,current,value=>change(edit('style',{key,value})),values)
      if(['menuCase','menuWeight','menuTracking'].includes(key)){
        const names={default:'Standard',uppercase:'ALL CAPS',sentence:'First letter uppercase',lowercase:'all lowercase',tight:'Tight',wide:'Spaced'}
        for(const option of select.options)option.text=names[option.value]||option.value
      }
    }
  }
  const jump=element('div');jump.className='tabs inspector-tabs';inspector.append(jump)
  const copy=groupPanel(inspector,b,header?'Brand identity':'Content',true)
  const content=b.type==='hero' && draft.data.compositionVersion===2?{presentation:'slideshow',...b.content}:b.content||{}
  const chiavari=draft.data.chiavariOutline===1
  const designed=chiavari&&draft.data.chiavariDesign===1
  const pageVideo=chiavari&&!draft.sharedSections.includes(b)&&!['hero','gallery'].includes(b.type)
  const heroMedia=b.type==='hero'&&(chiavari||draft.data.designEdition)
  const galleryMedia=b.type==='gallery'&&(chiavari||draft.data.designEdition===2)
  const about=b.purpose==='about-story' && draft.data.designEdition===2
  const aboutGallery=about && b.style?.aboutMode==='gallery'
  const aboutLabels={eyebrow:'Eyebrow',introTitle:'Section heading',introBody:'Introduction',highlight:'Highlight pill',title:'Story heading',body:'Story text',specialtyOne:'First specialty',detailOne:'First specialty description',specialtyTwo:'Second specialty',detailTwo:'Second specialty description',action:'Button text',target:'Button destination'}
  const priority=['eyebrow','title','body','action','target']
  if(draft.data.designEdition===2 && draft.sharedSections.includes(b) && ['header','footer'].includes(b.type)){
    const brand=field(copy,'Brand text',content.title||draft.data.shop.name,value=>change(edit('text',{key:'title',value})))
    if(header){
      brand.rows=1
      if(panoramaHeader){
        field(copy,'City (site-wide)',draft.data.shop.city||'',value=>change(edit('business',{key:'city',value}))).rows=1
        const label=element('label'),toggle=element('input')
        label.className='header-city-toggle';toggle.type='checkbox';toggle.checked=b.style?.headerCity!=='hidden'
        toggle.onchange=()=>change(edit('style',{key:'headerCity',value:toggle.checked?'default':'hidden'}))
        label.append(toggle,document.createTextNode('Show city in header'));copy.append(label)
      }
      const links=element('div');links.className='header-shortcuts';copy.append(links)
      const logo=draft.theme['ab-website-theme']==='dark'?'dark':'light'
      inspectorIcon(button(links,'Edit logo',()=>openSiteSetting('brand-'+logo)),true)
      inspectorIcon(button(links,'Menu links',()=>openSiteSetting('site-navigation')),true)
    }
  }
  const panoramaServices=b.type==='services'&&draft.theme['ab-composition']==='panorama'
  const workshopBenefit=b.type==='text'&&b.purpose==='benefit'&&b.media?.length&&b.items?.length
  const angled=b.type==='services'&&b.layout.mode==='angled-photo'
  const serviceCards=b.type==='services'&&b.layout.mode==='service-cards'
  const mode=b.layout.mode
  const workshop=workshopLayouts.some(g=>g.modes.includes(mode))
  const family=b.purpose==='family-plan',offer=['offer-light','offer-dark'].includes(mode)
  const booking=['booking-angle','booking-inset'].includes(mode),autoFooter=['footer-midnight','footer-white'].includes(mode)
  const reviewLayout=['review-quotes','review-cards'].includes(mode)
  const benefitBand=workshopBenefit&&content.benefitDesign==='band'
  if(designed&&workshopBenefit&&!benefitBand)button(copy,'Use compact Why Choose Us design',()=>change(edit('benefit-band')))
  const authoredFields={...content},afterCopy=[]
  if(autoFooter){
    designChoices(copy,'linkArrow','Footer link arrow',['right','diagonal','hidden'],content.linkArrow||'right',value=>change(edit('text',{key:'linkArrow',value})))
    const social=groupPanel(inspector,b,'Social media',true)
    designChoices(social,'socialStyle','Icon style',['outline','solid','brand','network'],content.socialStyle||'outline',value=>change(edit('text',{key:'socialStyle',value})))
    const rows=(content.social!==undefined?content.social.split('·').filter(Boolean):['facebook','instagram','youtube'].filter(k=>content[k]).map(k=>k+'|'+content[k])).map(e=>e.split('|')).filter(r=>socialNetworks[r[0]])
    const save=next=>change(edit('text',{key:'social',value:next.map(r=>r.join('|')).join('·')}))
    const socialRow=(id,row,index)=>{
      const net=socialNetworks[id],box=element('div'),head=element('div'),saved=Boolean(row)
      box.className='social-row';head.className='social-head';head.append(pathIcon(net.path),element('strong',net.label))
      const url=element('input'),name=id==='other'?element('input'):null
      url.type='text';url.inputMode='url';url.autocomplete='off';url.spellcheck=false;url.placeholder=net.example;url.value=row?.[1]||'';url.dataset.field='social-'+(saved?index:'new-'+id)
      if(name){name.type='text';name.maxLength=30;name.placeholder='Name shown on hover, e.g. Our blog';name.value=row?.[2]||''}
      const commit=()=>{
        let value=url.value.trim()
        if(id==='whatsapp'&&/^[+()\d\s.-]{6,}$/.test(value))value='https://wa.me/'+value.replace(/\D/g,'')
        else if(value&&!/^[a-z][a-z0-9+.-]*:\/\//i.test(value))value='https://'+value
        if(!value){socialDraft=socialDraft.filter(d=>d!==id);if(saved)save(rows.filter((_,j)=>j!==index));else refreshPanels();return}
        let parsed;try{parsed=new URL(value)}catch{}
        const host=parsed?.hostname.replace(/^www\./,'')||'',label=(name?.value||'').replace(/[|·]/g,' ').trim()
        const ok=parsed?.protocol==='https:'&&!parsed.username&&!parsed.password&&(name?host.includes('.')&&!/^[\d.]+$/.test(host)&&label:net.hosts.some(h=>host===h||host.endsWith('.'+h))&&parsed.pathname.replaceAll('/',''))
        if(!ok){url.setCustomValidity(name?(label?'Enter a full web address, like https://www.example.com':'Add a short name first, like Our blog.'):id==='whatsapp'?'Type your WhatsApp phone number, with country code.':"This doesn't look like "+(/^[aeiou]/i.test(net.label)?'an ':'a ')+net.label+" link. Open your profile and copy the address from your browser.");url.reportValidity();return}
        socialDraft=socialDraft.filter(d=>d!==id)
        const entry=name?[id,value,label]:[id,value],next=[...rows]
        if(saved)next[index]=entry;else next.push(entry)
        save(next)
      }
      url.oninput=()=>url.setCustomValidity('');url.onchange=commit;if(name)name.onchange=()=>url.value.trim()&&commit()
      if(saved){
        button(head,'↑',()=>{const next=[...rows];[next[index-1],next[index]]=[next[index],next[index-1]];save(next)},index===0).title='Move earlier'
        button(head,'↓',()=>{const next=[...rows];[next[index+1],next[index]]=[next[index],next[index+1]];save(next)},index===rows.length-1).title='Move later'
      }
      const remove=button(head,'',()=>{if(saved)save(rows.filter((_,j)=>j!==index));else{socialDraft=socialDraft.filter(d=>d!==id);refreshPanels()}});remove.className='social-remove';remove.append(outlineIcon('Remove'),'Remove')
      box.append(head,url);if(name)box.append(name);social.append(box)
      if(!saved)setTimeout(()=>url.focus())
    }
    rows.forEach((row,index)=>socialRow(row[0],row,index))
    socialDraft.filter(id=>id==='other'||!rows.some(r=>r[0]===id)).forEach(id=>socialRow(id))
    if(rows.length+socialDraft.length<8){
      const picker=element('div');picker.className='social-picker';picker.hidden=true
      button(social,'Add social profile',()=>{picker.hidden=!picker.hidden})
      for(const [id,net] of Object.entries(socialNetworks)){
        if(id!=='other'&&(rows.some(r=>r[0]===id)||socialDraft.includes(id)))continue
        const choice=button(picker,'',()=>{socialDraft.push(id);refreshPanels()});choice.append(pathIcon(net.path),element('span',net.label))
      }
      social.append(picker)
    }
  }
  if(serviceCards){
    const strip=groupPanel(copy,b,'Highlights and courtesy car')
    for(const [key,fallback] of Object.entries(serviceCardCopy)){
      if(key!=='body')field(strip,labelFor(key),content[key]??fallback,value=>change(edit('text',{key,value})))
    }
  }
  if(designed&&!draft.sharedSections.includes(b)){
    if(['hero','services','service-detail','gallery','process','faq','reviews','area','legal','stock','contact','insurance','estimate','about','comune-detail'].includes(b.type)||b.purpose==='benefit'){
      if(b.purpose==='workshop-contact'){authoredFields.mapEyebrow??='Dove trovarci';authoredFields.areaEyebrow??='Area di intervento'}
      else if(!(b.type==='service-detail'&&b.variant==='related')&&(b.type!=='hero'||(content.heroLead||'eyebrow')==='eyebrow')){
        const source=frame.contentDocument?.querySelector('[data-ab-section="'+CSS.escape(b.id)+'"] [data-eyebrow-field=eyebrow]')
        authoredFields.eyebrow??=source?.textContent||''
      }
    }
    const local=(key,title,values,initial)=>designChoices(copy,key,title,values,content[key]||initial,value=>change(edit('text',{key,value})))
    if(workshopBenefit||b.type==='gallery'||b.type==='service-detail'&&b.variant!=='related'){
      const corners=field(copy,'Media corners',content.mediaCorners||(b.type==='service-detail'?'soft':'square'),value=>change(edit('text',{key:'mediaCorners',value})),['square','soft','round'])
      ;['Square','Soft corners','Rounded'].forEach((name,i)=>corners.options[i].textContent=name)
      if(b.type==='gallery'&&b.media.length<24)videoUpload(copy,'Add gallery video · MP4 or WebM · up to 4 MiB','video/mp4,video/webm',edit('gallery-add'))
      if(workshopBenefit)videoUpload(copy,'Use video in media column · MP4 or WebM · up to 4 MiB','video/mp4,video/webm',edit('text',{key:'sectionVideo'}))
    }
    if(mode==='pulse-contact'){
      const province=field(copy,'Map province',content.mapProvince,value=>change(edit('text',{key:'mapProvince',value})),Object.keys(pulseProvinces))
      for(const option of province.options)option.textContent=pulseProvinces[option.value][1]+' ('+option.value+')'
      for(const [key,label] of [['lat','Pin latitude'],['lng','Pin longitude']])
        field(copy,label,content[key]||String(draft.data.shop[key]??''),value=>change(edit('text',{key,value}))).rows=1
    }
    if(offer){
      local('offerTone','Promotion background',['layout','red','orange','black','brand'],'layout')
      local('saleGraphic','Discount graphic',['tag','percent','hidden'],'tag')
      if(content.saleGraphic!=='hidden'){
        local('discountTone','Discount badge background',['red','orange','black','brand'],'red')
        const label=element('label','Discount (%)'),input=element('input')
        input.type='number';input.min=0;input.max=100;input.step=1;input.required=true;input.value=content.discount;input.dataset.field='discount'
        input.onchange=()=>{if(input.reportValidity())change(edit('text',{key:'discount',value:input.value}))}
        label.append(input);copy.append(label)
      }
    }
    if(mode==='photo-steps'){local('stepShape','Step photo shape',['circle','square','rounded','soft'],'circle');local('stepSize','Step photo size',['small','medium','large'],'small')}
    if(mode==='concern-list')local('concernIcon','Icon beside each question',['visible','hidden'],'visible')
    if(mode==='quote-photo'||offer||booking)afterCopy.push(()=>{
      field(copy,'Second button text',content.secondary||'',value=>change(edit('text',{key:'secondary',value})))
      field(copy,'Second button destination',content.secondaryTarget||'services',value=>change(edit('text',{key:'secondaryTarget',value})),['services','estimate'])
    })
    if(b.type==='hero'){
      if(b.id==='home-hero'&&draft.data.chiavariInspection!==1)button(copy,'Use Chiavari reference header and Hero',()=>change({operation:'apply-inspection-design'}))
      local('heroLead','Above the headline',['eyebrow','reviews','hidden'],'eyebrow')
      if(content.heroLead==='reviews')field(copy,'Rating or short quote',content.rating||'4,8 · 12 recensioni',value=>change(edit('text',{key:'rating',value})))
      local('heroButtons','Hero buttons',['none','one','two'],'one')
      if(content.heroButtons!=='none'){
        authoredFields.action??='Preventivo';authoredFields.target??='estimate'
        if(content.heroButtons==='two')afterCopy.push(()=>{
          field(copy,'Second button text',content.secondary||'Scopri i servizi',value=>change(edit('text',{key:'secondary',value})))
          field(copy,'Second button destination',content.secondaryTarget||'services',value=>change(edit('text',{key:'secondaryTarget',value})),['services','estimate'])
        })
      }
    }
    if(b.type==='services'){
      authoredFields.body??=serviceCards?serviceCardCopy.body:page==='services'?'Interveniamo su tutte le marche. Preventivo gratuito, ricambi garantiti 12 mesi, nessun lavoro senza approvazione scritta.':''
      authoredFields.title??=page==='services'?'Tutti i servizi':''
      if(!angled)local('cardMedia','Card artwork',['icon','photo'],'icon')
      if(angled||content.cardMedia!=='photo'){
        local('iconBackdrop','Icon background',['filled','plain'],angled?'plain':'filled')
        local('iconAlign','Icon position',['left','center','right'],'left')
        local('iconSize','Icon size',['small','medium','large'],'small')
      }
      if(!angled)field(copy,'Service link text',content.linkText||'Scopri',value=>change(edit('text',{key:'linkText',value})))
      local('linkArrow','Link arrow',['right','diagonal','hidden'],'right')
    }
    if(b.type!=='service-detail')local('alignment','Alignment',['left','center','right'],serviceCards||['workshop-mosaic','photo-steps','review-quotes'].includes(mode)&&!(mode==='workshop-mosaic'&&page==='home'&&draft.data.editorialHomepage===1)?'center':'left')
    if(b.type==='hero'?b.style?.heroButtons!=='none':b.type==='gallery'?b.media.length>6:b.type==='service-detail'?true:['quote-photo','offer-dark','offer-light','booking-angle','booking-inset'].includes(mode)){
      const icons=Object.keys(buttonIcons).concat('none'),live=n=>frame.contentDocument?.getElementById(b.id)?.querySelector(':is('+(n?'.cd-secondary,.ab-secondary,.ws-actions a:nth-child(2),.ws-offer-actions a:nth-child(2),.ws-booking-actions a:nth-child(2)':'.cd-primary,.ab-cta,.ab-service-more,.ws-actions a:first-child,.ws-offer-actions a:first-child,.ws-booking-actions a:first-child,.ws-gallery button')+')>svg[data-button-icon]')?.dataset.buttonIcon||'none'
      if(b.type==='gallery')authoredFields.action??=mode==='workshop-mosaic'?'Mostra altre foto':'Mostra altri '+(b.media.length-6)+' elementi'
      local('actionIcon','Button icon',icons,live(0));local('actionSize','Button text size',['normal','large'],'normal')
      if(b.type==='service-detail'?b.variant!=='related':content.secondary&&(b.type!=='hero'||b.style?.heroButtons==='two')){local('secondaryIcon','Second button icon',icons,live(1));local('secondarySize','Second button text size',['normal','large'],'normal')}
    }
    if(!workshop&&['process','gallery','services'].includes(b.type)){
      const columns=b.type==='services'?['1','2','3','4']:['1','2','3']
      local('columns','Columns',columns,b.type==='services'&&!serviceCards&&!angled?'4':'3')
    }
  }
  const keys=Object.keys(panoramaServices||workshopBenefit?{eyebrow:'',title:'',body:'',...authoredFields}:authoredFields).filter(key=>!(key==='title'&&draft.sharedSections.includes(b)))
  if(about)keys.sort((a,b)=>Object.keys(aboutLabels).indexOf(a)-Object.keys(aboutLabels).indexOf(b))
  else if(!panoramaServices&&!workshopBenefit)keys.sort((a,b)=>(priority.includes(a)?priority.indexOf(a):9)-(priority.includes(b)?priority.indexOf(b):9))
  for(const key of keys){const value=authoredFields[key]
    if((key==='footerBadge'&&mode!=='footer-midnight')||(key==='footerHighlights'&&mode!=='footer-white')||['facebook','instagram','youtube','mediaCorners'].includes(key))continue
    if(['mapProvince','saleGraphic','discount','discountTone','offerTone','stepShape','stepSize','concernIcon','highlightIcons','actionIcon','actionSize','secondaryIcon','secondarySize'].includes(key)||mode==='pulse-contact'&&['lat','lng','eyebrow','body'].includes(key)||!offer&&!family&&['oldPrice','salePrice','validity'].includes(key)||key==='highlights'&&!booking&&!offer&&!family&&b.type!=='service-detail'&&!['quote-photo','workshop-mosaic'].includes(mode)||key==='highlights'&&b.type==='service-detail'||key==='benefitDesign'||key!=='body'&&Object.hasOwn(serviceCardCopy,key))continue
    if(key==='highlights'){renderHighlightsEditor(copy,content,b);continue}
    if(designed&&(['factSource','factLayout','factHeading','rating','heroButtons','secondary','companyPosition','companyIcon','addressIcon','phoneIcon','hoursIcon','alignment','columns','eyebrowStyle','cardMedia','iconBackdrop','iconAlign','iconSize','linkText','linkArrow'].includes(key)||b.type==='hero'&&(key==='eyebrow'&&(content.heroLead||'eyebrow')!=='eyebrow'||['action','target'].includes(key)&&content.heroButtons==='none')))continue
    if(b.purpose==='promotion'&&b.cards?.length&&['action','target'].includes(key))continue
    if(aboutGallery&&!['eyebrow','introTitle','introBody'].includes(key))continue
    if(b.type==='hero'&&b.style?.heroButtons==='none'&&['action','target'].includes(key))continue
    if(key==='sectionVideo'||chiavari&&['presentation','clip'].includes(key)||key.endsWith('En')||['secondaryTarget','heroLead','brands','companyDetails','arrowGlyph'].includes(key))continue
    if(draft.data.designEdition && (['presentation','clip','eyebrowStyle','secondary','trust','info','partners','rating'].includes(key)||b.variant==='next'&&key==='body'))continue
    const input=field(copy,family?({eligibility:'Eligible vehicles',salePrice:'Plan price'}[key]||key):about?(aboutLabels[key]||key):panoramaServices||workshopBenefit?({body:'Subtitle',eyebrow:'Eyebrow'}[key]||key):key,value||'',v=>change(edit('text',{key,value:v})),key==='presentation'?['image','slideshow','video']:key==='provider'?['atlas','osm']:key==='target'?(spec.destinations||[]).filter(slug=>draft.pages.some(p=>p.slug===slug)):undefined)
    if(['eyebrow','title','body'].includes(key)){
      const iconName={eyebrow:'Eyebrow',title:'Heading',body:'Subtitle'}[key]
      input.parentElement.prepend(outlineIcon(iconName));input.parentElement.classList.add('copy-field')
      if(key!=='body')input.rows=1
    }
  }
  afterCopy.forEach(add=>add())
  if(b.purpose==='final-cta' && draft.patterns?.[b.id]){
    field(copy,'Second button text',content.secondary||'',value=>change(edit('text',{key:'secondary',value})))
    if(content.secondary)field(copy,'Second button destination',content.secondaryTarget||'services',value=>change(edit('text',{key:'secondaryTarget',value})),draft.pages.filter(p=>p.slug!=='service-detail').map(p=>p.slug))
  }
  if(b.cards?.length && (reviewLayout||draft.patterns?.[b.id])){
    const review=b.type==='reviews',offer=b.purpose==='promotion'
    const names={title:review?'Client name':'Title',body:review?'Review text':'Description',rating:'Stars',initials:'Client initials',source:'Source or sample label',label:'Offer label',expiry:'Expiry date',price:'Display price',buttons:'Number of buttons',action:'First button text',target:'First destination',secondary:'Second button text',secondaryTarget:'Second destination'}
    for(const [index,card] of b.cards.entries()){
      const box=repeatPanel(copy,b,'pattern/'+b.cards.length,index,(review?'Review ':offer?'Promotion ':'Trust detail ')+(index+1)+' · '+card.title)
      const op=key=>edit('pattern-card',{key,index})
      for(const key of Object.keys(names)){
        if(!(key in card)||['secondary','secondaryTarget'].includes(key)&&card.buttons==='1')continue
        const choices=key==='rating'?['1','2','3','4','5']:key==='buttons'?['1','2']:['target','secondaryTarget'].includes(key)?draft.pages.filter(p=>p.slug!=='service-detail').map(p=>p.slug):undefined
        if(key==='expiry'){
          const label=element('label',names[key]),input=element('input');input.type='date';input.dataset.field=names[key];input.value=card[key];input.onchange=()=>change({...op(key),value:input.value});label.append(input);box.append(label)
        }else field(box,names[key],card[key],value=>change({...op(key),value}),choices)
      }
      if('image' in card){const media=element('details');media.append(element('summary',review?'Profile photo or initials':'Promotion image'));box.append(media);imageField(media,card.image,card.title,op('image'));if(review&&card.image)button(media,'Use initials',()=>change({...op('image'),value:''}))}
      if(review)button(box,'Remove review',()=>change(edit('review-remove',{index})),b.cards.length===1)
    }
    if(review)button(copy,'Add review',()=>change(edit('review-add')),b.cards.length>=12)
  }
  if(panoramaServices){
    const grid=['gallery-grid','night-grid'].includes(b.layout.mode)
    const fields=element('fieldset');fields.className='service-card-settings';fields.append(element('legend','Service cards'));copy.append(fields)
    for(const key of ['cardMedia','cards','serviceColumns']){
      const value=key==='serviceColumns'&&!grid?'default':b.style?.[key]||'default'
      visualChoice(fields,key,value,next=>{
        const ops=[]
        if(key==='serviceColumns'&&next!=='default'&&!grid)ops.push(edit('layout',{value:'gallery-grid'}))
        ops.push(edit('style',{key,value:next}));change(...ops)
      })
    }
  }
  if(panoramaServices){
    const hover=field(copy,controls.serviceHover.label,b.style?.serviceHover||'default',
      value=>change(edit('style',{key:'serviceHover',value})),['default','fill'])
    hover.options[0].text='Outline';hover.options[1].text='Fill with icon color'
    const hasIcon=b.style?.cardMedia==='icon'||(b.style?.cardMedia!=='photo'&&(page!=='services'||b.variant==='section'))
    if(hasIcon||b.style?.serviceHover==='fill'){
      const group=element('fieldset'),row=element('div')
      group.className='tone-picker';group.dataset.field=controls.serviceShade.label
      group.style.setProperty('--color-accent',draft.theme['color-accent'])
      group.append(element('legend',controls.serviceShade.label),row);copy.append(group)
      for(const value of ['0','100','200','300','400','default','600','700','800','900']){
        const level=value==='default'?'500':value,label=element('label'),input=element('input'),sample=element('i')
        input.type='radio';input.name='serviceShade';input.value=value;input.checked=(b.style?.serviceShade||'default')===value
        label.title=value==='default'?'500 · Original brand color':'Brand shade '+level
        input.setAttribute('aria-label',label.title);sample.style.backgroundColor='var(--ab-accent-'+level+')'
        input.onchange=async()=>{await change(edit('style',{key:'serviceShade',value}));document.querySelector('input[name=serviceShade]:checked')?.focus()}
        label.append(input,sample,element('span',level));row.append(label)
      }
    }
  }
  if(b.type==='partner-logos'){
    button(copy,'Add partner logo',()=>openPartnerLogo('',-1),b.media.length>=24)
    field(copy,'Brand names (one per line)',content.brands||'',v=>change(edit('text',{key:'brands',value:v})).then(refreshPartnerLogoRows))
    const rows=element('div');rows.dataset.partnerRows='';copy.append(rows);fillPartnerLogoRows(rows,b)
  }
  if(b.type==='hero'&&draft.data.designEdition){
    const count=b.style?.heroButtons||'default'
    field(copy,'Hero buttons',count,v=>{
      const ops=[edit('style',{key:'heroButtons',value:v})]
      if(['one','two'].includes(v)&&!content.action)ops.push(edit('text',{key:'action',value:'Richiedi un preventivo'}))
      if(v==='two'&&!content.secondary)ops.push(edit('text',{key:'secondary',value:'Esplora i servizi'}))
      change(...ops)
    },['default','none','one','two'])
    const defaultSecondary=b.layout.mode==='marketing'||b.layout.details==='carry'||draft.theme['ab-composition']==='editorial'&&b.layout.mode==='split'
    if(count==='two'||count==='default'&&defaultSecondary){
      field(copy,'Second button text',content.secondary||'',v=>change(edit('text',{key:'secondary',value:v})))
    }
    if(count==='two'||count==='default'&&defaultSecondary&&content.secondary)field(copy,'Second button style',b.style?.heroSecondary||'default',v=>change(edit('style',{key:'heroSecondary',value:v})),['default','outline','black','white'])
    const lead=field(copy,'Above the headline',content.heroLead||(content.rating?'reviews':'eyebrow'),v=>change(edit('text',{key:'heroLead',value:v})),['eyebrow','reviews'])
    lead.options[0].textContent='Eyebrow text';lead.options[1].textContent='Review summary'
    if(lead.value==='reviews')field(copy,'Review summary',content.rating||'',v=>change(edit('text',{key:'rating',value:v})))
  }
  if(b.type==='hero'&&(b.layout.mode==='marketing'||b.layout.details==='carry')){
    const facts=groupPanel(inspector,b,'Marketing details',true)
    if(draft.theme['ab-composition']==='panorama'&&b.layout.mode==='marketing'){
      field(facts,'Company details',content.companyDetails||'visible',value=>change(edit('text',{key:'companyDetails',value})),['visible','hidden'])
    }
    const fields=draft.theme['ab-composition']==='panorama'&&b.layout.mode==='marketing'?['info']:['trust','info','partners']
    for(const key of fields)field(facts,key,content[key]||'',v=>change(edit('text',{key,value:v}))).placeholder='Leave blank to hide'
  }
  if(draft.data.designEdition===2 && b.type==='hero' && !['none','one'].includes(b.style?.heroButtons) && (b.style?.heroButtons==='two'||b.layout.mode==='marketing'||b.layout.details==='carry'||draft.theme['ab-composition']==='editorial'&&b.layout.mode==='split')){
    const pages=draft.pages.filter(p=>p.slug!=='service-detail')
    const dest=field(copy,'Second button destination',content.secondaryTarget||(content.target==='services'?'estimate':'services'),v=>change(edit('text',{key:'secondaryTarget',value:v})),pages.map(p=>p.slug))
    for(const option of dest.options)option.textContent=pageLabel(option.value)
  }
  if(draft.data.designEdition){
    const fields=['title','body','eyebrow','action','secondary','trust','info','partners'].filter(key=>content[key])
    if(fields.length&&advancedMode()){
      const group=groupPanel(inspector,b,'English translation')
      for(const key of fields)field(group,labelFor(key)+' (English)',content[key+'En']||'',value=>change(edit('text',{key:key+'En',value}))).placeholder=content[key]
    }
  }
  if(b.type==='map'&&b.content.provider)copy.append(element('small',spec.compatibility))

  const precision=/^(type(Family|Size|Weight|Leading|Tracking)|(?:mobile)?(?:padTop|padBottom|padLeft|padRight|outerMargin|margin(?:Top|Right|Bottom|Left)|elementGap))$/i
  const supported=Object.entries(controls).filter(([key,c])=>draft.data.designEdition&&(!['footerAction','gridRows'].includes(key)||draft.data.designEdition===2)&&c.types.includes(b.type))
  if(supported.length||draft.data.designEdition&&content.eyebrow){
    const style=groupPanel(inspector,b,'Appearance',true)
    const layout=groupPanel(inspector,b,'Layout',true)
  if(advancedMode()&&draft.data.designEdition){
    const groups=new Map()
    for(const [key,c] of Object.entries(controls)){
      if(!precision.test(key)||!c.types.includes(b.type))continue
      const typography=key.startsWith('type'),mobile=key.startsWith('mobile')
      const title=typography?'Typography':mobile?'Mobile spacing · up to 767 px':'Desktop spacing'
      if(!groups.has(title))groups.set(title,groupPanel(typography?style:layout,b,title))
      const input=field(groups.get(title),c.label,b.style?.[key]||'default',v=>change(edit('style',{key,value:v})),['default',...c.values])
      if(!typography||key==='typeSize')for(const o of input.options)if(o.value!=='default')o.text=o.value+' px'
    }
  }
    if(content.eyebrow&&!(b.type==='hero'&&(content.heroLead==='reviews'||!content.heroLead&&content.rating)))field(style,'eyebrowStyle',content.eyebrowStyle||'plain',value=>change(edit('text',{key:'eyebrowStyle',value})),['plain','filled','outline','none'])
    for(const [key,c] of supported){
      const hasCTA=b.type==='hero'||b.purpose==='promotion'||b.purpose==='final-cta'||Boolean(content.action)||b.type==='header'||b.type==='service-detail'||b.type==='footer'&&draft.data.shop.phone
      if(b.type==='hero'&&(key==='ctaDisplay'||key==='ctaIcon'&&b.style?.heroButtons==='none'))continue
      if(['ctaIcon','ctaDisplay','ctaSecondary'].includes(key)&&(!hasCTA||key==='ctaSecondary'&&!['promotion','final-cta'].includes(b.purpose)))continue
      if(key==='detailIcon'&&!(b.type==='services'||b.purpose==='proof'||b.purpose==='benefit'||['process','reviews'].includes(b.type)&&draft.patterns?.[b.id]||b.type==='faq'&&b.purpose!=='concerns'&&draft.patterns?.[b.id]||b.type==='hero'&&draft.theme['ab-composition']==='panorama'&&(content.heroLead==='reviews'||!content.heroLead&&content.rating)))continue
      if(['ctaIcon','detailIcon'].includes(key)){
        const selectedIcon=b.style?.[key]||'auto'
        const choose=button(style,c.label+' · '+(automotiveIcons[selectedIcon]?.label||(selectedIcon==='none'?'None':'Default')),()=>openIconLibrary({heading:key==='ctaIcon'?'Choose button icon':'Choose detail icon',name:labelFor(b.type),serviceIcon:selectedIcon,priority:key==='ctaIcon'?['phone','pin','clock','building','key']:undefined},0,id=>change(edit('style',{key,value:id==='auto'?'default':id}))))
        if(automotiveIcons[selectedIcon])choose.prepend(illustration(selectedIcon))
        continue
      }
      if(['overlayTint','overlayAlpha','overlayAngle'].includes(key)&&!(b.type==='hero'&&['marketing','immersive','spotlight'].includes(b.layout.mode)&&b.media.length||['promotion','final-cta'].includes(b.purpose)))continue
      if(precision.test(key)||['heroButtons','heroSecondary'].includes(key))continue
      if(key==='sectionDivider'&&draft.data.designEdition!==2 || key==='aboutMode' || key==='composition'&&about || key==='logoDivider'&&draft.data.designEdition===2)continue
      if(panoramaServices&&['cards','cardMedia','serviceColumns','serviceShade','serviceHover'].includes(key))continue
      if(header&&['headerPosition','menu','pillWidth','brandPlacement','menuFill','surface','menuCase','menuWeight','menuTracking'].includes(key))continue
      if(panoramaHeader&&['brandPlacement','pillWidth','headerCity'].includes(key))continue
      if(c.kit && c.kit!==draft.theme['ab-composition'])continue
      if(['logoLoop','logoSpeed'].includes(key)&&b.layout.mode==='logo-grid')continue
      if(key==='logoSpeed'&&b.style?.logoLoop==='off')continue
      if(key==='cardSymbol'&&panoramaServices&&b.style?.serviceArrow)continue
      if(['reviewFill','reviewEdge','menuCase'].includes(key)&&draft.theme['ab-composition']!=='panorama')continue
      if(['reviewFill','reviewEdge'].includes(key)&&(content.heroLead|| (content.rating?'reviews':'eyebrow'))!=='reviews')continue
      if(!advancedMode()&&!['align','ctaDisplay','ctaSecondary'].includes(key)&&!(header&&key==='language')&&!c.kit&&!['reviewFill','reviewEdge','menuFill','menuCase','brandPlacement','pillWidth','menu','surface','weight','spacing','mobileSpacing','align','headerPosition','footerAction','sectionDivider'].includes(key))continue
      if(['overlay','fit','focal'].includes(key)&&!b.media?.length)continue
      if(key==='gridRows' && b.layout.mode==='rail')continue
      if(key==='composition'&&b.type==='text'&&b.variant==='introduction'&&b.media?.length)continue
      if(['composition','footerLayout','mapFrame'].includes(key)&&choices.some(choice=>choice.key===key))continue
      if(['fit','focal'].includes(key))continue
      const host=['spacing','mobileSpacing','width','height','align','placement','gridRows','headerPosition'].includes(key)?layout:style
      if(['align','introAlign','cardTitleAlign'].includes(key)){
        visualChoice(host,key,b.style?.[key]||'default',next=>change(edit('style',{key,value:next})))
        continue
      }
      const values=['default',...c.values].filter(value=>key!=='surface'||header||!['brand','transparent'].includes(value))
      const choice=field(host,c.label,b.style?.[key]||'default',value=>change(edit('style',{key,value})),values)
      if(key==='sectionDivider'){
        ['None','Full width','Content boxed'].forEach((label,i)=>choice.options[i].text=label)
        if(!b.style?.sectionDivider && b.style?.logoDivider==='visible')choice.value='full'
      }
      if(key==='logoLoop')choice.options[0].text='On · default'
      if(key==='logoDivider')choice.options[0].text='Hidden · default'
      if(key==='logoSpeed'){
        ['Normal · 30 seconds (default)','Slow · 50 seconds','Normal · 30 seconds','Fast · 16 seconds'].forEach((text,i)=>{choice.options[i].text=text})
      }
      if(key==='serviceArrow'){
        choice.options[0].text='Use card icon';choice.options[1].text='Right arrow';choice.options[2].text='Diagonal arrow';choice.options[3].text='Chevron';choice.options[4].text='Long arrow';choice.options[6].text='No arrow'
        if(b.style?.serviceArrow==='custom')field(style,'Custom arrow',content.arrowGlyph||'↗',value=>change(edit('text',{key:'arrowGlyph',value}))).maxLength=8
      }
    }
  }
  const media=pageVideo||b.media?.length||['hero','gallery','partner-logos','services','service-detail'].includes(b.type) ? groupPanel(inspector,b,'Media Studio',true) : null
  if(pageVideo){
    videoUpload(media,'Section video · MP4 or WebM · up to 4 MiB','video/mp4,video/webm',edit('text',{key:'sectionVideo'}))
    if(content.sectionVideo)button(media,'Remove section video',()=>change(edit('text',{key:'sectionVideo',value:''})))
  }
  if(galleryMedia&&b.media.length<24){
    videoUpload(media,'Add gallery video · MP4 or WebM · up to 4 MiB','video/mp4,video/webm',edit('gallery-add'))
    const add=element('details');add.append(element('summary','Add gallery image'));media.append(add);imageField(add,'','',edit('gallery-add'))
  }
  if(aboutGallery && b.media.length<12){
    const add=element('details');add.append(element('summary','Add gallery photo'));media.append(add)
    imageField(add,'','',edit('about-photo-add'))
  }
  if(b.type==='partner-logos'&&b.media.length<24){
    const add=element('details');add.append(element('summary','Add a partner logo'));media.append(add)
    imageField(add,'','',edit('logo-add'))
  }
  if(heroMedia)field(media,'presentation',content.presentation||'slideshow',value=>change(edit('text',{key:'presentation',value})),['image','slideshow','video'])
  if(media&&b.type==='hero'&&draft.data.designEdition&&b.media?.length){
    for(const key of ['fit','focal']){
      const choices=controls[key]
      field(media,choices.label,b.style?.[key]||'default',value=>change(edit('style',{key,value})),['default',...choices.values])
    }
  }
  if(media&&heroMedia&&content.presentation==='video'){
    const player=element('video');player.controls=true;player.preload='none';player.className='clip-preview'
    player.dataset.hero=b.id;media.append(player)
    const current=frame.contentDocument?.getElementById(b.id)?.querySelector('video');if(current){player.src=current.src;player.poster=current.poster}
    const uploads=Object.keys(draft.uploads||{}).filter(k=>draft.uploads[k].startsWith('data:video/'))
    const clips=field(media,'clip',content.clip||(draft.data.designEdition===2?'workshop-meter':'brake-disc'),v=>change(edit('text',{key:'clip',value:v})),[...(draft.data.designEdition===2?['workshop-meter']:['brake-disc','headlight']),...uploads])
    for(const [i,o] of [...clips.options].entries())if(uploads.includes(o.value))o.textContent='Uploaded clip '+(uploads.indexOf(o.value)+1)
  }
  if(media&&heroMedia&&b.media?.length){
    videoUpload(media,'Use a background video · MP4 or WebM · up to 4 MiB','video/mp4,video/webm',edit('text',{key:'clip'}))
  }
  if(draft.data.shop){
    const kitHero=b.type==='hero'&&draft.theme['ab-composition']==='panorama'&&b.layout.mode==='marketing'
    const figmaHero=chiavari&&b.type==='hero'
    const keys=autoFooter?['name','legalName','tagline','address','city','phone','email','piva','openingHours']:mode==='pulse-contact'?['name','address','city','phone','openingHours']:figmaHero?['name','address','city','phone','openingHours']:panoramaHeader?(advancedMode()?['name','phone']:[]):kitHero?['name','phone','openingHours']:b.type==='service-detail'&&b.variant!=='related'?['phone','gbpUrl','googleRating','googleReviewCount']:b.type==='hours' && b.content?.title ? [] : spec.business || []
    const business=keys.length?groupPanel(inspector,b,designed&&figmaHero?'Hero data':'Business details',false,'Business details'):null
    if(figmaHero)field(business,designed?'Show Hero data':'Show company details',content.companyDetails||'visible',value=>change(edit('text',{key:'companyDetails',value})),['visible','hidden']).dataset.field='Show company details'
    if(designed&&figmaHero&&content.companyDetails!=='hidden'){
      const setting=(key,title,choices,fallback)=>designChoices(business,key,title,choices,content[key]||fallback,value=>change(edit('text',{key,value})))
      setting('factSource','What to show',['company','reasons'],'company')
      setting('factLayout','Layout',heroDataLayouts,'classic')
      if(content.factLayout==='editorial')field(business,'Rail heading',content.factHeading||(content.factSource==='reasons'?'Perché sceglierci':'In officina'),value=>change(edit('text',{key:'factHeading',value}))).maxLength=80
      button(business,'Style Company Data',()=>openSiteSetting('company-data-design'))
      designChoices(business,'companyPosition','Placement',['bottom','left','right'],content.companyPosition||'bottom',value=>change(edit('text',{key:'companyPosition',value})))
      if(content.factSource==='reasons'){
        const cards=b.cards||[]
        for(const [index,card] of cards.entries()){
          const details=repeatPanel(business,b,'hero-reason/'+cards.length,index,card.title||'Reason '+(index+1))
          const op=(key,value)=>change(edit('hero-reason',{index,key,value}))
          field(details,'Headline',card.title||'',value=>op('title',value))
          field(details,'Supporting text',card.body||'',value=>op('body',value))
          const key=card.icon||'auto',name=card.title||'Reason',id='reason-icon-'+index
          const pick=button(details,'Choose icon',()=>openIconLibrary({heading:'Choose reason icon',name,id,serviceIcon:key,recommendedIcon:'clipboardtext'},index,value=>op('icon',value)))
          pick.dataset.iconFor=id
          if(key!=='none')pick.prepend(illustration(key==='auto'?'clipboardtext':key))
          button(details,'Remove reason',()=>op('remove',''),cards.length===1)
        }
        button(business,'Add reason',()=>ask('Reason headline','',value=>change(edit('hero-reason',{key:'add',value}))),cards.length>=4)
      }else{
        const icons=element('div');icons.className='cd-fact-icons';business.append(icons)
        for(const [key,name,recommendedIcon] of [['companyIcon','Azienda','building'],['addressIcon','Dove','pin'],['phoneIcon','Telefono','phone'],['hoursIcon','Orari','clock']]){
          if(key==='companyIcon'&&content.factLayout==='contact')continue
        const selected=content[key]||'auto'
          const pick=button(icons,name,()=>openIconLibrary({heading:'Choose company detail icon',id:key,name,serviceIcon:selected,recommendedIcon},0,value=>change(edit('text',{key,value}))))
          pick.dataset.iconFor=key
          if(selected!=='none')pick.prepend(illustration(selected==='auto'?recommendedIcon:selected))
        }
      }
    }
    for(const key of (designed&&figmaHero&&(content.factSource==='reasons'||content.companyDetails==='hidden')?[]:keys)){
      const hours=key==='openingHours'&&figmaHero?(draft.data.shop.hours||[]).map(h=>h.day+' '+(h.closed?'Chiuso':h.open+'–'+h.close)).join('\n'):''
      if(key==='openingHours'){renderHoursEditor(business,draft.data.shop[key]||hours,value=>change(edit('business',{key,value})));continue}
      const input=field(business,key,draft.data.shop[key]||hours,value=>change(edit('business',{key,value})))
      input.placeholder='Unconfirmed'
    }
  }
  const entries=workshopBenefit?groupPanel(copy,b,'Reasons',true):copy
  for(const [index,item] of (b.items||[]).entries()){
    const details=repeatPanel(entries,b,'entries/'+b.items.length,index,item.title||'Item '+(index+1))
    for(const key of (workshopBenefit&&!benefitBand?['title']:['title','body']))field(details,workshopBenefit?(key==='title'?'Reason':'Supporting text'):key,item[key],value=>change(edit('entry',{key,index,value})))
    const trustIcons=b.purpose==='proof'&&['trust-facts','trust-photo'].includes(mode),icons=(content.highlightIcons||'').split('·').map(s=>s.trim())
    const iconList=(at,value)=>b.items.map((_,i)=>i===at?value:icons[i]||'auto').filter((_,i)=>value!==null||i!==at).join('·')
    if(trustIcons){
      const key=icons[index]||'auto',id='trust-icon-'+index
      const live=()=>{const svg=frame.contentDocument?.getElementById(b.id)?.querySelectorAll('li')[index]?.querySelector(':scope>svg')?.cloneNode(true);if(svg){svg.setAttribute('width','16');svg.setAttribute('height','16');svg.removeAttribute('class')}return svg||illustration('clipboardtext')}
      const pick=button(details,'Choose icon · '+(automotiveIcons[key]?.label||(key==='none'?'None':'Default')),()=>openIconLibrary({id,heading:'Choose trust icon',name:item.title||'Trust fact',serviceIcon:key,recommendedIcon:'clipboardtext',priority:['gauge','clipboardtext','seatbelt','key','sparkle','wrench','clock','building'],auto:{label:'Default icon',glyph:()=>key==='auto'?live():['gauge',,'clipboardtext'][index%4]?illustration(['gauge',,'clipboardtext'][index%4]):element('span')}},index,value=>change(edit('text',{key:'highlightIcons',value:iconList(index,value)}))))
      pick.className='glyph-trigger';pick.dataset.iconFor=id
      if(key!=='none')pick.prepend(automotiveIcons[key]?illustration(key):live())
    }
    button(details,workshopBenefit?'Remove reason':'Remove item',()=>trustIcons?change(edit('entry-remove',{index}),edit('text',{key:'highlightIcons',value:iconList(index,null)})):change(edit('entry-remove',{index})),b.items.length===1)
  }
  if(b.items?.length)button(entries,workshopBenefit?'Add reason':b.purpose==='proof'?'Add trust fact':b.type==='faq'?'Add question':'Add step',()=>change(edit('entry-add')),b.items.length>=(mode==='photo-steps'?4:12))
  if(workshopBenefit&&draft.data.designEdition===2){
    const sample=button(copy,'Use Lombardia example',()=>change(edit('benefit-example')))
    sample.title='Replace the Italian copy and reasons with the workshop example'
  }
  if(b.type==='service-detail'){
    const ids=draft.data.services.map(c=>c.id)
    if(!ids.includes(detailService))detailService=ids[0]||''
    if(ids.length&&b.variant!=='related')inspector.querySelector('.inspector-title')?.after(field(inspector,'Preview service',detailService||ids[0],v=>{detailService=v;render()},ids).parentElement)
  }
  const sdPage=b.type==='service-detail'&&b.variant!=='related',sdOthers=sdPage?groupPanel(copy,b,'All services',false,'sd-all'):null
  if(b.type==='services'||sdPage)draft.data.services.forEach((card,index)=>{
    const current=sdPage&&card.id===detailService
    if(current&&seenService!==detailService)for(const kind of ['content','media'])activeItems.set(page+'/'+b.id+'/'+kind,card.id)
    const details=repeatPanel(sdPage&&!current?sdOthers:copy,b,'content',card.id,current?'This page · '+card.name:card.name)
    if(current)details.dataset.thisPage='1'
    if(designed||draft.data.designEdition===2){
      const key=Object.hasOwn(automotiveIcons,card.serviceIcon)?card.serviceIcon:card.recommendedIcon||'wrench'
      details.querySelector('summary').prepend(illustration(key))
      if(b.type==='services'&&(!designed||angled||content.cardMedia!=='photo')){
        const picker=button(details,'Choose icon · '+automotiveIcons[key].label,()=>openIconLibrary({...card,heading:'Choose service icon'},index))
        picker.className='glyph-trigger';picker.dataset.iconFor=card.id;picker.prepend(illustration(key))
        if(!designed&&(b.style?.cardMedia==='photo'||page==='services'&&b.style?.cardMedia!=='icon'))
          details.append(element('small','Choose Icon under Card illustration to show this image on the website.'))
      }
      if(!designed){
        const moves=element('div');moves.className='row';details.append(moves)
        for(const dir of ['up','down']){
          const action=button(moves,'Move '+dir,()=>change(edit('card-move',{key:card.id,index,value:dir})),dir==='up'?index===0:index===draft.data.services.length-1)
          inspectorIcon(action)
        }
      }
    }
    if(designed)field(details,'Link destination',card.destination||'detail',value=>change(edit('card',{key:'destination',index,value})),['detail','estimate','services'])
    for(const key of ['name','short','description']){const input=field(details,designed?({name:'Service title',short:sdPage?'Short text on Services cards':'Card description',description:sdPage?'Intro line on this page':'Service page description'})[key]:key,card[key],value=>change(edit('card',{key,index,value})));input.dataset.cardKey=key
      if(sdPage){input.parentElement.prepend(outlineIcon(key==='name'?'Heading':'Subtitle'));input.parentElement.classList.add('copy-field')}
      if(sdPage&&key==='short'){const tip=element('p','Shows on the Services page and “Other services” cards — not on this detail page.');tip.className='field-hint';input.parentElement.after(tip)}
    }
    if(b.type==='service-detail')for(const [key,hint] of [['price','da €149'],['duration','circa 2 ore'],['includes','Olio e filtri\nControllo freni\nReport scritto']]){
      {const input=field(details,key,card[key]||'',value=>change(edit('card',{key,index,value})));input.placeholder=hint;input.dataset.cardKey=key}
    }
    if(sdPage)renderHighlightsEditor(details,card,current?b:null,(key,value)=>edit('card',{key,index,value}))
    const editPhotoHere=designed&&b.type==='services'&&(angled||content.cardMedia==='photo')
    const cardMedia=angled?groupPanel(details,b,'Card photo',false,'card-photo/'+card.id):editPhotoHere?details:repeatPanel(media,b,'media',card.id,card.name)
    if(draft.data.designEdition===2){
      const symbols={auto:'○',tools:'⚒',wheel:'◎',spark:'ϟ',arrow:'↗'}
      const icons=element('div');icons.className='card-icons';icons.setAttribute('role','group');icons.setAttribute('aria-label','Link symbol');cardMedia.append(element('small','Link symbol'),icons)
      for(const key of ['auto',...Object.keys(cardIcons)]){
        const pick=button(icons,symbols[key],()=>change(edit('card',{key:'symbol',index,value:key})))
        pick.title=cardIcons[key]||'Use section icon';pick.setAttribute('aria-label',pick.title);pick.setAttribute('aria-pressed',String((card.symbol||'auto')===key))
      }
      field(details,'Card opens',card.destination||'detail',value=>change(edit('card',{key:'destination',index,value})),['detail','estimate','services'])
    }
    imageField(cardMedia,card.img,card.name,edit('card',{key:'img',index}))
    inspectorIcon(button(details,'Remove service',()=>change(edit('card-remove',{index}))),true,'Remove')
  })
  if(sdPage){
    seenService=detailService
    const pick=name=>copy.querySelector(':scope>label>[data-field="'+name+'"]')?.parentElement,
      rename=(name,text)=>{const l=pick(name),t=[...l?.childNodes||[]].find(n=>n.nodeType===3);if(t)t.textContent=text;return l},
      top=groupPanel(copy,b,'Top of the page',true,'sd-top'),buy=groupPanel(copy,b,'Buy box',true,'sd-buy')
    top.append(...[pick('eyebrow')].filter(Boolean))
    buy.append(...[rename('action','Main button text'),pick('phoneText'),rename('notice','Note under the buttons')].filter(Boolean))
    buy.append(...copy.querySelectorAll(':scope>fieldset'))
    sdOthers.hidden=!sdOthers.querySelector('.repeat-item')
    copy.append(...[copy.querySelector(':scope>[data-this-page]')].filter(Boolean),top,buy,sdOthers)
  }
  if(b.type==='service-detail'&&b.variant==='related')copy.append(element('small','The cards show the next services automatically. Edit the services themselves on any service page, under All services.'))
  if(b.type==='services'){
    const ids=['tagliando','freni','gomme','diagnosi','revisione','clima','elettrico','olio','lamiera','verniciatura','pdr','cristalli',...(draft.data.designEdition===2?workshopServices.map(s=>s.id):[])].filter(id=>!draft.data.services.some(c=>c.id===id))
    const choices=ids.map(id=>[id,workshopServices.find(s=>s.id===id)?.name||labelFor(id)])
    if(draft.data.designEdition===2)choices.push(['custom','Custom service…'])
    if(choices.length){
      const menu=element('select');menu.setAttribute('aria-label','New service');options(menu,choices);copy.append(menu)
      inspectorIcon(button(copy,'Add service',()=>{
        if(menu.value==='custom')ask('Service name','',value=>change(edit('card-add',{key:uid('custom'),value})))
        else change(edit('card-add',{value:menu.value}))
      },draft.data.services.length>=32),true)
    }
  }
  ;(b.media||[]).forEach((m,index)=>{
    if(mode==='trust-facts'||m.partner || about&&!aboutGallery&&index>0)return
    if(b.type==='gallery'&&m.kind==='video'){
      const box=repeatPanel(media,b,'assets',m.id||b.media.length+'/'+index,'Video '+(index+1))
      const player=element('video');player.controls=true;player.preload='metadata';player.src=draft.uploads[m.asset];player.className='clip-preview';box.append(player)
      field(box,'Video caption',m.caption,value=>change(edit('media',{key:'caption',index,value})))
      button(box,'Remove video',()=>change(edit('gallery-remove',{index})));return
    }
    const details=repeatPanel(media,b,'assets',m.id||b.media.length+'/'+index,b.type==='hero'&&index===0?'Cover photo / video poster':mode==='photo-steps'?'Step '+(index+1)+' photo':'Photo '+(index+1))
    const summary=details.firstElementChild
    if(draft.data.designEdition){const img=element('img');img.className='media-thumb';img.loading='lazy';img.dataset.asset=m.asset;img.alt='';if(photos[m.asset])img.src=photos[m.asset];summary.prepend(img)}
    imageField(details,m.asset,m.caption,edit('media',{key:'asset',index}))
    if(galleryMedia)button(details,'Remove image',()=>change(edit('gallery-remove',{index})))
    if(aboutGallery)button(details,'Remove photo',()=>change(edit('about-photo-remove',{index})),b.media.length===1)
    if(b.type==='partner-logos')button(details,'Remove logo',()=>change(edit('logo-remove',{index})))
    field(details,workshopBenefit?'Image description':'Caption',m.caption,value=>change(edit('media',{key:'caption',index,value})))
  })
  if(copy.children.length===1)copy.remove()
  const panels=[...inspector.querySelectorAll(':scope>.property-group')]
  const tabOf=el=>['Appearance','Layout','Media Studio'].includes(el.firstChild.textContent)?el.firstChild.textContent:'Content'
  jump.classList.toggle('captioned',designed)
  const tabs=['Content','Appearance','Layout','Media Studio'].filter(tab=>panels.some(el=>tabOf(el)===tab&&el.children.length>1))
  if(!tabs.includes(inspectorTab))inspectorTab=tabs[0]
  function switchTab(tab){
    inspectorTab=tab
    for(const el of panels)el.hidden=tabOf(el)!==tab||el.children.length<2
    for(const el of jump.children)el.setAttribute('aria-pressed',String(el.dataset.tab===tab))
  }
  for(const tab of tabs){const el=button(jump,tab,()=>switchTab(tab));el.dataset.tab=tab;inspectorIcon(el,header||designed)}
  switchTab(inspectorTab)
  if(fieldIndex>=0)inspector.querySelectorAll('[data-field="'+CSS.escape(focusField)+'"]')[fieldIndex]?.focus({preventScroll:true})
  if(focusGroup)inspector.querySelector('.visual-choice input[name="'+CSS.escape(focusGroup)+'"]:checked')?.focus({preventScroll:true})
}
let canvasSequence=0,detailService='',seenService=''
async function canvas(){
  const seq=++canvasSequence
  if(draft.renderer.id==='static/html'){
    const res=await fetch(endpoint+'/editor/canvas?page='+encodeURIComponent(page),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload())})
    if(!res.ok)throw Error('Imported canvas unavailable')
    const source=await res.text()
    if(seq!==canvasSequence)return
    const next=new DOMParser().parseFromString(source,'text/html')
    next.documentElement.dataset.importedPage=page
    const doc=frame.contentDocument
    if(doc?.documentElement.dataset.importedPage!==page){
      frame.srcdoc='<!doctype html>'+next.documentElement.outerHTML
      return
    }
    const current=new Map([...doc.body.children].map(el=>[el.dataset.abSection,el]))
    for(const [i,node] of [...next.body.children].entries()){
      let el=current.get(node.dataset.abSection)
      if(el){
        current.delete(node.dataset.abSection)
        if(el.innerHTML!==node.innerHTML)el.replaceChildren(...node.childNodes)
      }else el=node
      if(doc.body.children[i]!==el)doc.body.insertBefore(el,doc.body.children[i]||null)
    }
    for(const removed of current.values())removed.remove()
    doc.title=next.title
    mark(false);return
  }
  const doc=frame.contentDocument,meta=doc?.querySelector('[name=canvas-page]'),item=detailService||draft.data.services?.[0]?.id||''
  if(doc?.documentElement.dataset.liveCanvas==='ready'&&meta?.content===page&&meta.dataset.service===item){
    doc.dispatchEvent(new CustomEvent('ab-update-canvas',{detail:draft}))
    Object.assign(photos,Object.fromEntries(Object.entries(draft.uploads||{}).filter(([,v])=>v.startsWith('data:image/'))))
    mark(false);return
  }
  frame.srcdoc=canvasSource(draft)
}
function canvasSource(model,only='',slug=page,item=detailService){
  const view=new DOMParser().parseFromString(template,'text/html')
  view.querySelector('nav[aria-label="Project workspace"]')?.remove()
  const marker=view.getElementById('website-document')
  const {projectId,ownerId,history,revision,publishedRevision,name,...site}=model
  marker.textContent=JSON.stringify(site).replace(/</g,'\\u003c')
  view.documentElement.toggleAttribute('data-editing-profiles',!previewing)
  const meta=view.createElement('meta');meta.name='canvas-page';meta.content=slug;meta.dataset.service=item||model.data.services?.[0]?.id||'';view.head.append(meta)
  const consentSections=model.sharedSections.filter(section=>section.type==='consent')
  if(consentSections.length){
    const css=view.createElement('style')
    css.textContent=consentSections.map(section=>'[data-ab-section="'+CSS.escape(section.id)+'"]:not([data-selected-section]){display:none!important}').join('\n')
    view.head.append(css)
  }
  if(only){
    const css=view.createElement('style')
    css.textContent='[data-ab-section]:not([data-ab-section="'+CSS.escape(only)+'"]){display:none!important} body,#root,#root>div{min-height:0!important} main{flex:none!important}'
    view.head.append(css)
  }
  return '<!doctype html>'+view.documentElement.outerHTML
}
frame.onload=()=>{
  const doc=frame.contentDocument;if(!doc)return
  doc.addEventListener('pointerdown',()=>closeExports(),true)
  const bind=()=>{
    const catalog=doc.getElementById('editor-photos')
    if(catalog){
      photos=JSON.parse(catalog.textContent)
      document.querySelectorAll('.media-thumb').forEach(img=>{
        const src=photos[img.dataset.asset];if(src){img.src=src;img.hidden=false}
      })
    }
    const updateClip=()=>{
      const player=$('inspector').querySelector('video.clip-preview')
      const source=player&&doc.getElementById(player.dataset.hero)?.querySelector('video')
      if(source){player.src=source.currentSrc||source.src;player.poster=source.poster}
    }
    updateClip()
    const observer=new MutationObserver(()=>{
      if(doc.querySelector('[data-ab-section]')){mark(Boolean(dirty()));updateClip();panels();observer.disconnect()}
    })
    if(doc.querySelector('[data-ab-section]'))mark(Boolean(dirty()))
    else observer.observe(doc.body,{childList:true,subtree:true})
    doc.addEventListener('click',e=>{
      const target=e.target.closest('[data-ab-section]')
      if(previewing){
        const link=e.target.closest('a[href]')
        if(!link)return
        const href=link.getAttribute('href')
        const file=href.match(/^(?:\.\/)?([a-z0-9-]+)\.html(?:[?#]|$)/)
        if(file){
          e.preventDefault();e.stopPropagation()
          let slug=file[1]
          if(slug.startsWith('service-')&&slug!=='service-detail'){detailService=slug.slice(8);slug='service-detail'}
          page=slug==='index'?'home':slug;selected='';render()
        }else if(/^https?:\/\//i.test(href)){
          link.target='_blank';link.rel='noopener noreferrer'
        }else if(!/^(?:#|tel:|mailto:)/i.test(href))e.preventDefault()
        return
      }
      if(e.target.closest('.leaflet-control')){if(target)select(target.dataset.abSection);return}
      const profile=e.target.closest('[data-edit-profile]')
      if(target&&profile){
        e.preventDefault();e.stopPropagation();select(target.dataset.abSection)
        $('inspector').querySelector('[data-tab="Content"]')?.click()
        const input=$('inspector').querySelector('[data-field="'+CSS.escape(profile.dataset.editProfile)+'"]')
        if(input){input.closest('details').open=true;if(matchMedia('(max-width:760px)').matches)showPanel('settings');input.focus()}
        return
      }
      const serviceField=e.target.closest('[data-service-field]')?.dataset.serviceField
      if(target&&serviceField&&!e.target.isContentEditable){
        e.preventDefault();e.stopPropagation();select(target.dataset.abSection)
        const cardKey=['name','description','price','duration','includes'].includes(serviceField)
        const input=$('inspector').querySelector(cardKey?'[data-this-page] [data-card-key="'+serviceField+'"]':'[data-field="'+serviceField+'"]')
        if(input){$('inspector').querySelector('[data-tab="Content"]')?.click();for(let d=input.closest('details');d;d=d.parentElement?.closest('details'))d.open=true
          if(matchMedia('(max-width:760px)').matches)showPanel('settings');input.focus();input.scrollIntoView({block:'center'})}
        return
      }
      if(target&&!e.target.isContentEditable){e.preventDefault();e.stopPropagation();select(target.dataset.abSection)
        const el=e.target.closest('h1,h2,.ab-cta,.ab-kicker,p,img,video')
        if(el){doc.querySelector('[data-ab-picked]')?.removeAttribute('data-ab-picked');el.dataset.abPicked=''
          const field=el.matches('h1,h2')?'title':el.matches('.ab-cta')?'action':el.matches('.ab-kicker')?'eyebrow':'body'
          const control=$('inspector').querySelector('[data-field="'+field+'"]')
          const detail=el.matches('img,video')?[...$('inspector').querySelectorAll('.property-group')].find(d=>d.firstChild.textContent==='Media Studio'):control?.closest('details')
          if(detail){const tab=el.matches('img,video')?'Media Studio':'Content';$('inspector').querySelector('[data-tab="'+tab+'"]')?.click();detail.open=true}
        }
      }
    },true)
    doc.addEventListener('dblclick',e=>{
      if(previewing)return
      const hit=e.target.closest('h1,h2,h3,h4,p,.ab-cta'),el=hit?.querySelector('[data-copy-action]')||hit,target=el?.closest('[data-ab-section]');if(!target)return
      const b=blocks().find(b=>b.id===target.dataset.abSection);if(!b)return
      const card=el.closest('[data-item-id]'),index=draft.data.services?.findIndex(c=>c.id===card?.dataset.itemId),serviceField=el.closest('[data-service-field]')?.dataset.serviceField
      let op
      if(serviceField&&!['action','phoneText','includes'].includes(serviceField)){
        const at=draft.data.services?.findIndex(c=>c.id===detailService)
        op=['name','description','price','duration'].includes(serviceField)?at>=0&&edit('card',{index:at,key:serviceField}):edit('text',{key:serviceField})
      }else if(b.purpose==='about-story'&&el.closest('.ab-about-profile')){
        const key=el.dataset.aboutField
        if(key)op=edit('text',{key})
      }else if(b.type==='services'&&index>=0&&['H3','P'].includes(el.tagName))op=edit('card',{index,key:el.tagName==='H3'?'name':'short'})
      else if(b.content?.title!==undefined&&['H1','H2'].includes(el.tagName))op=edit('text',{key:'title'})
      else if(el.closest('.ab-cta')&&b.content.action)op=edit('text',{key:'action'})
      else if(el.matches('.ab-kicker')&&b.content.eyebrow)op=edit('text',{key:'eyebrow'})
      else if(['text','hero'].includes(b.type)&&el.tagName==='P'&&!el.closest('.ab-hero-facts')&&el.textContent.trim()===b.content.body?.trim())op=edit('text',{key:'body'})
      if(!op)return
      e.preventDefault();el.contentEditable='plaintext-only';el.focus();const range=doc.createRange();range.selectNodeContents(el);doc.getSelection().removeAllRanges();doc.getSelection().addRange(range)
      const original=el.innerText
      el.onkeydown=evt=>{if(evt.key==='Enter'&&!evt.shiftKey){evt.preventDefault();el.blur()}}
      el.onblur=()=>{el.contentEditable='false';if(el.innerText!==original)change({...op,section:b.id,value:el.innerText})}
    },true)
  }
  const indicator=doc.createElement('style');indicator.textContent='[data-selected-section]{position:relative}[data-selected-section]::after{content:"";position:absolute;inset:0;z-index:90;box-shadow:inset 0 0 0 2px #dc3448;pointer-events:none}[data-ab-picked]{outline:1px dashed #c92741;outline-offset:2px}';doc.head.append(indicator)
  doc.addEventListener('keydown',e=>{if(e.key==='Escape'&&previewing)setPreview(false)})
  bind();requestAnimationFrame(()=>mark(false))
}
function pageOptions(){
  const select=$('page'),services=draft.data.services||[]
  if(page==='service-detail'&&!services.some(c=>c.id===detailService))detailService=services[0]?.id||''
  select.replaceChildren(...draft.pages.map(p=>{
    if(p.slug!=='service-detail'||!services.length)return new Option(pageLabel(p.slug),p.slug)
    const group=document.createElement('optgroup');group.label='Service pages'
    group.append(...services.map(c=>new Option(c.name,'service-detail:'+c.id)));return group
  }))
  select.value=page==='service-detail'&&services.length?'service-detail:'+detailService:page
}
function render(){
  if(!draft.pages.some(p=>p.slug===page))page='home'
  pageOptions()
  if(!block())selected=currentPage().sections[0]?.id||draft.sharedSections[0]?.id
  const builderLabel=saved.name.match(/(?:\s+[·–—-]\s+|\s+)Universal builder$/i)
  $('title').textContent=builderLabel?saved.name.slice(0,builderLabel.index):saved.name
  if(builderLabel){
    const label=document.createElement('span')
    label.className='builder-label';label.textContent=builderLabel[0];$('title').append(label)
  }
  $('undo').disabled=!past.length;$('redo').disabled=!future.length;$('save').disabled=!dirty()
  $('publish').disabled=dirty()||saved.publishedRevision===saved.revision
  $('delpage').disabled=!page.startsWith('page-')
  $('rename').disabled=page==='service-detail'
  const imported=draft.renderer.id==='static/html'
  $('slug').disabled=imported||!page.startsWith('page-')
  for(const id of ['seotitle','seodesc'])$(id).disabled=imported
  options($('history'),[...saved.history].reverse().map(r=>[r.number,'Revision '+r.number+' · '+r.at.slice(0,10)]))
  status.textContent=dirty()?'Unsaved changes':'Saved · revision '+saved.revision
  status.dataset.dirty=dirty();status.dataset.state=dirty()?'warning':'saved'
  $('publishRevision').disabled=dirty()||Number($('history').value)===saved.publishedRevision
  const theme=$('theme');theme.replaceChildren()
  const designed=draft.data.chiavariDesign===1
  const designTab=$('designTab')
  const tabLabel=draft.data.chiavariOutline===1?'Global Settings':'Site design'
  designTab.lastElementChild.textContent=tabLabel;designTab.title=tabLabel;designTab.setAttribute('aria-label',tabLabel)
  designTab.classList.toggle('cd-global-tab',tabLabel==='Global Settings')
  if(designed)globalSettings(theme)
  else if(draft.renderer.id!=='static/html'){
    if(draft.data.chiavariOutline===1)button(theme,'Enable Global Settings in this draft',()=>change({operation:'enable-global-design'}))
    const palettes={Workshop:['#2F59ED','#F1F1F1','#2E343F'],Forest:['#26735C','#F1F5EF','#20372C'],Terracotta:['#9C4236','#F7F1ED','#392D28']}
    theme.append(element('h2','Color palette'))
    const swatches=element('div');swatches.className='swatches';theme.append(swatches)
    for(const [name,colors] of Object.entries(palettes)){
      const pick=button(swatches,'',()=>change(...(draft.theme['ab-website-theme']==='dark'?['color-accent']:['color-accent','color-bg','color-ink']).map((key,i)=>({operation:'theme',key,value:colors[i]}))))
      pick.title=name;pick.setAttribute('aria-label',name+' palette')
      for(const color of colors){const chip=element('i');chip.style.setProperty('--chip',color);pick.append(chip)}
    }
  }
  if(!designed&&draft.renderer.id!=='static/html'){
    field(theme,'Accent palette',draft.theme['color-accent'],value=>change({operation:'theme',key:'color-accent',value}),
      [...new Set([draft.theme['color-accent'],'#2F59ED','#174A69','#9C4236','#26735C'])])
    for(const key of ['font-display','font-body'])field(theme,key,draft.theme[key],value=>change({operation:'font',key,value}),["'Outfit', sans-serif","'Roboto', sans-serif","Georgia, serif","system-ui, sans-serif"])
  }
  if(draft.data.designEdition===2){
    for(const [key,label] of [['light','Light logo'],['dark','Dark logo'],['favicon','Favicon']]){
      const asset=draft.brand?.[key]||'',details=repeatPanel(theme,{id:'global'},'brand',key,label)
      details.id='brand-'+key
      imageField(details,asset,label,{operation:'brand',key})
      if(asset)button(details,'Clear '+label.toLowerCase(),()=>change({operation:'brand',key,value:''}))
    }
    const nav=draft.sharedSections.find(b=>b.type==='header')
    if(nav)field(theme,'Navigation layout',nav.style?.menu||'default',value=>change({operation:'style',page:'shared',section:nav.id,key:'menu',value}),['default',...controls.menu.values])
    if(nav){
      const links=element('details');links.id='site-navigation';links.open=opened.get('site-navigation')||false
      links.ontoggle=()=>{if(links.isConnected)opened.set('site-navigation',links.open)}
      links.append(element('summary','Navigation pages'));theme.append(links)
      const available=draft.pages.filter(p=>p.slug!=='service-detail')
      const slugs=draft.navigation||available.filter(p=>['services','about','gallery','faq'].includes(p.slug)).map(p=>p.slug)
      const saveNav=items=>change({operation:'navigation',value:items.join(',')})
      slugs.forEach((slug,i)=>{
        const row=repeatPanel(links,nav,'navigation',slug,available.find(p=>p.slug===slug)?.title||slug)
        for(const [text,delta] of [['↑',-1],['↓',1]]){
          const move=button(row,text,()=>{const items=[...slugs];items.splice(i+delta,0,...items.splice(i,1));saveNav(items)},i+delta<0||i+delta>=slugs.length)
          move.setAttribute('aria-label',(delta<0?'Move up ':'Move down ')+slug)
        }
        button(row,'Remove',()=>saveNav(slugs.filter(s=>s!==slug)),slugs.length===1)
      })
      const remaining=available.filter(p=>!slugs.includes(p.slug))
      if(remaining.length&&slugs.length<8){
        const menu=element('select');menu.setAttribute('aria-label','Page to add to navigation')
        options(menu,remaining.map(p=>[p.slug,p.title||p.slug]));links.append(menu)
        button(links,'Add page link',()=>saveNav([...slugs,menu.value]))
      }
      if(draft.navigation?.length)button(links,'Use recipe navigation',()=>saveNav([]))
    }
    const palette=element('fieldset'),legend=element('legend','Custom palette');palette.append(legend);theme.append(palette);palette.hidden=!advancedMode()
    for(const [key,value] of Object.entries(draft.theme).filter(([key])=>key.startsWith('color-'))){
      const label=element('label',labelFor(key.slice(6))),input=element('input')
      input.type='color';input.value=value;input.dataset.field=key;label.append(input);palette.append(label)
      previewColor(input,key);input.onchange=()=>change({operation:'theme',key,value:input.value})
    }
    for(const [key,spec] of Object.entries(premiumTokens)){
      if(key==='ab-website-theme'){
        const group=element('fieldset'),legend=element('legend','Website appearance'),row=element('div')
        row.className='tabs';group.append(legend,row);theme.append(group)
        for(const [mode,name] of [['light','Day'],['dark','Night']]){
          const pick=button(row,name,()=>change({operation:'token',key,value:mode}))
          pick.dataset.websiteTheme=mode;pick.setAttribute('aria-pressed',String((draft.theme[key]||'light')===mode))
        }
        continue
      }
      if(!advancedMode()&&!['ab-site-width','ab-composition','ab-website-theme','ab-mobile-space','ab-heading-size','ab-action-radius','ab-rhythm'].includes(key))continue
      const input=field(theme,spec.label,draft.theme[key]||spec.values[0],value=>{
        const ops=[{operation:'token',key,value}]
        const hero=draft.pages.find(p=>p.slug==='home')?.sections.find(b=>b.type==='hero')
        if(key==='ab-composition'&&value==='panorama'&&hero)ops.push({operation:'layout',page:'home',section:hero.id,value:'marketing'})
        change(...ops)
      },spec.values)
      Array.from(input.options).forEach((option,i)=>option.textContent=spec.choices[i])
    }
  }
  const mapSettings=$('exportMaps');mapSettings.replaceChildren()
  for(const p of draft.pages)for(const b of p.sections){
    if(b.type==='map'&&b.content.provider&&!b.hidden)field(mapSettings,'Map provider · '+(b.content.title||p.slug),b.content.provider,value=>change({operation:'text',page:p.slug,section:b.id,key:'provider',value}),['atlas','osm'])
  }
  const isImport=draft.renderer.id==='static/html'
  const downloads=$('downloads');downloads.replaceChildren()
  for(const [format,label] of [['html','Standalone HTML'],['project','Project backup']]){
    if(format!=='project'&&saved.revision!==saved.publishedRevision){
      const a=element('a',label+' · saved draft');a.href=endpoint+'/export/'+format+'?source=saved-draft';wireHTMLDownload(a);downloads.append(a)
    }
    if(format!=='project'&&!saved.publishedRevision)continue
    const a=element('a',label);a.href=endpoint+'/export/'+format;if(format==='html')wireHTMLDownload(a);downloads.append(a)
  }
  downloads.append(htmlExportNote())
  downloads.prepend(element('small',saved.publishedRevision?'Published revision '+saved.publishedRevision:'Saved draft · revision '+saved.revision))
  $('addpage').disabled=isImport
  $('designTab').hidden=isImport;showDesign(!isImport && designOpen)
  if(!$('inspector').contains(document.activeElement)||!document.activeElement.matches('textarea,.hl-input'))panels();canvas().catch(e=>status.textContent=e.message)
}
let previewing=false
function setPreview(on){
  frame.contentDocument?.documentElement.toggleAttribute('data-editing-profiles',!on)
  previewing=on;document.body.classList.toggle('full-preview',on);$('expand').setAttribute('aria-pressed',String(on))
  $('expand').firstElementChild.textContent=on?'visibility_off':'visibility'
  $('expand').title=on?'Exit preview':'Full preview';$('expand').setAttribute('aria-label',$('expand').title);frame.contentDocument?.querySelector('[data-ab-picked]')?.removeAttribute('data-ab-picked');mark(false);resize()
}
$('expand').onclick=()=>setPreview(!previewing)
const exportsMenu=$('exports')
function closeExports(focus=false){
  if(!exportsMenu.open)return
  exportsMenu.open=false
  if(focus)exportsMenu.querySelector('summary').focus()
}
document.addEventListener('pointerdown',event=>{if(!exportsMenu.contains(event.target))closeExports()})
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&exportsMenu.open){closeExports(true);event.preventDefault()}})
$('downloads').addEventListener('click',event=>{if(event.target.closest('a'))closeExports(true)})
$('draftPreview').onclick=async()=>{
  const tab=window.open('about:blank','_blank')
  if(!tab){status.textContent='Allow pop-ups to open the draft preview.';return}
  tab.opener=null
  tab.document.body.textContent='Opening draft preview…'
  try{
    await queue
    const snapshot=dirty()?(await api('/editor/preview',payload())).snapshot:saved.revision
    const file=draft.renderer.id==='static/html'?draft.data.package.paths[page]:
      page==='home'?'index.html':page==='service-detail'&&detailService?'service-'+detailService+'.html':page+'.html'
    tab.location.replace('/preview/'+saved.projectId+'/draft/'+snapshot+'/'+file.split('/').map(encodeURIComponent).join('/'))
  }catch(error){status.textContent=error.message;if(!tab.closed)tab.document.body.textContent=error.message}
}
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&previewing)setPreview(false)})
async function load(){
  if(!library){
    const response=await fetch('/sections.json')
    if(!response.ok)throw Error('Section library unavailable.')
    const catalog=await response.json();pulseProvinces=catalog.pulseProvinces;workshopLayouts=catalog.workshopLayouts;chiavariServiceLayouts=catalog.chiavariServiceLayouts;serviceCardCopy=catalog.serviceCardCopy;heroDataLayouts=catalog.heroDataLayouts;chiavariControls=catalog.chiavariControls;homeOrder=catalog.homeOrder;previewKeys=catalog.previewKeys||[];premiumTokens=catalog.premiumTokens;premiumLayouts=catalog.premiumLayouts;cardIcons=catalog.cardIcons;automotiveIcons=catalog.automotiveIcons;buttonIcons=catalog.buttonIcons;socialNetworks=catalog.socialNetworks;workshopServices=catalog.workshopServices;library=catalog.sections;families=catalog.families;controls=catalog.controls||{};presets=catalog.presets||{}
  }
  saved=await api();draft=saved
  const response=await fetch('/preview/'+saved.projectId+'/');if(!response.ok)throw Error('Website renderer unavailable.')
  template=await response.text();groups=[];restore=0;past=[];future=[];render()
}
function ask(label,value,apply,allowEmpty=false){
  const d=$('dialog');$('question').textContent=label;$('answer').value=value;d.returnValue=''
  d.onclose=()=>{if(d.returnValue==='ok'&&(allowEmpty||$('answer').value.trim()))apply($('answer').value.trim())}
  d.showModal()
}
$('page').onchange=e=>{const [slug,service]=e.target.value.split(':');page=slug;if(service)detailService=service;selected='';render()}
$('addpage').onclick=()=>ask('New page name','',value=>{const slug=uid('page');run(async()=>{await stage([...groups,[{operation:'page-add',page:slug,value}]]);page=slug;render()})})
$('rename').onclick=()=>ask('Page name',currentPage().title||page,value=>change({operation:'page-name',page,value}))
const renameProject=()=>ask('Project name',saved.name,value=>run(async()=>{saved.name=(await api('/rename',{name:value})).name;render()}))
$('title').onclick=renameProject
$('title').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();renameProject()}}
$('delpage').onclick=()=>change({operation:'page-remove',page})
const seoService=()=>page==='service-detail'?detailService||draft.data.services[0]?.id||'':''
const seoValue=key=>(draft.data.seo||{})[page==='service-detail'?'service-'+seoService():page]?.[key]||''
$('seotitle').onclick=()=>ask('Search title, up to 70 characters. Leave empty for the default.',seoValue('title'),value=>change({operation:'page-seo',page,section:seoService(),key:'title',value}),true)
$('seodesc').onclick=()=>ask('Search description, up to 200 characters. Leave empty for the default.',seoValue('description'),value=>change({operation:'page-seo',page,section:seoService(),key:'description',value}),true)
$('slug').onclick=()=>ask('Page address: letters, numbers and hyphens. The old address will redirect.',page.slice(5),value=>{const slug=value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');if(slug&&'page-'+slug!==page)run(async()=>{await stage([...groups,[{operation:'page-slug',page,value:slug}]]);page='page-'+slug;render()})})
$('restore').onclick=()=>run(()=>stage([],Number($('history').value)))
$('original').onclick=()=>run(()=>stage([],1))
function travel(from,to){return run(async()=>{
  if(!from.length)return
  const prior={groups,restore},next=from.at(-1)
  await stage(next.groups,next.restore,false);from.pop();to.push(prior)
  $('undo').disabled=!past.length;$('redo').disabled=!future.length
})}
$('undo').onclick=()=>travel(past,future);$('redo').onclick=()=>travel(future,past)
$('save').onclick=()=>run(async()=>{status.textContent='Saving…';await api('/editor/save',payload());await load()})
$('history').onchange=()=>{$('publishRevision').disabled=dirty()||Number($('history').value)===saved.publishedRevision}
$('publishRevision').onclick=()=>{const revision=Number($('history').value);run(async()=>{
  if(dirty())throw Error('Save or undo pending edits before publishing.')
  await api('/publish',{baseRevision:saved.revision,revision});await load();status.textContent='Published revision '+revision+' · Editing revision '+saved.revision
})}
$('publish').onclick=()=>run(async()=>{await api('/publish',{baseRevision:saved.revision});await load();status.replaceChildren('Published · ',Object.assign(element('a','Open website'),{href:'/site-link/'+saved.projectId}))})
let canvasHeight=null
function resize(){
  const stage=frame.parentElement
  if(!stage.clientWidth)return
  const padding=parseFloat(getComputedStyle(stage).paddingLeft)||0
  const available=Math.max(1,stage.clientWidth-2*padding),fit=Math.min(1,available/viewport),zoom=$('zoom').value==='fit'?fit:Number($('zoom').value)
  frame.style.width=viewport+'px';frame.style.zoom=zoom;const height=canvasHeight||Math.max(320,Math.round((stage.clientHeight-2*padding)/zoom))
  frame.style.height=height+'px'
  $('canvasWidth').value=viewport;$('canvasHeight').value=height
  $('zoom').options[0].textContent='Fit · '+Math.round(fit*100)+'%'
  for(const b of document.querySelectorAll('[data-width]'))b.setAttribute('aria-pressed',String((parseInt(b.dataset.width)===100?1440:parseInt(b.dataset.width))===viewport))
}
for(const b of document.querySelectorAll('[data-width]'))b.onclick=()=>{viewport=b.dataset.width==='100%'?1440:parseInt(b.dataset.width);canvasHeight=null;resize()}
for(const input of [$('canvasWidth'),$('canvasHeight')]){
  input.onchange=()=>{
    if(!input.value&&input.id==='canvasHeight')canvasHeight=null
    else if(Number.isFinite(input.valueAsNumber)){
      const value=Math.min(Number(input.max),Math.max(Number(input.min),Math.round(input.valueAsNumber)))
      if(input.id==='canvasWidth')viewport=value;else canvasHeight=value
    }
    resize()
  }
  input.onkeydown=e=>{if(e.key==='Enter')input.blur()}
}
$('zoom').onchange=resize
$('target').onchange=()=>render();new ResizeObserver(resize).observe(frame.parentElement)
window.onbeforeunload=e=>{if(dirty()){e.preventDefault();e.returnValue=''}}
function sectionName(b){
  if(b.purpose==='maintenance-cta')return 'Pianifica la manutenzione'
  if(b.purpose==='family-plan')return 'Piano Manutenzione Famiglia'
  if(b.purpose==='workshop-contact')return 'Contact'
  if(b.purpose==='about-gallery')return 'About Gallery'
  if(b.id==='home-benefits')return presets.benefit.label
  if(b.id==='home-trust')return presets.proof.label
  if(b.type==='service-detail'&&b.variant==='related')return 'Other services'
  return presets[b.purpose]?.label||(b.type==='text'&&b.content.title)||library[b.type]?.label||labelFor(b.type)
}
function layoutOptions(b){
  const spec=library[b.type], target=$('target').value
  if(!spec?.adapters?.[target]||draft.renderer.id==='static/html')return []
  if(b.purpose==='about-story'&&draft.data.designEdition===2)return [['default','Profile'],['gallery','Image gallery']].map(([value,label])=>({id:value,key:'aboutMode',label,active:(b.style?.aboutMode||'default')===value,ops:[edit('style',{key:'aboutMode',value})]}))
  const designedServices=b.type==='services'&&draft.data.chiavariDesign===1&&['html','hosted'].includes(target)
  const layouts=designedServices?spec.layouts.flatMap(mode=>mode==='two-column'?chiavariServiceLayouts.filter(v=>v!=='service-cards'):mode==='three-column'?[]:[mode]).concat('service-cards'):spec.layouts
  if(designedServices&&['two-column','three-column'].includes(b.layout.mode))layouts.push(b.layout.mode)
  const variants=page==='home'||b.variant==='section'
    ?layouts.filter(mode=>(!premiumLayouts[mode]||draft.data.designEdition===2&&premiumLayouts[mode].adapters.includes(target))
      &&(draft.data.designEdition||!['immersive','spotlight','marketing','rail','gallery-grid','four-up','night-grid'].includes(mode))
      &&(b.type!=='hero'||b.media?.length||!['immersive','spotlight','marketing'].includes(mode))
      &&(b.type!=='services'||draft.data.services?.length>=2||!['rail','compare','bento'].includes(mode))):[]
  if((page==='home'||b.type==='footer')&&draft.data.chiavariDesign===1&&['html','hosted'].includes(target)){
    const group=workshopLayouts.find(g=>g.type===b.type&&(g.purpose||'')===(b.purpose||''))
    if(group){if(b.type==='footer'&&!variants.length)variants.push(...spec.layouts);variants.push(...group.modes)}
  }
  if(variants.length>1)return variants.map(mode=>({id:mode,label:premiumLayouts[mode]?.label||labelFor(mode),ops:[edit('layout',{value:mode})],active:b.layout.mode===mode}))
  const key=({header:'menu',footer:'footerLayout',map:'mapFrame'})[b.type]||'composition'
  if(!draft.data.designEdition||!controls[key]?.types.includes(b.type)||b.variant==='introduction')return []
  return ['default',...controls[key].values].map(value=>({id:value,key,label:labelFor(value),active:(b.style?.[key]||'default')===value,ops:[edit('style',{key,value})]}))
}
let choiceMode='',candidate=null,previewVersion=0,choices=[],originalSection,returnFocus
const catalog=$('catalog'),sample=$('sampleFrame')
function catalogSections(){
  if(draft.data.chiavariOutline===1&&page==='home'){
    return draft.data.chiavariLibrary.map(b=>({id:'chiavari-'+b.id,label:outlineName(b),group:'AutoRepair Chiavari'}))
  }
  const items=[]
  for(const [group,types] of Object.entries(families)){
    for(const type of types){
      const shared=draft.sharedSections.find(b=>b.type===type)
      if(!library[type]?.insertable&&!['header','footer'].includes(type))continue
      if(!draft.data.designEdition&&type==='partner-logos'||draft.renderer.id==='static/html'&&type!=='text')continue
      if(!library[type].insertable&&!shared)continue
      items.push({id:type,label:library[type].label,group,shared:shared?.id})
    }
    if(draft.data.designEdition)for(const [id,p] of Object.entries(presets))if(p.family===group)items.push({id,label:p.label,group})
  }
  if(page==='home'&&draft.data.designEdition===2){
    const rank=c=>homeOrder.includes(c.id)?homeOrder.indexOf(c.id):homeOrder.length
    items.sort((a,b)=>rank(a)-rank(b))
  }
  return items
}
function showChoices(){
  const search=$('findSection').value.trim().toLowerCase(),host=$('choices');host.replaceChildren()
  const visible=choices.filter(c=>(c.label+' '+(c.group||'')).toLowerCase().includes(search))
  let group
  for(const c of visible){
    if(c.group&&c.group!==group&&!(page==='home'&&draft.data.designEdition===2)){group=c.group;host.append(element('h3',labelFor(group)))}
    const el=button(host,c.label,()=>previewChoice(c));el.dataset.choice=c.id
    el.setAttribute('aria-pressed',String(c===candidate))
    const thumb=element('span');thumb.className='section-thumb';thumb.dataset.kind=c.id
    thumb.setAttribute('aria-hidden','true')
    const prefix=choiceMode==='layout'?block().type:'section'
    let index=previewKeys.indexOf(prefix+'-'+c.id)
    if(index<0&&choiceMode==='library'&&c.id==='about-story')index=previewKeys.indexOf('section-text')
    if(index<0&&choiceMode==='layout'&&c.id!=='angled-photo')index=previewKeys.indexOf('section-'+block().type)
    if(index>=0){
      const rows=Math.ceil(previewKeys.length/8)
      thumb.classList.add('bitmap')
      thumb.style.backgroundSize='800% '+rows*100+'%'
      thumb.style.backgroundPosition=(index%8)*100/7+'% '+Math.floor(index/8)*100/(rows-1)+'%'
    }else{thumb.append(element('i'),element('i'),element('i'))}
    el.prepend(thumb)
    if(c.shared)el.append(element('small','Shared'))
  }
  if(!visible.length)host.append(element('p','No matching sections or layouts.'))
  if(candidate&&!visible.includes(candidate)){previewVersion++;candidate=null;sample.removeAttribute('srcdoc');$('sampleName').textContent='';$('applyChoice').disabled=true;$('sampleStatus').textContent='Select a result to preview.'}
}
async function previewChoice(c){
  const version=++previewVersion
  candidate=c
  for(const b of $('choices').querySelectorAll('[data-choice]'))b.setAttribute('aria-pressed',String(b.dataset.choice===c.id))
  $('applyChoice').disabled=true;$('sampleName').textContent=c.label;$('sampleStatus').textContent='Loading preview…'
  $('applyChoice').textContent=choiceMode==='layout'?'Apply layout':c.shared?'Edit shared section':'Insert section'
  let id=selected,ops=c.ops||[]
  if(choiceMode==='library'){
    id=c.shared||uid('section')
    if(!c.shared){
      ops=[{operation:'add',page,key:id,value:c.id}]
      if(page==='home'&&draft.data.designEdition===2&&homeOrder.includes(c.id)){
        const rank=homeOrder.indexOf(c.id),index=currentPage().sections.findIndex(b=>{
          const at=homeOrder.indexOf(sectionKey(b));return at<0||at>rank
        })
        if(index>=0)ops.push({operation:'move',page,section:id,index})
      }
    }
  }
  try{
    const model=ops.length?await api('/editor/draft',payload([...groups,ops])):structuredClone(draft)
    if(version!==previewVersion||!catalog.open)return
    const part=[...model.sharedSections,...model.pages.find(p=>p.slug===page).sections].find(b=>b.id===id)
    if(!part)throw Error('This section is unavailable on this page.')
    part.hidden=false
    const imported=draft.renderer.id==='static/html'
    const source=imported?await fetch(endpoint+'/editor/canvas?page='+encodeURIComponent(page),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload([...groups,ops]))}).then(r=>{if(!r.ok)throw Error('Preview unavailable');return r.text()}):canvasSource(model,id)
    if(version!==previewVersion||!catalog.open)return
    c.pending=ops;c.section=id
    sample.onload=()=>{
      if(version!==previewVersion||!catalog.open)return
      const doc=sample.contentDocument,started=performance.now()
      const ready=()=>{
        if(version!==previewVersion||!catalog.open)return
        const target=doc.querySelector('[data-ab-section="'+CSS.escape(id)+'"]')
        if(!target?.childElementCount){
          if(performance.now()-started<7000){requestAnimationFrame(ready);return}
          $('sampleStatus').textContent='This layout could not be previewed.';return
        }
        doc.body.inert=true
        if(imported)target.scrollIntoView()
        $('applyChoice').disabled=!!c.active
        $('sampleStatus').textContent=c.shared?'Shared section · Edits apply across all pages.':choiceMode==='library'?(c.id==='partner-logos'?'Optional · Add authorized logos in Media Studio.':'Optional section'):(c.active?'Current layout':'Preview only')
      };ready()
    }
    sample.srcdoc=source
  }catch(error){if(version===previewVersion)$('sampleStatus').textContent=error.message}
}
function openCatalog(mode,initialChoice,trigger){
  returnFocus=trigger||$(mode==='layout'?'changeLayout':'browse');returnFocus?.focus()
  choiceMode=mode;candidate=null;choices=mode==='layout'?layoutOptions(block()):catalogSections()
  $('catalogTitle').textContent=mode==='layout'?'Change layout':'Section library'
  $('findSection').value='';$('sampleName').textContent='';$('applyChoice').disabled=true
  $('resetLayout').hidden=mode!=='layout';$('resetLayout').disabled=true
  $('sampleStatus').textContent='Choose a section to preview.'
  showChoices();catalog.showModal();$('findSection').focus()
  if(mode==='layout'){
    const section=selected
    previewChoice(choices.find(c=>c.active)||choices[0])
    const locate=doc=>[...doc.sharedSections,...doc.pages.flatMap(p=>p.sections)].find(b=>b.id===section)
    async function firstSection(){
      for(const revision of saved.history){
        const found=locate(await api('/revisions/'+revision.number))
        if(found)return found
      }
      const at=groups.findIndex(group=>group.some(op=>op.key===section&&['add','duplicate'].includes(op.operation)))
      if(at>=0)return locate(await api('/editor/draft',payload(groups.slice(0,at+1))))
    }
    firstSection().then(found=>{
      if(!catalog.open||choiceMode!=='layout'||selected!==section)return
      originalSection=found;$('resetLayout').disabled=!found
    }).catch(()=>{})
  }else if(choices.length)previewChoice(choices.find(c=>c.id===initialChoice)||choices[0])
}
$('browse').onclick=()=>openCatalog('library')
$('addSectionChoice').onchange=event=>{
  const select=event.currentTarget,id=select.value
  select.value=''
  if(id)openCatalog('library',id,select)
}
$('findSection').oninput=showChoices
$('cancelChoice').onclick=$('cancelBottom').onclick=()=>catalog.close()
catalog.onclose=()=>{if(catalog.open)return;previewVersion++;candidate=null;sample.onload=null;sample.removeAttribute('srcdoc');if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true})}
$('resetLayout').onclick=()=>{
  const key=choices[0]?.key
  const mode=key?originalSection?.style?.[key]||'default':originalSection?.layout.mode||'original'
  let item=choices.find(c=>c.id===mode)
  if(!item&&block().type==='services'&&['two-column','three-column'].includes(mode))item={id:mode,label:labelFor(mode),ops:[edit('layout',{value:mode})]}
  if(item)previewChoice(item);else $('sampleStatus').textContent='Original layout unavailable for this section.'
}
$('applyChoice').onclick=()=>{
  const c=candidate
  if(!c||$('applyChoice').disabled)return
  const ops=c.pending,id=c.section
  catalog.close()
  run(async()=>{if(ops.length)await stage([...groups,ops]);select(id,true)})
}
new ResizeObserver(()=>{const w=$('sampleWell').clientWidth;if(w>0){const virtual=viewport;sample.style.width=virtual+'px';sample.style.zoom=w/virtual;sample.style.height=$('sampleWell').clientHeight*virtual/w+'px'}}).observe($('sampleWell'))
document.addEventListener('keydown',event=>{
  if(catalog.open||event.target.closest('input,textarea,select,[contenteditable]')||!(event.metaKey||event.ctrlKey))return
  const key=event.key.toLowerCase()
  if(key==='z'||key==='s'){event.preventDefault();$(key==='s'?'save':event.shiftKey?'redo':'undo').click()}
})
run(load)
