const appearanceKey='alphabeta.workspace.appearance'
const systemAppearance=matchMedia('(prefers-color-scheme: dark)')
function applyAppearance(){
  let mode='system'
  try {mode=localStorage.getItem(appearanceKey)||'system'} catch {}
  document.documentElement.dataset.appearance=mode==='system'?(systemAppearance.matches?'dark':'light'):mode
  const select=document.getElementById('appearance')
  if(select)select.value=mode
  const toggle=document.querySelector('.night')
  if(toggle){
    const night=document.documentElement.dataset.appearance==='dark'
    toggle.setAttribute('aria-pressed',String(night));const label=toggle.querySelector('.mode-name'),icon=toggle.querySelector('.appearance-icon')
    if(label)label.textContent=night?'Day':'Night'
    if(icon){icon.textContent=night?'light_mode':'dark_mode';toggle.setAttribute('aria-label',night?'Switch to light appearance':'Switch to dark appearance')}
    toggle.title=night?'Switch to day theme':'Switch to night theme'
  }
}
applyAppearance()
systemAppearance.addEventListener('change',applyAppearance)
window.addEventListener('storage',applyAppearance)
document.addEventListener('DOMContentLoaded',()=>{
  applyAppearance()
  document.querySelector('.night')?.addEventListener('click',()=>{
    const mode=document.documentElement.dataset.appearance==='dark'?'light':'dark'
    try{localStorage.setItem(appearanceKey,mode)}catch{}
    applyAppearance()
  })
  document.getElementById('appearance')?.addEventListener('change',event=>{
    try {localStorage.setItem(appearanceKey,event.target.value)} catch {}
    applyAppearance()
  })
})

// Keep package errors beside the selected revision and preserve the browser's native ZIP download.
function wireHTMLDownload(link){
  link.addEventListener('click',async event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return
    event.preventDefault()
    if(link.getAttribute('aria-busy')==='true')return
    let feedback=link.parentElement.querySelector('.export-status')
    if(!feedback){feedback=document.createElement('p');feedback.className='export-status';feedback.setAttribute('role','status');link.after(feedback)}
    link.setAttribute('aria-busy','true');feedback.textContent='Preparing HTML…'
    try{
      const response=await fetch(link.href)
      if(!response.ok){
        const failure=await response.json().catch(()=>({}))
        throw Error(failure.error||'The HTML package could not be downloaded.')
      }
      if(!response.headers.get('Content-Type')?.startsWith('application/zip'))throw Error('Sign in again to download this project.')
      const url=URL.createObjectURL(await response.blob()),a=document.createElement('a')
      a.href=url;a.download=response.headers.get('Content-Disposition')?.match(/filename="([^"]+)"/)?.[1]||'alphabeta-html.zip'
      a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);feedback.textContent=''
    }catch(error){feedback.textContent=error.message}
    finally{link.removeAttribute('aria-busy')}
  })
}
function htmlExportNote(){
  const note=document.createElement('aside'),intro=document.createElement('p'),list=document.createElement('ul')
  note.className='html-export-note'
  intro.textContent='Want this on WordPress? Export as HTML, then convert using one of these tools:'
  for(const [name,url,description] of [
    ['PressMeGPT','https://pressmegpt.com','AI theme generator'],
    ['WPConvert.ai','https://wpconvert.ai','Lovable/Bolt/AI-site to WP'],
    ['Pinegrow Theme Converter','https://pinegrow.com','HTML to WP theme (desktop app)']
  ]){
    const row=document.createElement('li'),link=document.createElement('a')
    link.textContent=name;link.href=url;link.target='_blank';link.rel='noopener noreferrer'
    row.append(link,' — '+description);list.append(row)
  }
  note.append(intro,list);return note
}

const incomingBrief=document.getElementById('incomingBrief')
if(incomingBrief){
  try{
    sessionStorage.setItem('alphabeta.generator.brief',incomingBrief.value)
    location.replace('/#generate')
  }catch{document.getElementById('handoffStatus').textContent='Browser storage is unavailable. Copy your brief and open the workspace to continue.';incomingBrief.hidden=false}
}
