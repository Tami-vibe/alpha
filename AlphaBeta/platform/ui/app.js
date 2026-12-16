const statusLine = document.querySelector('#status')
const form = document.querySelector('#create')
async function request(url, method = 'GET', body) {
  const response = await fetch(url, {method, headers: {'Content-Type':'application/json'}, body:JSON.stringify(body)})
  if (response.status === 401) { location.replace('/'); throw Error('Sign in required') }
  const data = await response.json()
  if (!response.ok) throw Error(data.error || 'Request failed')
  return data
}
function item(tag, text) {
  const el = document.createElement(tag)
  el.textContent = text
  return el
}
function filterProjects(){
  const query=document.getElementById('findProject').value.trim().toLocaleLowerCase(),state=document.getElementById('projectState').value
  let count=0
  for(const row of document.querySelectorAll('#projects li[data-published]')){
    row.hidden=!row.querySelector('.project-name').textContent.toLocaleLowerCase().includes(query)||Boolean(state&&row.dataset.published!==state)
    if(!row.hidden)count++
  }
  document.getElementById('projectCount').value=count===1?'1 project':count+' projects'
}
document.getElementById('findProject').oninput=filterProjects
document.getElementById('projectState').onchange=filterProjects
async function refresh() {
  const projects = await request('/api/projects')
  if (!location.hash && !location.search) {
    const preferred = document.cookie.split('; ').find(c => c.startsWith('alphabeta_builder_'+location.port+'='))?.split('=')[1]
    if (preferred && projects.some(p => p.projectId === preferred)) {
      location.replace('/editor/' + encodeURIComponent(preferred))
      return
    }
  }
  const list = document.querySelector('#projects')
  list.replaceChildren()
  if (!projects.length) list.append(item('li', 'No projects yet.'))
  for (const p of projects) {
    const row = item('li','')
    row.id = 'project-'+p.projectId
    const preview = item('a','Preview')
    preview.href = '/preview/' + p.projectId + '/'
    const editor=item('a','Edit website');editor.href='/editor/'+p.projectId
    const html=item('a','Export HTML');html.href='/api/projects/'+p.projectId+'/export/html';html.download='';wireHTMLDownload(html)
    const backup=item('a','Project backup');backup.href='/api/projects/'+p.projectId+'/export/project';backup.download=''
    const identity=item('div','');identity.className='identity'
    const projectLink=item('a',p.name);projectLink.href='#overview-'+p.projectId;projectLink.className='project-name'
    identity.append(projectLink,item('small',(p.publishedRevision?'Published r'+p.publishedRevision:'Unpublished')+' · Draft r'+p.revision))
    const exports=item('details','');exports.append(item('summary','Project files'),backup)
    const monogram=item('span',p.name.trim().slice(0,1).toUpperCase());monogram.className='monogram';monogram.setAttribute('aria-hidden','true')
    row.dataset.published=String(Boolean(p.publishedRevision));row.append(monogram,identity,editor,preview,exports)
    if (p.publishedRevision) {
      const live = item('a','Published site')
      live.href = '/site-link/' + p.projectId
      const base=item('input','');base.type='url';base.placeholder='https://example.com/';base.autocomplete='off'
      const label=item('label','HTML public URL (optional)');label.append(base)
      base.oninput=()=>{const value=base.value.trim();html.href='/api/projects/'+p.projectId+'/export/html'+(value?'?base='+encodeURIComponent(value):'')}
      row.append(live);exports.append(label);exports.append(item('p','Unzip the download and open index.html.'),html,htmlExportNote())
    }
    if (!p.publishedRevision) {
      html.href+='?source=saved-draft';html.textContent='Export HTML · saved draft'
      exports.append(html,htmlExportNote())
    }
    if (p.revision !== p.publishedRevision) {
      const publish = item('button','Publish revision ' + p.revision)
      publish.className = 'plain'
      publish.onclick = async () => {
        publish.disabled = true
        try { await request('/api/projects/'+p.projectId+'/publish','POST',{baseRevision:p.revision}); await refresh() }
        catch (e) { statusLine.textContent = e.message; publish.disabled = false }
      }
      row.append(publish)
    }
    list.append(row)
  }
  if(location.hash.startsWith('#project-'))document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'center'})
  filterProjects()
}
let homepageBrief=''
try { homepageBrief=sessionStorage.getItem('alphabeta.generator.brief')||'' } catch {}
if(homepageBrief){
  form.elements.prompt.value=homepageBrief
  if(!location.hash)history.replaceState(null,'','/#generate')
  if(location.hash==='#generate')form.querySelector('button').textContent='Generate and open Builder'
}
const redesign = document.getElementById('redesign')
let redesignId = crypto.randomUUID()
redesign.oninput = () => { redesignId = crypto.randomUUID() }
redesign.onsubmit = async event => {
  event.preventDefault()
  const button = redesign.querySelector('button'), status = redesign.querySelector('output')
  if (button.disabled) return
  const body = {source: redesign.elements.source.value.trim(), theme: redesign.elements.theme.value, requestId: redesignId}
  button.disabled = true
  status.textContent = 'Scanning your website’s pages and preparing your draft…'
  try {
    const draft = await request('/api/projects/redesign', 'POST', body)
    location.assign('/editor/' + encodeURIComponent(draft.projectId))
  } catch (error) {
    status.textContent = error.message
    button.disabled = false
  }
}
let requestId = crypto.randomUUID()
const figmaStart=document.getElementById('startChiavari')
let figmaRequest=crypto.randomUUID()
figmaStart.onclick=async()=>{
  figmaStart.disabled=true
  try{
    const project=await request('/api/projects','POST',{name:'AutoRepair Chiavari · Figma Builder',recipe:'auto/repair/chiavari-builder@1',requestId:figmaRequest})
    figmaRequest=crypto.randomUUID()
    location.assign('/editor/'+project.projectId)
  }catch(error){statusLine.textContent=error.message;figmaStart.disabled=false}
}
form.oninput = () => { requestId = crypto.randomUUID() }
form.onsubmit = async event => {
  event.preventDefault()
  const prompt = (form.elements.kit.value==='panorama'?'UI kit: Panorama;\n':'')+form.elements.prompt.value
  const button = form.querySelector('button')
  button.disabled = true
  form.setAttribute('aria-busy','true');button.textContent='Generating…'
  statusLine.textContent = 'Generating your website…'
  try {
    const project=await request('/api/projects','POST',{prompt,recipe:form.elements.recipe.value,requestId})
    if(homepageBrief){
      sessionStorage.removeItem('alphabeta.generator.brief')
      location.assign('/editor/'+encodeURIComponent(project.projectId))
      return
    }
    form.reset()
    requestId = crypto.randomUUID()
    await refresh()
    location.hash='project-'+project.projectId;statusLine.textContent = 'Website generated. '; const preview=item('a','Open preview'); preview.href='/preview/'+project.projectId+'/';statusLine.append(preview)
  } catch (e) { statusLine.textContent = e.message }
  finally { button.disabled = false;form.removeAttribute('aria-busy');button.textContent='Generate website' }
}
document.querySelector('#import').onsubmit=async e=>{
  e.preventDefault();const f=e.target,b=f.querySelector('button');b.disabled=true
  try{const r=await fetch('/api/projects/import?name='+encodeURIComponent(f.elements.name.value),{method:'POST',headers:{'Content-Type':'application/zip'},body:f.elements.file.files[0]})
    const result=await r.json();if(!r.ok)throw Error(result.error);await refresh();f.reset();statusLine.textContent='HTML project imported.'
  }catch(err){statusLine.textContent=err.message}finally{b.disabled=false}
}
refresh().catch(e => statusLine.textContent = e.message)

document.getElementById('restore').onsubmit=async e=>{
  e.preventDefault()
  const form=e.target,button=form.querySelector('button');button.disabled=true
  try{
    const r=await fetch('/api/projects/restore',{method:'POST',headers:{'Content-Type':'application/json'},body:form.elements.file.files[0]})
    const result=await r.json();if(!r.ok)throw Error(result.error)
    await refresh();form.reset();statusLine.textContent='Restored project is ready.';location.hash='project-'+result.projectId
  }catch(err){statusLine.textContent=err.message}finally{button.disabled=false}
}

async function overview(id){
  const host=document.getElementById('overviewContent')
  host.textContent='Loading project…'
  const d=await request('/api/projects/'+id)
  if(location.hash!=='#overview-'+id)return
  const section=document.getElementById('overview');section.querySelector('h1').textContent=d.name
  const edit=item('a','Open visual editor');edit.className='primary';edit.href='/editor/'+id
  const pages=item('ul','')
  for(const p of d.pages){const row=item('li',p.title||p.slug);row.append(item('small',p.sections.filter(b=>!b.hidden).length+' visible sections'));pages.append(row)}
  const revisions=item('ul','')
  for(const rev of [...d.history].reverse()){const row=item('li','Revision '+rev.number);row.append(item('small',rev.at.slice(0,10)+(rev.number===d.publishedRevision?' · Published':'')));revisions.append(row)}
  host.replaceChildren(edit,item('h2','Pages'),pages,item('h2','Revision history'),revisions)
  const scan=d.data?.sourceScan
  if(scan?.pages?.length){
    const summary=item('details',''), list=item('ol','')
    summary.append(item('summary','Source scan · '+scan.pages.length+' pages'))
    for(const page of scan.pages){if(!/^https:\/\//i.test(page.URL))continue;const row=item('li',''),link=item('a',page.Label||page.URL);link.href=page.URL;link.rel='noreferrer';row.append(link);list.append(row)}
    summary.append(list)
    if(scan.skipped?.length)summary.append(item('p',scan.skipped.length+' pages or images could not be imported.'))
    if(scan.limited)summary.append(item('p','The scan reached its page limit.'))
    host.append(summary)
  }
  document.title=d.name+' · AlphaBeta'
}
function panel(){
  const target=location.hash.slice(1)
  const detail=/^overview-([a-f0-9]{48})$/.exec(target)
  const name=detail?'overview':['generate','exchange','account'].includes(target)?target:'workspace'
  if(detail)overview(detail[1]).catch(e=>document.getElementById('overviewContent').textContent=e.message)
  for(const section of document.querySelectorAll('main>section'))section.hidden=section.id!==name
  for(const link of document.querySelectorAll('.rail a'))link.setAttribute('aria-current',link.hash==='#'+(detail?'workspace':name)?'page':'false')
  document.title=document.querySelector('main>section:not([hidden]) h1').textContent+' · AlphaBeta'
  if(target.startsWith('project-'))document.getElementById(target)?.scrollIntoView({block:'center'})
  else requestAnimationFrame(()=>window.scrollTo({top:0,behavior:'instant'}))
}
window.addEventListener('hashchange',panel);panel()
