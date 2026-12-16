import assert from 'node:assert/strict'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFile,writeFile,mkdtemp,readdir,mkdir} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'

export async function commercialSmoke({state,origin,config,js,wait,goto,call,capture,product}){
  assert.ok(state.endsWith('/unified-qa'))
  const phase=process.env.COMMERCIAL_PHASE
  const result=(name,data)=>writeFile(state+'/smoke/commercial-'+name+'.json',JSON.stringify({product,...data},null,2))
  const projectFile=state+'/commercial-project'
  const frame="document.querySelector('#canvas')?.contentDocument?"
  const dims=width=>call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
  const editor=async id=>goto(origin+'/editor/'+id,"!!"+frame+".querySelector('h1')")
  const set=(field,value)=>js(`(()=>{
    if(${JSON.stringify(field)}==='Website theme')document.querySelector('[data-website-theme="'+${JSON.stringify(value)}+'"]').click()
    else {
      const e=[...document.querySelectorAll('[data-field]')].find(e=>e.dataset.field===${JSON.stringify(field)})
      if(e.classList.contains('visual-choice'))[...e.querySelectorAll('input')].find(input=>input.value===${JSON.stringify(value)}).click()
      else {e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change'))}
    }
    return queue.then(()=>true)
  })()`)
  const press=id=>js("document.getElementById("+JSON.stringify(id)+").click();queue.then(()=>true)")
  const mode=id=>js("document.querySelector('[data-layout="+id+"]').click();queue.then(()=>true)")
  const still=()=>js("document.fonts.ready.then(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))))")
  function pageGeometry(doc){
    const main=doc.querySelector('main')||doc.querySelector('.wp-block-post-content'),start=main.getBoundingClientRect().top
    const round=x=>Math.round(x*10)/10
    return [...main.querySelectorAll('.ab-site-section')].map(el=>{
      const box=(el.querySelector('[id]')||el.firstElementChild||el).getBoundingClientRect(),h=el.querySelector('h1,h2,h3'),r=h?.getBoundingClientRect()
      const section=el.querySelector('[id]')?.id
      const probes=({'home-area':'.kit-contact-panel,.kit-contact-panel>*:not(form),.ab-request,.ab-request>*,.ab-request input,.ab-request textarea','home-services':'.ab-service-intro,[data-part=intro],[data-item-id]:first-child,.ab-service-query li:first-child,[data-item-id]:first-child>*,.ab-service-query li:first-child>*','home-estimate-guide':'h2,p','home-gallery':'h2,.ab-more,[data-part=items],.ab-photos'})[section]
      const parts=probes?[...el.querySelectorAll(probes)].map(n=>{const c=doc.defaultView.getComputedStyle(n),r=n.getBoundingClientRect();return [n.tagName,n.className?.toString().slice(0,70),round(r.height),round(r.top-box.top),c.marginBlock,c.paddingBlock,c.lineHeight,n.childElementCount]}):undefined
      return {section,parts,height:round(box.height),top:round(box.top-start),heading:h?.textContent,x:r&&round(r.left),width:r&&round(r.width),font:h&&doc.defaultView.getComputedStyle(h).fontSize}
    })
  }
  if(phase==='phase-preview-evidence'){
    const id=(await readFile(state+'/phase-project','utf8')).trim()
    await editor(id);await js("select('home-hero',true)")
    await capture('phase-one-builder')
    const previous=new Set((await call('Target.getTargets')).targetInfos.map(t=>t.targetId))
    const point=await js("(()=>{const r=$('draftPreview').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()")
    for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1})
    const targets=(await call('Target.getTargets')).targetInfos
    const target=targets.find(t=>t.type==='page'&&!previous.has(t.targetId))
    const {sessionId}=await call('Target.attachToTarget',{targetId:target.targetId,flatten:true})
    const geometry=[]
    const evaluate=async expression=>(await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId)).result.value
    for(const width of [1440,768,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false},sessionId)
      for(let i=0;i<100;i++){
        if(await evaluate("document.querySelector('#home-hero h1')?.textContent==='Prova dal vivo'"))break
        await new Promise(resolve=>setTimeout(resolve,60))
      }
      assert.equal(await evaluate("document.querySelector('#home-hero h1').textContent"),'Prova dal vivo')
      await evaluate("document.fonts.ready.then(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))))")
      geometry.push({width,sections:await evaluate('('+pageGeometry+")(document)")})
      const shot=await call('Page.captureScreenshot',{format:'png'},sessionId)
      await writeFile(state+'/smoke/phase-one-preview-'+width+'.png',Buffer.from(shot.data,'base64'))
    }
    await result('phase-canvas-geometry',{geometry});await call('Target.closeTarget',{targetId:target.targetId});return
  }
  async function downloadHTML(){
    const download=await mkdtemp(state+'/html-v1-'),folder=path.join(download,'site')
    await call('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:download})
    await js("document.querySelector('#downloads a[href*=\"/export/html\"]').click()")
    let zip
    for(let i=0;i<120&&!zip;i++){zip=(await readdir(download)).find(n=>n.endsWith('.zip'));if(!zip)await new Promise(r=>setTimeout(r,100))}
    assert.ok(zip,'Download did not finish')
    await mkdir(folder)
    const archive=path.join(download,zip)
    const files=execFileSync('unzip',['-Z1',archive],{encoding:'utf8'}).trim().split('\n')
    assert.ok(files.every(f=>!f.includes('..')&&!path.isAbsolute(f)&&!f.endsWith('.php')&&!f.match(/(?:^|\/)index-[^/]+\.js$/)))
    execFileSync('unzip',['-q',archive,'-d',folder])
    return {folder,archive,files}
  }
  if(phase==='v1-html-legacy'){
    await call('Network.enable')
    const offline=value=>call('Network.emulateNetworkConditions',{offline:value,latency:0,downloadThroughput:0,uploadThroughput:0})
    const fixtures=JSON.parse(await readFile(state+'/legacy-fixtures.json','utf8')),results=[]
    assert.equal(fixtures.length,4)
    const headings="Array.from(document.querySelectorAll('main h1,main h2,main h3,main h4,main p,main article dt,main article dd,main table td,main table th'),n=>n.textContent.trim().replace(/\\s+/g,' ')).filter(Boolean)"
    const bounds="(()=>{const m=document.querySelector('main'),h=m.querySelector('h1'),r=h.getBoundingClientRect();return [r.x,r.y-(document.querySelector('body>nav[aria-label=\"Project workspace\"]')?.offsetHeight||0),r.width,r.height,getComputedStyle(h).fontSize,document.documentElement.scrollWidth]})()"
    for(const {id,name,revision} of fixtures){
      await editor(id)
      const source=await js("fetch('/api/projects/"+id+"').then(r=>r.json())")
      assert.equal(source.revision,revision)
      await js("document.getElementById('exports').open=true")
      const {folder,files,archive}=await downloadHTML()
      const expected=new Map()
      const visited=new Set()
      for(const p of source.pages){
        for(const [slug,query,file] of p.slug==='service-detail'?source.data.services.map(s=>[p.slug,'?id='+s.id,'service-'+s.id+'.html']):[[p.slug,'',p.slug==='home'?'index.html':p.slug+'.html']]){
          await goto(origin+'/preview/'+id+'/?check='+encodeURIComponent(file)+'#'+slug+query,"!!document.querySelector('main h1, main h2')")
          expected.set(file,await js(headings))
        }
      }
      const home=[]
      await goto(origin+'/preview/'+id+'/#home',"!!document.querySelector('[aria-label=Hero] h1')")
      for(const width of [1440,768,390]){await dims(width);await still();home.push(await js(bounds))}
      await offline(true)
      for(const file of files.filter(f=>f.endsWith('.html'))){
        await goto(pathToFileURL(path.join(folder,file)).href,"!!document.querySelector('main')")
        assert.ok(await js("!document.querySelector('script[type=module],#root,#website-document,iframe')"))
        if(expected.has(file))assert.deepEqual(await js(headings),expected.get(file),name+' '+file)
        for(const asset of await js("Array.from(document.querySelectorAll('a[href],link[rel=stylesheet],script[src],img[src],video[src]'),n=>n.href||n.src).filter(u=>u.startsWith('file:')).map(u=>decodeURIComponent(new URL(u).pathname))"))assert.ok(files.includes(path.relative(folder,asset)),file+' missing '+asset)
        assert.ok(await js("Promise.all([...document.images].filter(i=>!i.closest('.leaflet-container')).map(async i=>{i.loading='eager';await i.decode();return i.hasAttribute('alt')&&i.naturalWidth>0})).then(a=>a.every(Boolean))"))
        visited.add(file)
      }
      await goto(pathToFileURL(path.join(folder,'index.html')).href,"!!document.querySelector('main h1')")
      const sizes=[]
      for(const [i,width] of [1440,768,390].entries()){
        await dims(width);await still();const actual=await js(bounds)
        assert.deepEqual(actual,home[i],name+' homepage at '+width)
        sizes.push({width,bounds:actual})
        await capture('v1-legacy-'+id.slice(0,8)+'-'+width)
      }
      await js("document.querySelector('header button[aria-expanded]').click()")
      assert.ok(await js("!!document.querySelector('header .ab-mobile-links:not([hidden]) nav a')"))
      await js("document.querySelector('header button[aria-expanded]').click()")
      const tab=await js("(()=>{const t=document.querySelectorAll('[role=tab]')[1];if(!t)return null;t.click();return t.getAttribute('aria-selected')})()")
      if(tab!==null)assert.equal(tab,'true')
      if(await js("!!document.querySelector('[data-ab-location]')")){
        await wait("document.querySelector('[data-layer=regional] .ab-location-pin') && document.querySelectorAll('.leaflet-overlay-pane path').length>10")
        await js("document.querySelector('[data-ab-location]').scrollIntoView({block:'center'})")
        await capture('v1-legacy-map')
      }
      if(files.includes('faq.html')){
        await goto(pathToFileURL(path.join(folder,'faq.html')).href,"!!document.querySelector('dt button')")
        await js("document.querySelector('dt button').click()")
        assert.ok(await js("!document.querySelector('dd').hidden&&document.querySelector('dd').textContent.length>5"))
      }
      if(files.includes('contact.html')){
        await goto(pathToFileURL(path.join(folder,'contact.html')).href,"typeof document.querySelector('#b-service')?.form?.onsubmit==='function'")
        await js("(()=>{const s=document.querySelector('#b-service');s.selectedIndex=1;s.form.querySelector('input[type=tel]').value='021234567';s.form.requestSubmit()})()")
        await wait("location.pathname.endsWith('estimate.html')&&document.querySelector('#phone')?.value==='021234567'")
        assert.ok(await js("!!document.querySelector('#service').value"))
      }
      if(files.includes('legal-en.html')){
        await goto(pathToFileURL(path.join(folder,'legal.html')).href,"!!document.querySelector('main h1')")
        await js("document.querySelector('main a[href*=legal-en]').click()")
        await wait("document.querySelector('h1')?.textContent==='Legal Notice'")
      }
      if(files.includes('comune-1.html')){
        await goto(pathToFileURL(path.join(folder,'area.html')).href,"!!document.querySelector('main a[href*=comune-1]')")
        await js("document.querySelector('main a[href*=comune-1]').click()")
        await wait("location.pathname.endsWith('comune-1.html')&&!!document.querySelector('main h1')")
      }
      if(files.includes('stock.html')){
        await goto(pathToFileURL(path.join(folder,'stock.html')).href,"!!document.querySelector('article img')")
        await dims(1440);await js("Promise.all([...document.querySelectorAll('article img')].map(i=>i.decode()))")
        await capture('v1-legacy-inventory')
        assert.equal(await js("document.querySelectorAll('article a[href*=contact]').length"),3)
      }
      await goto(pathToFileURL(path.join(folder,'estimate.html')).href,"!!document.querySelector('#service')")
      await js("(()=>{const f=document.querySelector('form');for(const e of f.querySelectorAll('input[required],textarea[required]'))e.value=e.id==='phone'?'021234567':'Fixture';f.elements.service.selectedIndex=1;f.requestSubmit()})()")
      await wait("location.pathname.endsWith('estimate-saved.html')&&document.querySelector('main').textContent.includes('Richiesta salvata')")
      results.push({id,name,revision,archive,folder,pages:visited.size,compared:expected.size,sizes,worksheet:true});await result(phase,{results})
      await offline(false)
    }
    return
  }
  if(phase==='v1-html-fixtures'){
    const configureNetwork=offline=>call('Network.emulateNetworkConditions',{offline,latency:0,downloadThroughput:0,uploadThroughput:0})
    await call('Network.enable')
    const bytes=(await readFile('.local/unified-qa/smoke/import-fixture.zip')).toString('base64')
    const payload={name:'Offline map fixture',prompt:'Name: Officina QA; City: Milano; Services: diagnosi, freni; Goal: estimate; Coordinates: 45.46,9.19'}
    const mapId=await js("fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({..."+JSON.stringify(payload)+",requestId:crypto.randomUUID()})}).then(r=>r.json()).then(p=>p.projectId)")
    const importId=await js("fetch('/api/projects/import?name=Offline%20HTML%20landmarks',{method:'POST',headers:{'Content-Type':'application/zip'},body:Uint8Array.from(atob("+JSON.stringify(bytes)+"),c=>c.charCodeAt(0))}).then(r=>r.json()).then(p=>p.projectId)")
    const records=[]
    for(const [kind,id] of [['map',mapId],['import',importId]]){
      assert.ok(id)
      await editor(id)
      await js("document.getElementById('exports').open=true")
      const {folder,files}=await downloadHTML()
      await configureNetwork(true)
      const htmlFiles=files.filter(n=>n.endsWith('.html'))
      await goto(pathToFileURL(path.join(folder,'index.html')).href,"!!document.querySelector('main')")
      if(kind==='map'){
        await wait("document.querySelector('[data-ab-location][data-layer=regional] .ab-location-pin')&&document.querySelectorAll('.leaflet-overlay-pane path').length>10")
        assert.deepEqual(await js("(()=>{const m=document.querySelector('[data-ab-location]');return [+m.dataset.lat,+m.dataset.lng]})()"),[45.46,9.19])
        await js("document.querySelector('[data-ab-location]').scrollIntoView({block:'center'})")
        await capture('v1-html-offline-map')
      }else{
        assert.equal(await js("document.images[0].decode().then(()=>document.images[0].naturalWidth)"),1)
        assert.equal(await js("document.querySelector('h1').textContent"),'Workshop notes')
        await js("document.querySelector('a[href*=contact]').click()")
        await wait("location.pathname.endsWith('contact.html')&&document.querySelector('h2')?.textContent==='Contact workshop'")
      }
      const headings={}
      for(const name of htmlFiles){
        await goto(pathToFileURL(path.join(folder,name)).href,"!!document.querySelector('h1,h2')")
        headings[name]=await js("document.querySelectorAll('main h1').length")
      }
      records.push({kind,pages:htmlFiles.length,headings})
      await configureNetwork(false)
    }
    await result(phase,{records})
    assert.ok(Object.values(records[0].headings).every(count=>count===1),JSON.stringify(records))
    assert.deepEqual(records[1].headings,{'index.html':1,'contact.html':0})
    return
  }
  if(phase==='v1-html'){
    const id=(await readFile(state+'/phase-project','utf8')).trim()
    const destinations=['https://pressmegpt.com/','https://wpconvert.ai/','https://pinegrow.com/']
    const links=async selector=>js("[...document.querySelector("+JSON.stringify(selector)+").querySelectorAll('.html-export-note a')].map(a=>a.href)")
    assert.deepEqual(await links('#project-'+id),destinations)
    await editor(id)
    await js("document.getElementById('exports').open=true")
    assert.deepEqual(await links('#downloads'),destinations)
    assert.equal(await js("document.querySelectorAll('#downloads a[href*=\"/export/wordpress\"],#target option[value=wordpress]').length"),0)
    await capture('v1-html-export-menu')
    const {folder,archive,files}=await downloadHTML()
    const url=pathToFileURL(path.join(folder,'index.html')).href
    await call('Network.enable');await call('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0})
    await goto(url,"!!document.querySelector('#home-hero h1')")
    await js("(()=>{const lang=document.querySelector('.ab-language select');if(lang){lang.value='it';lang.dispatchEvent(new Event('change'))}document.querySelector('.ab-consent:not([hidden]) button')?.click()})()")
    const geometry=[],sections=await js("document.querySelectorAll('main section[id]').length")
    assert.ok(sections>=15)
    assert.ok(await js("['header','nav','main','section','article','footer'].every(tag=>document.querySelector(tag)) && !document.querySelector('#root,#website-document,iframe,script[type=module]')"))
    assert.ok(await js("document.querySelector('main img[loading=lazy]')&&!!document.querySelector('main img[fetchpriority=high]')"))
    const imgs=await js("Promise.all([...document.images].map(async img=>{img.loading='eager';await img.decode();return img.hasAttribute('alt')&&img.naturalWidth>0}))")
    assert.ok(imgs.length&&imgs.every(Boolean))
    const fonts=await js("Promise.all([...document.fonts].map(f=>f.load().then(()=>f.family)))")
    assert.ok(fonts.length>=2)
    for(const width of [1440,768,390]){
      await dims(width);await still()
      assert.equal(await js("document.documentElement.scrollWidth>innerWidth"),false)
      geometry.push({width,sections:await js('('+pageGeometry+')(document)')})
      await capture('v1-html-file-'+width)
    }
    await js("document.querySelector('header .ab-native-menu').click()")
    assert.equal(await js("document.querySelector('header .ab-native-menu').getAttribute('aria-expanded')"),'true')
    await js("document.querySelector('header nav a').focus()")
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
    assert.ok(await js("document.activeElement.matches('.ab-native-menu[aria-expanded=false]')"))
    const actions=await js("(()=>{const f=document.querySelector('.ab-request');for(const k of ['vehicle','service','description'])f.elements[k].value='QA';f.requestSubmit();return f.querySelector('[role=status]').textContent})()")
    assert.match(actions,/Scheda salvata/)
    const routes=files.filter(f=>f.endsWith('.html'))
    for(const file of routes){
      await goto(pathToFileURL(path.join(folder,file)).href,"!!document.querySelector('main')")
      const relative=await js("[...document.querySelectorAll('a[href],img[src],video[src],script[src],link[rel=stylesheet]')].map(n=>n.href||n.src).filter(u=>u.startsWith('file:')).map(u=>decodeURIComponent(new URL(u).pathname))")
      for(const name of relative)assert.ok(files.includes(path.relative(folder,name)),file+' points outside the ZIP: '+name)
    }
    const baseline=JSON.parse(await readFile(state+'/smoke/commercial-phase-canvas-geometry.json','utf8')).geometry
    const dimensions=rows=>rows.map(({width,sections})=>[width,sections.map(({section,height,top,x,width,font})=>({section,height,top,x,width,font}))])
    assert.deepEqual(dimensions(geometry),dimensions(baseline))
    await result(phase,{folder,archive,sections,pages:routes.length,images:imgs.length,fonts,geometry,keyboard:true,worksheet:actions,bridge:destinations})
    return
  }
  if(phase==='phase-native-html'){
    const url=process.env.STATIC_QA_URL
    assert.equal(new URL(url).hostname,'127.0.0.1')
    await call('Network.enable')
    await call('Network.setBlockedURLs',{urls:['*alphabeta.localhost*']})
    await call('Emulation.setScriptExecutionDisabled',{value:true})
    await goto(url,"!!document.querySelector('#home-hero h1')")
    const inert=await js("({sections:document.querySelectorAll('main .ab-site-section').length,cards:document.querySelectorAll('#home-services li h3 a').length,framework:!!document.querySelector('#root,#website-document'),forms:document.querySelectorAll('main form').length})")
    assert.ok(!inert.framework&&inert.sections>=15&&inert.cards===2&&inert.forms>0)
    await call('Emulation.setScriptExecutionDisabled',{value:false})
    await goto(url,"!!document.querySelector('.ab-language select')")
    const routes=await js(`(async()=>{
      const visited=new Set(),queue=[new URL('index.html',location.href).href],resources=new Set(),failures=[]
      while(queue.length){
        const href=queue.shift();if(visited.has(href))continue;visited.add(href)
        const res=await fetch(href),raw=await res.text(),doc=new DOMParser().parseFromString(raw,'text/html')
        if(!res.ok||!doc.querySelector('h1')||doc.querySelector('#website-document')||raw.includes('<!-- wp:'))failures.push(href)
        for(const el of doc.querySelectorAll('a[href],img[src],video[src],script[src],link[rel=stylesheet]')){
          const target=new URL(el.getAttribute('href')||el.getAttribute('src'),href)
          if(target.origin!==location.origin)continue
          target.hash='';target.search=''
          if(el.tagName==='A'&&target.pathname.endsWith('.html'))queue.push(target.href)
          else resources.add(target.href)
        }
      }
      for(const resource of resources)if(!(await fetch(resource,{method:'HEAD'})).ok)failures.push(resource)
      return {pages:visited.size,resources:resources.size,failures}
    })()`)
    assert.deepEqual(routes.failures,[]);assert.ok(routes.pages>=13)
    await dims(390);await still()
    const nav=await js("(()=>{const b=document.querySelector('header .ab-native-menu'),link=document.getElementById(b.getAttribute('aria-controls')).querySelector('a');b.click();const open=link.getClientRects().length>0;link.focus();link.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'Escape'}));return {open,closed:b.getAttribute('aria-expanded')==='false',focus:document.activeElement===b}})()")
    assert.deepEqual(nav,{open:true,closed:true,focus:true})
    const worksheet=await js("(()=>{const f=document.querySelector('main .ab-request');for(const n of ['vehicle','service','description'])f.elements[n].value='QA';f.requestSubmit();return f.querySelector('[role=status]').textContent})()")
    assert.match(worksheet,/Scheda salvata/)
    await result(phase,{inert,routes,nav,worksheet});return
  }
  if(phase==='phase-import-live'){
    const bytes=(await readFile('.local/unified-qa/smoke/import-fixture.zip')).toString('base64')
    const id=await js("fetch('/api/projects/import?name=Private%20import%20canvas%20QA',{method:'POST',headers:{'Content-Type':'application/zip'},body:Uint8Array.from(atob("+JSON.stringify(bytes)+"),c=>c.charCodeAt(0))}).then(r=>r.json()).then(d=>d.projectId)")
    await editor(id)
    await js("select('home-1',true);window.qaImportedFrame=frame.contentDocument;const e=document.querySelector('[data-field=title]');e.focus();e.value='Private HTML heading';e.dispatchEvent(new Event('input'))")
    await wait("frame.contentDocument.querySelector('h1').textContent==='Private HTML heading'")
    assert.ok(await js("qaImportedFrame===frame.contentDocument&&document.activeElement.matches('[data-field=title]')&&frame.contentDocument.querySelector('[data-selected-section]').dataset.abSection==='home-1'"))
    await result(phase,{importedHeading:true,documentPreserved:true,focus:true,outline:true});return
  }
  if(phase==='phase-content-fixture'){
    assert.ok(state.endsWith('/phase-one/unified-qa'))
    const id=await js("fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Core blocks import verification',requestId:crypto.randomUUID(),prompt:'UI kit: Panorama; Name: Officina Lariana; City: Como; Services: freni, diagnosi; Goal: estimate'})}).then(r=>r.json()).then(p=>p.projectId)")
    await editor(id)
    await js("change(...[...draft.pages.flatMap(p=>p.sections.filter(s=>!s.hidden&&(['estimate','map','area'].includes(s.type))).map(s=>({operation:'visibility',page:p.slug,section:s.id}))),...draft.sharedSections.filter(s=>s.type==='consent'&&!s.hidden).map(s=>({operation:'visibility',page:'shared',section:s.id}))])")
    await press('save');await editor(id);assert.equal(await js("saved.publishedRevision"),0)
    await writeFile(state+'/core-content-project',id);return
  }
  if(phase==='phase-sections'){
    const id=(await readFile(state+'/phase-project','utf8')).trim()
    await editor(id)
    await js("modePicker.value='advanced';modePicker.dispatchEvent(new Event('change'))")
    const doc="document.querySelector('#canvas').contentDocument"
    const sections=await js("blocks().filter(b=>!b.hidden).map(b=>({id:b.id,type:b.type,purpose:b.purpose||b.type}))")
    const typefaces=[],media=[]
    for(const section of sections){
      await js("select("+JSON.stringify(section.id)+",true)")
      for(const [field,value] of [['Section font','serif'],['Text weight','600'],['Text size','18'],['Line height','1.5'],['Letter spacing','wide']])await set(field,value)
      if(section.type==='consent')await js(doc+".defaultView.dispatchEvent(new Event('ab-open-preferences'))")
      const metric=await js("(()=>{const s="+doc+".querySelector('[data-selected-section]'),n=s?.querySelector('p,a,button,label,summary,h1,h2');if(!n)return null;const c=getComputedStyle(n);return {tag:n.tagName,family:c.fontFamily,size:c.fontSize,weight:c.fontWeight,line:c.lineHeight,tracking:c.letterSpacing}})()")
      typefaces.push({section:section.id,metric})
    }
    for(const purpose of ['gallery','promotion','final-cta']){
      const b=sections.find(b=>b.purpose===purpose)
      await js("select("+JSON.stringify(b.id)+",true)")
      const file=await call('Runtime.evaluate',{expression:"document.querySelector('#inspector input[accept*=webm]')"})
      assert.ok(file.result.objectId,purpose)
      await call('DOM.setFileInputFiles',{objectId:file.result.objectId,files:[path.resolve('automotive/src/assets/workshop-meter.mp4')]})
      const video=doc+".querySelector('[data-selected-section] video')"
      await wait("!!"+video)
      await js(video+".muted=true;"+video+".play().then(()=>true)")
      await wait(video+".currentTime>0");media.push(purpose)
    }
    assert.ok(typefaces.every(({metric:m})=>m&&m.family.includes('Georgia')&&m.weight==='600'&&parseFloat(m.line)===1.5*parseFloat(m.size)&&parseFloat(m.tracking)>0),JSON.stringify(typefaces.filter(r=>!r.metric||r.metric.weight!=='600')))
    await js("select('home-hero',true)")
    await set('Text size','20');await set('Text weight','default')
    await press('save');await editor(id)
    assert.equal(await js("saved.publishedRevision"),0)
    await result(phase,{typefaces,media});return
  }
  if(phase==='phase-section-spacing'){
    const id=(await readFile(state+'/phase-project','utf8')).trim()
    await editor(id)
    const sections=await js("blocks().filter(b=>!b.hidden).map(b=>({id:b.id,type:b.type}))")
    const audit=[]
    for(const section of sections){
      await editor(id)
      await js("modePicker.value='advanced';modePicker.dispatchEvent(new Event('change'));select("+JSON.stringify(section.id)+",true)")
      if(section.type==='consent')await js("frame.contentWindow.dispatchEvent(new Event('ab-open-preferences'))")
      await set('Element gap','24');await set('Mobile · Element gap','8')
      for(const [key,value] of [['Padding top','4'],['Padding right','8'],['Padding bottom','16'],['Padding left','24'],['Margin top','4'],['Margin right','8'],['Margin bottom','16'],['Margin left','24']])await set(key,value)
      const measure=async()=>js("(()=>{const root=frame.contentDocument.querySelector('[data-selected-section] .ab-design'),el=root.firstElementChild,c=getComputedStyle(el),hasGap=[el,...el.querySelectorAll('*')].some(n=>{const s=getComputedStyle(n);return n.children.length>1&&['grid','flex','inline-flex'].includes(s.display)&&s.gap===(frame.clientWidth<768?'8px':'24px')});return {spacing:[c.paddingTop,c.paddingRight,c.paddingBottom,c.paddingLeft,c.marginTop,c.marginRight,c.marginBottom,c.marginLeft],hasGap}})()")
      await js("viewport=1440;resize()");await still();const desktop=await measure()
      await js("viewport=390;resize()");await still();const mobile=await measure()
      audit.push({section:section.id,desktop,mobile})
    }
    await result(phase,{audit})
    assert.ok(audit.every(s=>s.desktop.hasGap&&s.mobile.hasGap&&s.desktop.spacing.join(',')==='4px,8px,16px,24px,4px,8px,16px,24px'),JSON.stringify(audit.filter(s=>!s.desktop.hasGap||!s.mobile.hasGap||s.desktop.spacing.join(',')!=='4px,8px,16px,24px,4px,8px,16px,24px')))
    return
  }
  if(phase==='phase-section-layout'){
    const id=(await readFile(state+'/phase-project','utf8')).trim()
    await editor(id)
    const sections=await js("blocks().filter(b=>!b.hidden).map(b=>({id:b.id,type:b.type}))")
    const audit=[]
    for(const section of sections){
      await editor(id)
      await js("modePicker.value='advanced';modePicker.dispatchEvent(new Event('change'));select("+JSON.stringify(section.id)+",true)")
      const directions=[]
      for(const align of ['left','center','right']){
        await set('Text alignment',align)
        if(section.type==='consent')await js("frame.contentWindow.dispatchEvent(new Event('ab-open-preferences'))")
        directions.push(await js("(()=>{const root=frame.contentDocument.querySelector('[data-selected-section]');const el=root.querySelector('h1,h2,p,summary,li,a');return el&&getComputedStyle(el).textAlign})()"))
      }
      audit.push({section:section.id,directions})
    }
    await result(phase,{audit})
    assert.ok(audit.every(s=>s.directions.join(',')==='left,center,right'),JSON.stringify(audit.filter(s=>s.directions.join(',')!=='left,center,right')))
    return
  }
  if(phase==='phase-overlay'){
    const id=(await readFile(state+'/phase-project','utf8')).trim()
    await editor(id);await js("modePicker.value='advanced';modePicker.dispatchEvent(new Event('change'))")
    const checks=[]
    for(const [id,copy,layer,pseudo] of [['home-hero','.ab-feature-copy','.ab-feature-art','::after'],['home-kit-promotion','.kit-offer-copy','.kit-item','::before'],['home-kit-final-cta','.kit-intro','figure','::after']]){
      await js("select("+JSON.stringify(id)+",true)")
      for(const [tint,opacity,direction] of [['white','25','left'],['navy','90','down']]){
        await set('Overlay color',tint);await set('Overlay opacity',opacity)
        const angles=await js('controls.overlayAngle.values')
        await set('Gradient direction',direction==='down'?angles.find(v=>v!=='left'):direction)
        const sample=await js(`(()=>{
          const doc=frame.contentDocument,root=doc.querySelector('[data-selected-section]'),box=root.querySelector('${copy}'),layer=root.querySelector('${layer}'),css=getComputedStyle(box)
          const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
          const pixel=(color,back)=>{ctx.clearRect(0,0,1,1);ctx.fillStyle=back;ctx.fillRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3)}
          const luminance=rgb=>rgb.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0)
          const ratios=[]
          for(const back of ['#fff','#000']){
            for(const n of box.querySelectorAll('h1,h2,h3,p')){
              let bg=pixel(css.backgroundColor,back)
              const layers=[]
              for(let el=n;el&&el!==box;el=el.parentElement)layers.unshift(getComputedStyle(el).backgroundColor)
              for(const color of layers)bg=pixel(color,'rgb('+bg.join(',')+')')
              const bgY=luminance(bg)
              const inkY=luminance(pixel(getComputedStyle(n).color,'rgb('+bg.join(',')+')'))
              ratios.push((Math.max(inkY,bgY)+.05)/(Math.min(inkY,bgY)+.05))
            }
          }
          return {gradient:getComputedStyle(layer,'${pseudo}').backgroundImage,minimum:Math.min(...ratios)}
        })()`)
        checks.push({id,tint,opacity,direction,...sample})
      }
    }
    await result(phase,{checks})
    assert.ok(checks.every(s=>s.gradient.includes('linear-gradient')&&s.minimum>=4.5),JSON.stringify(checks))
    for(let i=0;i<checks.length;i+=2)assert.notEqual(checks[i].gradient,checks[i+1].gradient)
    return
  }
  if(phase==='phase-action-details'){
    const id=(await readFile(state+'/phase-project','utf8')).trim()
    await editor(id);await js("modePicker.value='advanced';modePicker.dispatchEvent(new Event('change'));select('home-hero',true)")
    await set('Above the headline','reviews');await set('Review summary','4,8 / 5 · QA')
    const choose=async(label,key)=>js("[...document.querySelectorAll('#inspector button')].find(b=>b.textContent.startsWith("+JSON.stringify(label+' ·')+")).click();document.querySelector('[data-icon-key="+key+"]').click();queue.then(()=>true)")
    for(const glyph of ['wrench','tire','none']){
      await choose('Illustration',glyph)
      const icon=await js("(()=>{const s=getComputedStyle(frame.contentDocument.querySelector('.ab-rating'),'::before');return s.display!=='none'&&s.maskImage.includes('data:image')})()")
      assert.equal(icon,glyph!=='none')
    }
    const actions=[]
    for(const [slug,kind,selector] of [['home','footer','.ab-footer-invite a'],['service-detail','service-detail','.ab-cta'],['about','next','.ab-cta']]){
      await js("$('page').value="+JSON.stringify(slug)+";$('page').dispatchEvent(new Event('change'))")
      await wait("frame.contentDocument.querySelector('[name=canvas-page]')?.content==="+JSON.stringify(slug)+"&&!!frame.contentDocument.querySelector('[data-ab-section]')")
      const target=await js("blocks().find(b=>b.type==="+JSON.stringify(kind)+"||b.variant==="+JSON.stringify(kind)+")?.id")
      assert.ok(target,kind)
      await js("select("+JSON.stringify(target)+",true)")
      if(kind==='footer')await set('phone','+1 202-555-0147')
      const anchor="frame.contentDocument.querySelector('[data-selected-section] "+selector+"')"
      await wait("!!"+anchor)
      for(const [value,shown] of [['hidden',false],['visible',true]]){
        await set('Section call to action',value)
        assert.equal(await js("getComputedStyle("+anchor+").display!=='none'"),shown,kind)
      }
      for(const glyph of ['engine','wrench','none']){
        await choose('Button icon',glyph)
        assert.equal(await js("getComputedStyle("+anchor+",'::before').maskImage.includes('data:image')"),glyph!=='none',kind)
      }
      actions.push(kind)
    }
    await result(phase,{heroReview:true,actions});return
  }
  if(phase==='phase-cta'){
    const id=(await readFile(state+'/phase-project','utf8')).trim()
    await editor(id);await js("modePicker.value='advanced';modePicker.dispatchEvent(new Event('change'))")
    const results=[]
    for(const [section,selector] of [['site-header','a.ab-quote-cta'],['home-kit-about-story','a.ab-cta'],['home-booking','button'],['home-kit-promotion','.kit-actions a'],['home-kit-final-cta','.kit-actions a']]){
      await js("select("+JSON.stringify(section)+",true)")
      const item="frame.contentDocument.querySelector('[data-selected-section] "+selector+"')"
      for(const [value,shown] of [['hidden',false],['visible',true]]){
        await set('Section call to action',value)
        assert.equal(await js("getComputedStyle("+item+").display!=='none'"),shown,section+' visibility')
      }
      await js("[...document.querySelectorAll('#inspector button')].find(b=>b.textContent.startsWith('Button icon ·')).click();document.querySelector('[data-icon-key=wrench]').click();queue.then(()=>true)")
      const visual=await js("(()=>{const a="+item+",s=getComputedStyle(a);return {background:s.backgroundColor,icon:getComputedStyle(a,'::before').maskImage.includes('data:image')}})()")
      assert.deepEqual(visual,{background:'rgb(36, 89, 78)',icon:true},section)
      if(section.includes('promotion')||section.includes('final-cta')){
        for(const [choice,bg] of [['black','rgb(17, 17, 17)'],['white','rgb(255, 255, 255)'],['outline','rgba(0, 0, 0, 0)']]){
          const label=await js("controls.ctaSecondary.label");await set(label,choice)
          assert.equal(await js("getComputedStyle(frame.contentDocument.querySelector('[data-selected-section] .kit-actions a:nth-child(2)')).backgroundColor"),bg)
        }
      }
      results.push({section,...visual})
    }
    await result(phase,{results});return
  }
  if(phase==='phase-layout'){
    const id=(await readFile(state+'/phase-project','utf8')).trim()
    await editor(id);await js("modePicker.value='advanced';modePicker.dispatchEvent(new Event('change'))")
    const doc="document.querySelector('#canvas').contentDocument"
    const width=async n=>{await js("viewport="+n+";$('canvasWidth').value="+n+";resize()");await still()}
    await width(1440);await js("select('home-services',true)")
    const columns=[]
    for(const n of [1,2,3,4]){
      await set('Cards per row',String(n))
      const count=await js("getComputedStyle("+doc+".querySelector('#home-services [data-part=items]')).gridTemplateColumns.split(' ').length")
      assert.equal(count,n);columns.push(count)
    }
    await width(390)
    assert.equal(await js("getComputedStyle("+doc+".querySelector('#home-services [data-part=items]')).gridTemplateColumns.split(' ').length"),1)
    await width(1440);await set('Card illustration','icon')
    const icons=[]
    for(const [id,selector,pseudo] of [['home-services','.ab-card-icon','::before'],['home-kit-proof','.kit-item','::before'],['home-benefits','.ab-benefit-reasons li','::before'],['home-process','.kit-number','::before'],['home-faq','summary','::after'],['home-kit-reviews','.kit-score','::before']]){
      await js("select("+JSON.stringify(id)+",true)")
      for(const choice of ['wrench','tire','none']){
        await js("[...document.querySelectorAll('#inspector button')].find(b=>b.textContent.startsWith('Illustration ·')).click();document.querySelector('[data-icon-key="+choice+"]').click();queue.then(()=>true)")
        const observed=await js("(()=>{const el="+doc+".querySelector('[data-selected-section] "+selector+"'),s=getComputedStyle(el,'"+pseudo+"');return {mask:s.maskImage,display:s.display}})()")
        if(choice==='none')assert.equal(observed.display,'none',id)
        else assert.ok(observed.mask.includes('data:image')&&observed.display!=='none',id)
      }
      icons.push(id)
    }
    await js("select('home-kit-promotion',true)")
    for(const n of [1,2]){
      await set('Number of buttons',String(n))
      assert.equal(await js(doc+".querySelector('.kit-promotion .kit-item').querySelectorAll('.kit-actions a').length"),n)
    }
    await js("select('home-hero',true)")
    await set('Margin right','8');await set('Mobile · Margin right','4')
    await set('Padding left','24');await set('Mobile · Padding left','8')
    await set('Element gap','16');await set('Mobile · Element gap','8')
    const spacing=[]
    for(const n of [1440,768,390]){
      await width(n)
      const values=await js("(()=>{const h="+doc+".querySelector('#home-hero'),s=getComputedStyle(h);return [s.marginRight,s.paddingLeft,getComputedStyle(h.querySelector('.ab-hero-actions')).gap]})()")
      assert.deepEqual(values,n===390?['4px','8px','8px']:['8px','24px','16px']);spacing.push({width:n,values})
    }
    await press('save')
    await result(phase,{columns,mobileColumns:1,icons,promotionButtons:[1,2],spacing});return
  }
  if(phase==='phase-inspector'){
    const id=(await readFile(state+'/phase-project','utf8')).trim()
    await editor(id)
    const key=async(key,code,virtual)=>{
      for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:virtual,...(type==='keyDown'&&key==='Enter'?{text:'\r'}:{})})
    }
    await js("document.querySelector('[data-section=home-services]+button').focus()")
    assert.ok(await js("document.activeElement.matches('[data-section=home-services]+button')"),'Section actions trigger can receive focus')
    await key('Enter','Enter',13)
    await wait("document.activeElement.textContent.includes('Edit content')")
    await key('End','End',35)
    assert.equal(await js("document.activeElement.getAttribute('aria-label')"),'Remove')
    assert.equal(await js("getComputedStyle(document.activeElement).color"),'rgb(197, 41, 66)')
    await key('Home','Home',36);await key('ArrowDown','ArrowDown',40)
    assert.equal(await js("document.activeElement.getAttribute('aria-label')"),'Change layout')
    await key('Escape','Escape',27)
    assert.ok(await js("document.activeElement.matches('[data-section=home-services]+button')"))
    await js("select('home-hero',true);document.querySelector('[data-tab=\"Media Studio\"]').click()")
    const picker=await js("(()=>{const e=document.querySelector('#inspector input[accept*=webm]');return {label:e.parentElement.textContent,button:getComputedStyle(e,'::file-selector-button').borderRadius}})()")
    assert.ok(picker.label.includes('4 MiB')&&picker.button==='6px',JSON.stringify(picker))
    const frameDoc="document.querySelector('#canvas').contentDocument"
    await js("select('home-services',true);"+frameDoc+".defaultView.scrollBy(0,50)")
    const offset=await js(frameDoc+".defaultView.scrollY")
    assert.ok(offset>0)
    await set('title','Servizi di officina · QA')
    assert.equal(await js(frameDoc+".defaultView.scrollY"),offset)
    assert.ok(await js("(()=>{const el="+frameDoc+".querySelector('[data-selected-section]');return el.dataset.abSection==='home-services'&&getComputedStyle(el,'::after').boxShadow.includes('inset')})()"))
    await js("select('home-hero',true)")
    await js("change(...layoutOptions(block()).find(o=>o.id==='split').ops)");await set('Hero buttons','two')
    await js("document.querySelector('[data-field=\"Hero buttons\"]').focus()")
    await set('Hero buttons','one');assert.equal(await js("document.activeElement.dataset.field"),'Hero buttons')
    await set('Hero buttons','two')
    await set('Second button text','Controlla i servizi')
    await wait(frameDoc+".querySelector('#home-hero .ab-secondary').textContent.includes('Controlla i servizi')")
    await result(phase,{keyboard:true,picker,scrollRetained:offset,selected:'home-services',secondaryLabel:'split'})
    return
  }
  if(phase==='phase-import-screen'){
    const fixture=state+'/'+process.env.WP_QA_DIR,install=JSON.parse(await readFile(fixture+'/result.json','utf8')),wp=process.env.WP_QA_URL
    const password=await readFile(fixture+'/login.txt','utf8')
    await goto(wp+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js("document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value="+JSON.stringify(password)+";document.querySelector('#loginform').requestSubmit()")
    await wait("location.pathname.startsWith('/wp-admin/')")
    const url=wp+'/wp-admin/tools.php?page=ab-content-import&package='+encodeURIComponent(install.package)
    const open=()=>goto(url,"!!document.querySelector('[name=preview_styles]')")
    await open()
    assert.ok(await js(`document.body.innerText.includes("On your live site, this page will use YOUR site's header and footer. Your Builder-designed content sits in the middle.")`))
    assert.equal(await js("document.querySelector('[name=preview_styles]:checked').value"),'yes')
    await capture('phase-wordpress-import-preview')
    const editorSizes=[]
    for(const choice of ['no','yes']){
      if(choice==='yes')await open()
      await js("document.querySelector('[name=form_id]').value="+JSON.stringify(String(install.form))+";document.querySelector('[value="+choice+"]').click();document.querySelector('#submit').click()")
      await wait("document.body?.innerText.includes('Drafts are ready under Pages.')")
      await goto(wp+'/wp-admin/edit.php?post_type=page&post_status=draft',"!!document.querySelector('a.row-title')")
      const link=await js("[...document.querySelectorAll('a.row-title')].find(a=>a.textContent==='Home').href")
      await goto(link,"!!window.wp?.data?.select('core/block-editor')?.getBlocks()?.length")
      const size=await js(`(()=>{const data=wp.data.select('core/block-editor'),flat=blocks=>blocks.flatMap(x=>[x,...flat(x.innerBlocks)]),b=flat(data.getBlocks()).find(x=>x.name==='core/heading'&&x.attributes.level===1),doc=document.querySelector('iframe[name=editor-canvas]')?.contentDocument||document,el=doc.getElementById('block-'+b.clientId);return el&&doc.defaultView.getComputedStyle(el).fontSize})()`)
      assert.match(size||'',/^\d+(?:\.\d+)?px$/);editorSizes.push(size)
    }
    assert.equal(editorSizes[1],'56px');assert.notEqual(editorSizes[0],editorSizes[1]);await result(phase,{theme:install.theme,defaultYes:true,editorSizes});return
  }
  if(['phase-exports','phase-content-editor','phase-providers','phase-editor-fallback'].includes(phase)){
    const fixture=state+'/'+(process.env.WP_QA_DIR||'phase-wp'),install=JSON.parse(await readFile(fixture+'/result.json','utf8')),wp=process.env.WP_QA_URL,html=process.env.STATIC_QA_URL
    const results=[],shades=[],delivery=[],iconChecks=[]
    await goto(wp+'/wp-login.php',"!!document.querySelector('#user_login')")
    const password=await readFile(fixture+'/login.txt','utf8')
    await js("document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value="+JSON.stringify(password)+";document.querySelector('#loginform').requestSubmit()");await wait("location.pathname.startsWith('/wp-admin/')")
    await goto(wp+'/wp-admin/post.php?post='+install.id+'&action=edit',"!!window.wp?.data?.select('core/block-editor')?.getBlocks()?.length")
    const stats=await js("(()=>{const flat=b=>b.flatMap(x=>[x,...flat(x.innerBlocks)]),all=flat(wp.data.select('core/block-editor').getBlocks());return {native:all.length,invalid:all.filter(b=>!b.isValid).map(b=>b.name),shortcodes:all.filter(b=>b.name==='core/shortcode').length,form:all.some(b=>b.name==='alphabeta/request'),provider:all.filter(b=>b.name==='wpforms/form-selector').map(b=>b.attributes.formId),status:wp.data.select('core/editor').getCurrentPost().status}})()")
    assert.equal(stats.status,'draft');assert.equal(stats.shortcodes,0);assert.equal(stats.form,phase==='phase-exports')
    const headingBlock="(function flat(blocks){return blocks.flatMap(b=>[b,...flat(b.innerBlocks)])})(wp.data.select('core/block-editor').getBlocks()).find(b=>b.name==='core/heading'&&b.attributes.level===1)"
    const original=phase==='phase-exports'?'Prova dal vivo':await js("String(("+headingBlock+").attributes.content)"),edited=original+' · QA'
    const updateHeading=async value=>{
      await js("wp.data.dispatch('core/block-editor').updateBlockAttributes(("+headingBlock+").clientId,{content:"+JSON.stringify(value)+"});wp.data.dispatch('core/editor').savePost().then(()=>true)")
      await goto(wp+'/wp-admin/post.php?post='+install.id+'&action=edit',"!!window.wp?.data?.select('core/block-editor')?.getBlocks()?.length")
      assert.equal(await js("String(("+headingBlock+").attributes.content)"),value)
      assert.equal(await js("wp.data.select('core/editor').getCurrentPost().status"),'draft')
    }
    await updateHeading(edited);await updateHeading(original)
    const editorNode="(document.querySelector('iframe[name=editor-canvas]')?.contentDocument||document).getElementById('block-'+("+headingBlock+").clientId)"
    await wait("!!("+editorNode+")")
    const editorFont=await js("(()=>{const el="+editorNode+",s=el.ownerDocument.defaultView.getComputedStyle(el);return {family:s.fontFamily,weight:s.fontWeight,size:s.fontSize,line:s.lineHeight,tracking:s.letterSpacing}})()")
    stats.savedAndReloaded=true;stats.editorFont=editorFont
    if(phase==='phase-editor-fallback'){
      assert.deepEqual(stats.invalid,[])
      assert.notDeepEqual(editorFont,{family:'Georgia, serif',weight:'700',size:'56px',line:'84px',tracking:'4.2px'})
      await goto(wp+'/?page_id='+install.id+'&preview=true',"!!document.querySelector('#home-hero h1')")
      const front=await js("getComputedStyle(document.querySelector('#home-hero h1')).fontSize")
      assert.equal(front,'56px')
      await result(phase+'-'+install.theme,{theme:install.theme,editorFont,frontendSize:front,valid:stats.native,savedAndReloaded:true});return
    }
    if(phase==='phase-providers'){
      await js("wp.data.dispatch('core/preferences').set('core/edit-post','welcomeGuide',false)")
      await wait("!document.querySelector('.edit-post-welcome-guide')")
      await js("("+editorNode+").scrollIntoView({block:'center',behavior:'instant'})")
      await still();await capture('phase-editor-'+install.theme)
    }
    if(phase==='phase-content-editor'||phase==='phase-providers'){
      assert.deepEqual(stats.invalid,[])
      await goto(wp+'/?page_id='+install.id+'&preview=true',"!!document.querySelector('#home-hero h1')")
      assert.equal(await js("document.querySelector('#home-hero h1').textContent"),original)
      if(phase==='phase-providers'){
        assert.ok(stats.provider.includes(String(install.form)))
        stats.services=await js("[...document.querySelectorAll('#home-services .ab-service-query li h3 a')].map(a=>({title:a.textContent,local:new URL(a.href).origin===location.origin}))")
        assert.equal(stats.services.length,2)
        assert.ok(stats.services.every(s=>s.title&&s.local))
        stats.frontendFont=await js("(()=>{const s=getComputedStyle(document.querySelector('#home-hero h1'));return {family:s.fontFamily,weight:s.fontWeight,size:s.fontSize,line:s.lineHeight,tracking:s.letterSpacing}})()")
        await wait("!!document.querySelector('form.wpforms-form')&&!!document.querySelector('button.cmplz-deny')")
        await js("document.querySelector('button.cmplz-deny').click()")
        await wait("document.cookie.includes('cmplz_')&&document.querySelector('.cmplz-cookiebanner').classList.contains('cmplz-dismissed')")
        await js("document.querySelector('button.cmplz-manage-consent').click()")
        await wait("document.querySelector('.cmplz-cookiebanner').classList.contains('cmplz-show')")
        await js("document.querySelector('button.cmplz-deny').click()")
        const inspectHost=()=>js(`(()=>{
          const scope=document.querySelector('[class*=ab-content-alphabeta]'),probe=e=>{
            const s=getComputedStyle(e);return [e.tagName,e.className,s.fontFamily,s.fontSize,s.fontWeight,s.color,s.padding,s.margin,s.gap]
          };
          const header=[...document.querySelectorAll('header,[role=banner],#site-header')].find(e=>!scope.contains(e)&&e.getBoundingClientRect().height>0);
          const footer=[...document.querySelectorAll('footer,[role=contentinfo],#footer')].find(e=>!scope.contains(e)&&e.getBoundingClientRect().height>0);
          if(!header||!footer)throw Error('Missing visible host header or footer');
          const host=[header,...header.querySelectorAll('a'),footer,...footer.querySelectorAll('a')].map(probe);
          const content=['#home-hero','#home-hero h1','#home-services h2','#home-services li h3'].map(q=>probe(scope.querySelector(q)));
          return {host,content}
        })()`)
        await dims(1440);await js("window.scrollTo({top:0,behavior:'instant'})");await still()
        const measured=await inspectHost()
        await capture('phase-host-'+install.theme)
        await js("window.scrollTo({top:document.documentElement.scrollHeight,behavior:'instant'})");await still()
        await capture('phase-host-'+install.theme+'-footer')
        await js("document.querySelector('#home-hero h1').scrollIntoView({block:'center',behavior:'instant'})")
        await still();await capture('phase-content-'+install.theme)
        // Disable only selectors inside this package, keeping the host's own Global Styles in place.
        const changed=await js(`(()=>{
          const undo=[];const scan=rules=>{for(const r of rules){
            if(r.selectorText?.includes('.ab-content-alphabeta-')){undo.push([r,r.selectorText]);r.selectorText=':not(*)'}
            else if(r.cssRules)scan(r.cssRules)
          }};
          for(const sheet of document.styleSheets){try{scan(sheet.cssRules)}catch{}}
          window.restoreKitRules=()=>undo.forEach(([r,s])=>r.selectorText=s);return undo.length
        })()`)
        const disabled=await inspectHost();await js('window.restoreKitRules()')
        stats.isolation={rules:changed,hostChromeUnchanged:JSON.stringify(measured.host)===JSON.stringify(disabled.host),content:measured.content,host:measured.host}
        await result(phase+'-'+install.theme,{stats,activeTheme:install.theme,complete:false})
        await js("(()=>{const f=document.querySelector('form.wpforms-form');for(const [name,val] of [['wpforms[fields][0]','Veicolo di prova'],['wpforms[fields][1]','Richiesta locale di collaudo']]){const i=f.elements.namedItem(name);i.value=val;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))}f.querySelector('button[type=submit]').click()})()")
        try{await wait("!!document.querySelector('[class*=wpforms-confirmation-container]')")}
        catch(error){
          const formState=await js("(()=>{const f=document.querySelector('form.wpforms-form');return {errors:[...document.querySelectorAll('.wpforms-error,.wpforms-error-container,.wpforms-error-alert')].map(e=>e.textContent.trim().slice(0,200)),invalid:[...(f?.querySelectorAll(':invalid')||[])].map(n=>n.name),submit:f?.querySelector('button[type=submit]')?.disabled,heading:getComputedStyle(document.querySelector('#home-hero h1')).fontFamily}})()")
          throw Error(error.message+' '+JSON.stringify(formState))
        }
        stats.confirmation=await js("document.querySelector('[class*=wpforms-confirmation-container]').textContent.trim()")
        stats.consent='denied, reopened and denied';await capture('phase-providers-'+install.theme)
        await goto(wp+'/?page_id=2',"!!document.querySelector('h1')")
        stats.unrelatedFont=await js("getComputedStyle(document.querySelector('h1')).fontFamily")
        assert.equal(await js("!!document.querySelector('[class*=ab-content-alphabeta]')"),false)
        assert.match(stats.frontendFont.family,/Georgia/)
        assert.equal(stats.frontendFont.size,'56px')
        stats.editorMatchesFrontend=JSON.stringify(stats.editorFont)===JSON.stringify(stats.frontendFont)
        await result(phase+'-'+install.theme,{stats,activeTheme:install.theme,settingsPreserved:install.settingsPreserved,repeatImport:install.retry})
        assert.ok(stats.isolation.rules>0 && stats.isolation.hostChromeUnchanged)
        await goto(html,"!!document.querySelector('#home-hero h1')")
        const expected=await js(`['#home-hero','#home-hero h1','#home-services h2','#home-services li h3'].map(q=>{
          const s=getComputedStyle(document.querySelector(q));return [s.fontFamily,s.fontSize,s.fontWeight,s.color,s.padding,s.margin,s.gap]
        })`)
        const normalizedFamily=v=>v.replace(/alphabeta-[0-9a-f]{12}-/g,'').replace(/["']/g,'')
        const names=['family','size','weight','color','padding','margin','gap']
        stats.contentDifferences=expected.flatMap((row,i)=>row.flatMap((v,j)=>{
          const actual=stats.isolation.content[i][j+2];return normalizedFamily(actual)===normalizedFamily(v)?[]:[{probe:i,property:names[j],expected:v,actual}]
        }))
        await result(phase+'-'+install.theme,{stats,activeTheme:install.theme,settingsPreserved:install.settingsPreserved,repeatImport:install.retry})
        assert.deepEqual(stats.contentDifferences,[])
        assert.deepEqual(stats.editorFont,stats.frontendFont)
      }
      await result(phase==='phase-providers'?phase+'-'+install.theme:phase,{stats,activeTheme:install.theme,settingsPreserved:install.settingsPreserved,repeatImport:install.retry});return
    }
    for(const [format,url] of [['html',html],['wordpress',wp+'/?page_id='+install.id+'&preview=true']]){
      await goto(url,"!!document.querySelector('#home-hero h1')")
      await js("(()=>{const lang=document.querySelector('.ab-language select');if(lang){lang.value='it';lang.dispatchEvent(new Event('change'))}document.querySelector('.ab-consent:not([hidden]) button')?.click()})()")
      for(const width of [1440,768,390]){
        await dims(width);await still()
        const m=await js("(()=>{const h=document.querySelector('#home-hero'),heading=h.querySelector('h1'),s=getComputedStyle(heading),cta=h.querySelector('.ab-cta,.ab-hero-actions .wp-block-button__link');return {heading:heading.textContent,font:s.fontFamily,weight:s.fontWeight,size:s.fontSize,line:s.lineHeight,tracking:s.letterSpacing,padding:getComputedStyle(h).paddingTop,icon:getComputedStyle(cta,'::before').maskImage.includes('data:image'),overflow:document.documentElement.scrollWidth>innerWidth,brand:getComputedStyle(h).getPropertyValue('--ab-accent-500').trim()}})()")
        results.push({format,width,...m,geometry:await js('('+pageGeometry+')(document)')})
        if(process.env.QA_FULL_EXPORT==="1"){
          const checks=await js(`(()=>{
            const hero=document.querySelector('#home-hero'),s=getComputedStyle(hero)
            const media=['#home-gallery','.kit-promotion','.kit-final-cta'].map(selector=>document.querySelector(selector+' video'))
            return {margin:s.marginRight,padding:s.paddingLeft,gap:getComputedStyle(hero.querySelector('.ab-hero-actions')).gap,media:media.map(v=>v?.currentSrc||v?.src),serviceCards:document.querySelectorAll('#home-services [data-item-id],#home-services .ab-service-query li').length,sections:[...document.querySelectorAll(':is(main,.wp-block-post-content) .ab-site-section')].map(el=>{const p=el.querySelector('p,h2,h1,a');return p?getComputedStyle(p).fontFamily:null})}
          })()`)
          assert.deepEqual([checks.margin,checks.padding,checks.gap],width===390?['4px','8px','8px']:['8px','24px','16px'])
          assert.ok(checks.media.every(Boolean),JSON.stringify(checks.media))
          assert.ok(checks.serviceCards>=2,format+' service cards '+checks.serviceCards)
          assert.ok(checks.sections.length>=15&&checks.sections.every(font=>font?.includes('Georgia')),JSON.stringify({format,fonts:checks.sections}))
          if(width===1440){
            for(const selector of ['#home-gallery video','.kit-promotion video','.kit-final-cta video']){
              await js("(()=>{const v=document.querySelector("+JSON.stringify(selector)+");v.muted=true;return v.play().then(()=>true)})()")
              await wait("document.querySelector("+JSON.stringify(selector)+").currentTime>0")
              await js("document.querySelector("+JSON.stringify(selector)+").pause()")
            }
          }
          delivery.push({format,width,...checks})
        }
        assert.equal(m.heading,'Prova dal vivo');assert.ok(m.font.includes('Georgia')&&m.weight==='700'&&m.icon&&!m.overflow,JSON.stringify(m))
        assert.equal(m.padding,width===390?'8px':'32px')
        if(width===1440){
          const samples=await js(`(()=>{
            const section=document.querySelector('#home-services').closest('.ab-design'),probe=document.createElement('span'),ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
            probe.className='design-serviceHover-fill tone-picker';section.append(probe)
            const rgb=c=>{ctx.fillStyle=c;ctx.fillRect(0,0,1,1);return [...ctx.getImageData(0,0,1,1).data].slice(0,3)}
            const rows=[]
            for(const accent of ['#18417e','#767676','#ffee25']){
              probe.style.setProperty('--color-accent',accent)
              for(let level=0;level<=900;level+=100){
                probe.style.setProperty('--service-pigment','var(--ab-accent-'+level+')')
                probe.style.backgroundColor='var(--service-fill)';probe.style.color='var(--service-ink)'
                const st=getComputedStyle(probe);rows.push({accent,level,bg:rgb(st.backgroundColor),ink:rgb(st.color)})
              }
            }
            probe.remove();return rows
          })()`)
          for(const {accent,level,bg,ink} of samples){
            const a=accent.slice(1).match(/../g).map(v=>parseInt(v,16)),w=level===0?.05:level<=500?level/500:(1000-level)/500
            const expected=a.map(v=>Math.round(w*v+(level<500?255:0)*(1-w)))
            assert.ok(expected.every((v,i)=>Math.abs(v-bg[i])<=1),JSON.stringify({format,level,bg,expected}))
            const y=bg.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0)
            const white=ink[0]===255
            assert.ok(ink.every(v=>v===(white?255:0))&&(white?1.05/(y+.05):(y+.05)/.05)>=4.5)
          }
          shades.push({format,measurements:samples.length})
          if(process.env.QA_FULL_EXPORT==="1"){
            const illustrations=await js(`(()=>{
              const cases=[['#home-services','.ab-service-query li','::before'],['#home-kit-proof','.kit-item','::before'],['#home-benefits','.ab-benefit-reasons li','::before'],['#home-process','.kit-number','::before'],['#home-faq','summary','::after']]
              return cases.map(([root,part,pseudo])=>{
                const section=document.querySelector(root).closest('.ab-design'),el=section.querySelector(part),saved=section.className
                const state=key=>{section.className=saved.split(' ').filter(c=>!c.startsWith('design-detailIcon-')).join(' ')+' design-detailIcon-'+key;return getComputedStyle(el,pseudo)}
                const a=state('wrench').maskImage,b=state('tire').maskImage,hidden=state('none').display==='none'
                section.className=saved
                return {section:root,swap:a!==b&&a.includes('data:image')&&b.includes('data:image'),hidden}
              })
            })()`)
            assert.ok(illustrations.every(i=>i.swap&&i.hidden),JSON.stringify(illustrations))
            iconChecks.push({format,illustrations})
          }
        }
        await capture('phase-one-'+format+'-'+width)
      }
    }
    await result(phase,{stats,results,shades,delivery,iconChecks,wordpress:install.version})
    assert.deepEqual(stats.invalid,[]);return
  }
  if(phase==='phase-design'){
    const id=(await readFile(state+'/phase-project','utf8')).trim()
    await editor(id);await js("modePicker.value='advanced';modePicker.dispatchEvent(new Event('change'));select('home-hero',true)")
    const view="document.querySelector('#canvas').contentDocument",hero=view+".querySelector('#home-hero')"
    const kinds=await js("blocks().filter(b=>!b.hidden).map(b=>b.id)")
    for(const id of kinds){
      await js("select("+JSON.stringify(id)+")")
      assert.ok(await js("['Section font','Text size','Text weight','Line height','Letter spacing','Padding top','Padding bottom','Padding left','Padding right','Margin','Element gap','Mobile · Padding top'].every(label=>[...document.querySelectorAll('[data-field]')].some(n=>n.dataset.field===label))"),id)
    }
    await js("select('home-hero',true)")
    for(const field of [['Section font','serif'],['Text size','20'],['Line height','1.5'],['Letter spacing','wide'],['Padding top','32'],['Mobile · Padding top','8']])await set(...field)
    let layoutCount=0
    for(const mode of await js("layoutOptions(block()).map(v=>v.id)")){
      await js("change(...layoutOptions(block()).find(o=>o.id==="+JSON.stringify(mode)+").ops)")
      await set('Above the headline','eyebrow');await set('eyebrowStyle','outline');await set('Heading weight','bold');await set('Divider below section','full')
      const computed=await js("(()=>{const h="+hero+",w=h.closest('.ab-site-section');return [getComputedStyle(h.querySelector('h1')).fontWeight,getComputedStyle(h.querySelector('.ab-kicker')).borderTopWidth,getComputedStyle(w,'::after').height,getComputedStyle(h).paddingTop]})()")
      assert.ok(computed[0]==='700'&&parseFloat(computed[1])>0&&parseFloat(computed[2])>0&&computed[3]==='32px',JSON.stringify({mode,computed}));layoutCount++
    }
    await js("change(...layoutOptions(block()).find(o=>o.id==='marketing').ops)")
    await set('presentation','image');await set('Overlay color','navy');await set('Overlay opacity','75');await set('Gradient direction','left')
    await js("[...document.querySelectorAll('#inspector button')].find(b=>b.textContent.startsWith('Button icon ·')).click();document.querySelector('[data-icon-key=wrench]').click();queue.then(()=>true)")
    assert.ok(await js("getComputedStyle("+hero+".querySelector('a.ab-cta'),'::before').maskImage.includes('data:image')"))
    for(const [width,padding] of [[1440,'32px'],[768,'32px'],[390,'8px']]){
      await js("viewport="+width+";document.getElementById('canvasWidth').value="+width+";resize()");await still()
      assert.equal(await js("getComputedStyle("+hero+").paddingTop"),padding)
    }
    await press('save')
    await result(phase,{sectionControls:kinds.length,heroLayouts:layoutCount,paddingChecked:[1440,768,390],icon:'wrench'});return
  }
  if(phase==='phase-one'){
    assert.ok(state.endsWith('/phase-one/unified-qa'))
    const id=await js("fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Phase One verification',requestId:crypto.randomUUID(),prompt:'UI kit: Panorama; Name: Officina Lariana; City: Como; Services: freni, diagnosi; Goal: estimate'})}).then(r=>r.json()).then(d=>d.projectId)")
    await editor(id)
    await js("document.querySelector('[data-section=home-hero]').click()")
    const view="document.querySelector('#canvas').contentDocument"
    const hero=view+".querySelector('#home-hero')"
    await wait(view+".querySelector('[data-selected-section]')?.dataset.abSection==='home-hero'")
    await js("window.testCanvas="+view+";const titleInput=document.querySelector('#inspector [data-field=title]');titleInput.closest('details').open=true;titleInput.focus();titleInput.value='Prova dal vivo';titleInput.dispatchEvent(new Event('input'))")
    await wait(hero+".querySelector('h1').textContent==='Prova dal vivo'")
    assert.ok(await js("document.activeElement===titleInput&&testCanvas==="+view))
    await js("titleInput.blur()")
    await set('Hero buttons','none');assert.equal(await js(hero+".querySelectorAll('.ab-hero-actions a').length"),0)
    await set('Hero buttons','one');assert.equal(await js(hero+".querySelectorAll('.ab-hero-actions a').length"),1)
    await set('Hero buttons','two');await set('Second button style','white')
    assert.equal(await js("getComputedStyle("+hero+".querySelector('.ab-secondary')).backgroundColor"),'rgb(255, 255, 255)')
    await set('Heading weight','bold');await set('Divider below section','boxed')
    assert.ok(await js("getComputedStyle("+hero+".querySelector('h1')).fontWeight==='700'&&testCanvas==="+view))
    await js(`document.querySelector('[data-tab="Media Studio"]').click()`)
    const before=await js(hero+".querySelector('.ab-feature-art img').src")
    await js("document.querySelector('.photo-choices button[aria-pressed=false]').click();queue.then(()=>true)")
    assert.notEqual(await js(hero+".querySelector('.ab-feature-art img').src"),before)
    const sample=await readFile('automotive/src/assets/workshop-meter.mp4'),pad=Buffer.alloc(768*1024)
    pad.writeUInt32BE(pad.length);pad.write('free',4)
    const clip=path.resolve(state,'phase-one-video.mp4');await writeFile(clip,Buffer.concat([sample,pad]))
    const file=await call('Runtime.evaluate',{expression:"document.querySelector('#inspector input[accept*=webm]')"})
    await call('DOM.setFileInputFiles',{objectId:file.result.objectId,files:[clip]})
    await wait("block().content.presentation==='video'&&!!"+hero+".querySelector('video')")
    await js(hero+".querySelector('video').muted=true;"+hero+".querySelector('video').play().then(()=>true)")
    await wait(hero+".querySelector('video').currentTime>0")
    const existing=new Set((await call('Target.getTargets')).targetInfos.map(t=>t.targetId))
    const point=await js("(()=>{const r=document.getElementById('draftPreview').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()")
    for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,...point,button:'left',clickCount:1})
    const targets=await call('Target.getTargets',{}),tab=targets.targetInfos.find(t=>t.type==='page'&&!existing.has(t.targetId))
    assert.ok(tab,'draft preview tab')
    const {sessionId}=await call('Target.attachToTarget',{targetId:tab.targetId,flatten:true})
    let observed
    for(let i=0;i<45;i++){
      const state=await call('Runtime.evaluate',{expression:"({heading:document.querySelector('h1')?.textContent,title:document.title,frameBase:document.baseURI})",returnByValue:true},sessionId)
      observed=state.result.value;if(observed?.heading==='Prova dal vivo')break
      await new Promise(resolve=>setTimeout(resolve,100))
    }
    assert.equal(observed?.heading,'Prova dal vivo',JSON.stringify(observed));await call('Target.closeTarget',{targetId:tab.targetId})
    await js(view+".querySelector('[data-ab-section=home-services] h2').click()")
    await wait("selected==='home-services'&&"+view+".querySelector('[data-selected-section]')?.dataset.abSection==='home-services'")
    assert.ok(!await js("document.getElementById('inspector').innerText.includes('Section actions')"))
    await press('save');await editor(id)
    assert.equal(await js("draft.publishedRevision"),0)
    await writeFile(state+'/phase-project',id);await result(phase,{id,preview:true,liveTyping:true,canvasPreserved:true,photoChanged:true,videoBytes:sample.length+pad.length,heroButtons:[0,1,2],published:false});return
  }
  if(phase==='footer-fixture'||phase==='footer-live'){
    const live=phase==='footer-live'
    if(!live)assert.ok(state.endsWith('/footer-test/unified-qa'))
    const id=live?(await readFile(state+'/panorama-project','utf8')).trim():await js("fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Verifica piè di pagina',requestId:crypto.randomUUID(),prompt:'UI kit: Panorama; Name: Officina Lariana; City: Como; Legal name: Officina Lariana Srl; VAT: IT00000000000; Hours: Lun–ven 08:00–18:00 · Sab 08:00–12:00; Services: diagnosi, freni, carrozzeria; Goal: estimate'})}).then(r=>r.json()).then(d=>d.projectId)")
    await editor(id)
    const foot="document.querySelector('#canvas').contentDocument.querySelector('.kit-footer')"
    await wait("!!"+foot)
    assert.ok(await js(foot+".innerText.includes('Panorama')"))
    if(live){assert.ok(await js('!dirty()'));return}
    await js("select(draft.sharedSections.find(b=>b.type==='footer').id,true)")
    await set('legalName','Officina Lariana officina Srl');await press('save');await editor(id);await wait(foot+".innerText.includes('Officina Lariana officina Srl')")
    await press('publish');await writeFile(state+'/footer-project',id);return
  }
  if(phase==='footer-outputs'){
    assert.ok(state.endsWith('/footer-test/unified-qa'))
    const id=(await readFile(state+'/footer-project','utf8')).trim(),checks=[]
    const wp=process.env.WP_QA_URL,staticURL=process.env.STATIC_QA_URL
    const inspect=async url=>js("fetch("+JSON.stringify(url)+").then(async r=>({status:r.status,body:await r.text()}))")
    for(const [format,base] of [['hosted',config.SiteOrigin+'/s/'+id+'/'],['html',staticURL],['wordpress',wp+'/']]){
      await goto(base,"!!document.querySelector('.kit-footer')")
      const foot="document.querySelector('.kit-footer')"
      await wait(foot+".innerText.includes('Panorama')")
      assert.ok(await js(foot+".innerText.includes('IT00000000000') && "+foot+".innerText.includes('08:00')"))
      const pref=foot+".querySelector('.kit-footer-base button')"
      await wait("!!"+pref)
      await js(pref+".click()")
      const panel="document.querySelector('.ab-consent:not([hidden]),[role=dialog]')"
      await wait("!!"+panel);await js(panel+".querySelector('button').click()")
      const links=await js("[..."+foot+".querySelectorAll('a[href]')].map(a=>({title:a.textContent.trim(),url:a.href}))")
      for(const a of links.filter(a=>/^https?:/.test(a.url)))assert.equal((await inspect(a.url)).status,200,a.url)
      const directory=links.find(a=>a.title==='Mappa del sito');assert.ok(directory)
      if(format==='wordpress')assert.equal(await js("document.querySelector('meta[name=generator]').content"),'WordPress 6.6')
      const policyCount=format==='wordpress'?links.filter(a=>/^(Privacy|Cookie|Note legali|Legal notice)$/i.test(a.title)).length:links.filter(a=>/\/(privacy|cookies|terms)\.html$/.test(new URL(a.url).pathname)).length
      assert.equal(policyCount,format==='wordpress'?0:3)
      for(const width of [1440,768,390]){
        await dims(width);await js(foot+".scrollIntoView({block:'end',behavior:'instant'})");await still()
        assert.ok(await js("document.documentElement.scrollWidth<=innerWidth"))
        await capture('footer-'+format+'-'+width)
      }
      await goto(directory.url,"document.querySelector('main h1')?.textContent==='Mappa del sito'")
      assert.ok(await js("document.querySelectorAll('main a').length>=6"))
      if(format!=='wordpress'){
        const xml=await inspect(base+'sitemap.xml');assert.ok(xml.status===200&&xml.body.includes('sitemap.html')&&!xml.body.includes('privacy.html'))
        assert.ok((await inspect(base+'robots.txt')).body.includes('Sitemap:'))
      }
      const missing=await inspect(format==='wordpress'?base+'?page_id=999999':base+'absent/nested')
      assert.equal(missing.status,404)
      assert.ok(missing.body.includes('Pagina non trovata'),format)
      checks.push({format,links:links.length,policyCount,widths:[1440,768,390]})
    }
    const fixture=state+'/'+(process.env.WP_QA_DIR||'exports'),password=await readFile(fixture+'/login.txt','utf8')
    await goto(wp+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js("document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value="+JSON.stringify(password)+";document.querySelector('#loginform').requestSubmit()");await wait("!!document.querySelector('#wpadminbar')")
    const install=JSON.parse(await readFile(fixture+'/result.json','utf8'))
    await goto(wp+'/wp-admin/post.php?post='+install.id+'&action=edit',"!!window.wp?.apiFetch")
    const published=await js("wp.apiFetch({path:'/wp/v2/pages?status=draft&slug=privacy'}).then(([page])=>wp.apiFetch({path:'/wp/v2/pages/'+page.id,method:'POST',data:{status:'publish'}})).then(p=>p.status)")
    assert.equal(published,'publish')
    await goto(wp+'/',"document.querySelector('.kit-footer-base')?.innerText.includes('Privacy')")
    const privacy=await js("[...document.querySelectorAll('.kit-footer-base a')].find(a=>a.textContent==='Privacy').href")
    assert.equal((await inspect(privacy)).status,200)
    await result(phase,{checks,wordpress:install.version,publishedPolicyVisible:true});return
  }
  if(phase==='section-patterns'||phase==='patterns-live'){
    const live=phase==='patterns-live'
    if(!live)assert.ok(state.endsWith('/pattern-test/unified-qa'))
    const id=live?(await readFile(state+'/panorama-project','utf8')).trim():await js("fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Officina Lombardia · section verification',requestId:crypto.randomUUID(),prompt:'UI kit: Panorama; Name: Officina Lombardia; Services: carrozzeria, diagnosi, freni; Goal: estimate'})}).then(r=>r.json()).then(d=>d.projectId)")
    await editor(id)
    const choose=key=>js("select(currentPage().sections.find(b=>sectionKey(b)==="+JSON.stringify(key)+").id,true)")
    const canvas="document.querySelector('#canvas').contentDocument"
    await wait(canvas+".querySelectorAll('.kit-promotion .kit-item').length===3")
    await choose('gallery');await js("document.querySelector('[data-tab=\"Media Studio\"]').click()")
    const input="document.querySelector('#inspector input[accept=\"video/mp4,video/webm\"]')"
    assert.ok(await js("!!"+input))
    if(live){assert.ok(await js('!dirty()'));return}
    for(const file of [path.resolve('automotive/src/assets/workshop-meter.mp4'),state+'/clip.webm']){
      const count=await js("block().media.length")
      const {result}=await call('Runtime.evaluate',{expression:input})
      await call('DOM.setFileInputFiles',{objectId:result.objectId,files:[file]})
      await wait("block().media.length==="+(count+1))
    }
    await choose('reviews');await set('Client name','Elena R.');await set('Stars','4')
    await js("document.querySelector('#inspector .photo-choices button').click();queue.then(()=>true)")
    await wait("!!block().cards[0].image")
    await choose('promotion');await set('Number of buttons','1');await set('Display price','€59')
    await press('save');await editor(id);await choose('gallery')
    assert.equal(await js("block().media.filter(m=>m.kind==='video').length"),2)
    await press('publish');await writeFile(state+'/patterns-project',id);return
  }
  if(phase==='patterns-outputs'){
    assert.ok(state.endsWith('/pattern-test/unified-qa'))
    const id=(await readFile(state+'/patterns-project','utf8')).trim(),wp=process.env.WP_QA_URL||'http://127.0.0.1:9946',staticURL=process.env.STATIC_QA_URL||'http://127.0.0.1:9947/',checks=[]
    for(const [format,url] of [['hosted',config.SiteOrigin+'/s/'+id+'/'],['html',staticURL],['wordpress',wp+'/']]){
      await dims(1440);await goto(url,"!!document.querySelector('.kit-promotion .kit-item')")
      await js("const lang=document.querySelector('.ab-language select');if(lang){lang.value='it';lang.dispatchEvent(new Event('change'))}")
      await wait("document.querySelectorAll('.ab-photos video,[data-section=gallery] video').length===2")
      for(const i of [0,1]){
        const v="document.querySelectorAll('.ab-photos video,[data-section=gallery] video')["+i+"]"
        await js(v+".muted=true;"+v+".scrollIntoView();"+v+".play().then(()=>true)")
        await wait(v+".currentTime>0");await js(v+".pause()")
      }
      await js("document.querySelector('.ab-consent:not([hidden]) button,[role=dialog] button')?.click()")
      for(const width of [1440,768,390]){
        await dims(width);await still()
        const metrics=await js('('+function(){
          const one=q=>document.querySelector(q),all=q=>[...document.querySelectorAll(q)]
          const promo=one('.kit-promotion'),items=[...promo.querySelectorAll('.kit-item')]
          return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,threeAcross:items.every(p=>p.offsetTop===items[0].offsetTop&&Math.abs(p.getBoundingClientRect().top-items[0].getBoundingClientRect().top)<1),count:items.length,prices:items.map(p=>p.querySelector('.kit-price').innerText),buttons:items.map(p=>p.querySelectorAll('a').length),reviews:all('.kit-reviewer').length,stars:one('.kit-stars')?.innerText,avatar:!!one('.kit-reviewer img'),initials:!!one('.kit-initials'),steps:all('.kit-process .kit-number').length,proof:all('.kit-proof h3').length,concerns:all('.kit-concerns h3').length,faq:all('.kit-faq details').length,final:all('.kit-final-cta a').length}
        }.toString()+')()')
        assert.ok(!metrics.overflow&&metrics.count===3&&metrics.threeAcross===(width===1440)&&metrics.prices[0]==='€59'&&metrics.buttons[0]===1&&metrics.reviews===3&&metrics.stars==='★★★★☆'&&metrics.avatar&&metrics.initials&&metrics.steps&&metrics.proof===3&&metrics.concerns&&metrics.faq&&metrics.final,JSON.stringify({format,metrics}))
        checks.push({format,...metrics})
        await js("document.querySelector('.kit-final-cta').scrollIntoView({behavior:'instant'})")
        await wait("document.querySelector('.kit-final-cta>figure img')?.naturalWidth>0")
        if(width!==768){for(const target of format==='html'&&width===1440?['process','proof','reviews','concerns','faq','area','promotion','final-cta']:width===390&&format==='wordpress'?['promotion','area']:['promotion']){
          await js("document.querySelector('.kit-"+target+"').scrollIntoView({block:'start',behavior:'instant'})");await still();await capture('kit-'+target+'-'+format+'-'+width)
        }}
      }
      await js("document.querySelector('.kit-faq summary').click()");assert.ok(await js("!!document.querySelector('.kit-faq details[open]')"))
      await js("const form=document.querySelector('.kit-area form');form.elements.vehicle.value='Auto di esempio';form.elements.service.value='Freni';form.elements.description.value='Controllo in frenata';form.requestSubmit()")
      await wait("document.querySelector('.kit-area [role=status]').textContent.includes('Scheda salvata')")
    }
    const fixture=state+'/'+(process.env.WP_QA_DIR||'exports'),install=JSON.parse(await readFile(fixture+'/result.json','utf8')),password=await readFile(fixture+'/login.txt','utf8')
    await dims(1440);await goto(wp+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js("document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value="+JSON.stringify(password)+";document.querySelector('#loginform').requestSubmit()");await wait("!!document.querySelector('#wpadminbar')")
    const editorUrl=wp+'/wp-admin/post.php?post='+install.id+'&action=edit',ready="window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0"
    await goto(editorUrl,ready)
    const flat="(function flat(bs){return bs.flatMap(b=>[b,...flat(b.innerBlocks)])})",blocks=flat+"(wp.data.select('core/block-editor').getBlocks())"
    const stats=await js("(()=>{const bs="+blocks+",roots=bs.filter(b=>b.attributes.className?.includes('kit-section')),nodes=roots.flatMap(b=>"+flat+"([b]));return {patterns:roots.length,invalid:nodes.filter(n=>!n.isValid).map(n=>[n.name,n.attributes]),videos:bs.filter(n=>n.name==='core/video').map(n=>n.isValid)}})()")
    assert.ok(stats.patterns>=8&&stats.videos.length>=2&&stats.videos.every(Boolean),JSON.stringify(stats));assert.deepEqual(stats.invalid,[])
    for(const [key,selector,value] of [['content',"b.attributes.className==='kit-price'",'€69'],['content',"b.attributes.className==='kit-source'",'Esempio locale'],['summary',"b.name==='core/details'",'Cosa portare in officina?']]){
      await js("wp.data.dispatch('core/block-editor').updateBlockAttributes("+blocks+".find(b=>"+selector+").clientId,{"+key+":"+JSON.stringify(value)+"})")
    }
    await js("wp.data.dispatch('core/editor').savePost().then(()=>true)")
    await goto(wp+'/',"document.querySelector('.kit-price')?.textContent==='€69'")
    assert.equal(await js("document.querySelector('.kit-source').textContent"),'Esempio locale')
    assert.ok(await js("[...document.querySelectorAll('summary')].some(el=>el.textContent==='Cosa portare in officina?')"))
    await result(phase,{checks,wordpress:install.version,stats,nativeEditsSaved:true,formatsPlayed:['mp4','webm']});return
  }
  if(phase==='about-layout'||phase==='about-live'){
    const live=phase==='about-live'
    if(!live)assert.ok(state.endsWith('/about-test/unified-qa'))
    const id=live?(await readFile(state+'/panorama-project','utf8')).trim():await js("fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'About layout QA',requestId:crypto.randomUUID(),prompt:'UI kit: Panorama; Name: Officina pilota Lombardia; Services: diagnosi, carrozzeria; Goal: estimate'})}).then(r=>r.json()).then(v=>v.projectId)")
    const selectAbout=()=>js("select(currentPage().sections.find(b=>b.purpose==='about-story').id,true)")
    await editor(id);await selectAbout()
    const canvas="document.querySelector('#canvas').contentDocument"
    await wait(canvas+".querySelector('.ab-about-profile h3')?.textContent===block().content.title")
    assert.ok(await js("!!document.querySelector('[data-field=\"Divider below section\"]')&&!!document.querySelector('[data-field=\"Website width\"]')&&!dirty()"))
    if(live)return
    const layout=async value=>{
      await press('changeLayout');await js("document.querySelector('[data-choice="+value+"]').click()")
      await wait("!document.querySelector('#applyChoice').disabled");await press('applyChoice')
      await wait("(block().style?.aboutMode||'default')==="+JSON.stringify(value))
    }
    await set('Website width','var(--ab-content)');await set('Highlight pill','Accettazione in officina')
    await set('Divider below section','boxed');await layout('gallery')
    await wait(canvas+".querySelector('.design-aboutMode-gallery .ab-about-photos')?.children.length>=3")
    await press('save');await editor(id);await selectAbout()
    assert.equal(await js("block().content.highlight+'|'+block().style.aboutMode+'|'+draft.theme['ab-site-width']"),'Accettazione in officina|gallery|var(--ab-content)')
    await dims(1600);await goto(origin+'/preview/'+id+'/',"!!document.querySelector('.design-aboutMode-gallery .ab-about-photos')")
    assert.ok(await js("document.querySelector('#root').getBoundingClientRect().width<innerWidth&&Math.abs(document.querySelector('.ab-workshop-benefits').offsetWidth-document.querySelector('#root').offsetWidth)<2"))
    await editor(id);await selectAbout()
    await layout('default');await set('Website width','100%')
    await js("select(currentPage().sections.find(b=>b.purpose==='benefit').id,true)")
    await set('Divider below section','full')
    await press('save');await press('publish');await writeFile(state+'/about-project',id);return
  }
  if(phase==='about-outputs'){
    assert.ok(state.endsWith('/about-test/unified-qa'))
    const id=(await readFile(state+'/about-project','utf8')).trim(),wp=process.env.WP_QA_URL||'http://127.0.0.1:9926',html=process.env.STATIC_QA_URL||'http://127.0.0.1:9927/',checks=[]
    for(const [format,url] of [['hosted',config.SiteOrigin+'/s/'+id+'/'],['html',html],['wordpress',wp+'/']]){
      for(const width of [1440,768,390]){
        await dims(width);await goto(url,"!!document.querySelector('.ab-about-profile h3')")
        await js("document.querySelector('.ab-about-profile').scrollIntoView({block:'start',behavior:'instant'})")
        await wait("document.querySelector('.ab-about-photos img').naturalWidth>0");await still()
        await js("const lang=document.querySelector('.ab-language select');if(lang){lang.value='it';lang.dispatchEvent(new Event('change'))} document.querySelector('.ab-consent:not([hidden]) button,[role=dialog] button')?.click()")
        const metrics=await js('('+function(){
          const about=document.querySelector('.ab-about-profile'),why=document.querySelector('.ab-workshop-benefits')
          const a=about.querySelector('.ab-about-photos').getBoundingClientRect(),story=about.querySelector('.ab-about-story'),b=story.getBoundingClientRect(),w=document.documentElement.clientWidth
          const divider=n=>getComputedStyle(n.closest('.ab-site-section'),'::after')
          const wrongEdges=[...document.querySelectorAll("main .ab-site-section>:first-child,.entry-content .ab-site-section>:first-child")].filter(el=>el.offsetWidth>0&&Math.abs(el.getBoundingClientRect().width-w)>1).map(el=>el.id||el.className)
          return {heading:getComputedStyle(about.querySelector('h2')).fontSize,button:getComputedStyle(story.querySelector('a')).backgroundColor,wrongEdges,width:w,why:why.getBoundingClientRect().width,about:about.getBoundingClientRect().width,stacked:a.bottom<=b.top+1,joined:Math.abs(a.right-b.left)<1,overflow:document.documentElement.scrollWidth>w,whyLine:parseFloat(divider(why).width),aboutLine:parseFloat(divider(about).width),height:divider(about).height,pill:story.querySelector('.ab-about-pill').innerText,cta:story.querySelector('a').getAttribute('href'),specialties:story.querySelectorAll('h4').length}
        }.toString()+')()')
        assert.ok(Math.abs(metrics.width-metrics.why)<1&&Math.abs(metrics.width-metrics.about)<1&&!metrics.overflow,JSON.stringify({format,width,metrics}))
        assert.deepEqual(metrics.wrongEdges,[],format+" "+width);assert.ok(width===390?metrics.stacked:metrics.joined);assert.ok(metrics.whyLine===metrics.width&&metrics.aboutLine<metrics.width&&metrics.height==='1px',JSON.stringify(metrics))
        assert.ok(metrics.cta&&metrics.specialties===2&&metrics.pill==='Accettazione in officina');checks.push({format,...metrics})
        if(format!=='hosted'){
          const ref=checks.find(c=>c.format==='hosted'&&c.width===metrics.width)
          assert.equal(metrics.heading,ref.heading);assert.equal(metrics.button,ref.button)
        }
        if(width!==768)await capture('about-'+format+'-'+width)
        if(width===1440&&format==='html'){
          await js("document.querySelector('.ab-workshop-benefits').scrollIntoView({block:'start'})")
          await capture('why-full-width')
        }
      }
    }
    await call('Network.enable');await call('Network.setBlockedURLs',{urls:['*.js','*.mjs']})
    await goto(html+'index.html',"!!document.querySelector('.ab-about-profile h3')")
    await js("document.querySelector('.ab-about-profile').scrollIntoView()")
    await wait("document.querySelector('.ab-about-photos img').naturalWidth>0")
    assert.ok(await js("document.querySelector('.ab-about-story a').getAttribute('href')==='./services.html'&&document.querySelector('.ab-about-profile h2').textContent==='Dentro l’officina'&&!document.querySelector('.ab-about-profile [data-about-field]')"))
    await call('Network.setBlockedURLs',{urls:[]})
    const fixture=state+'/'+(process.env.WP_QA_DIR||'exports'),install=JSON.parse(await readFile(fixture+'/result.json','utf8')),password=await readFile(fixture+'/login.txt','utf8')
    await dims(1440);await goto(wp+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js("document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value="+JSON.stringify(password)+";document.querySelector('#loginform').requestSubmit()");await wait("!!document.querySelector('#wpadminbar')")
    const editUrl=wp+'/wp-admin/post.php?post='+install.id+'&action=edit'
    const root="(function flat(bs){return bs.flatMap(b=>[b,...flat(b.innerBlocks)])})(wp.data.select('core/block-editor').getBlocks())"
    const ready="window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0"
    await goto(editUrl,ready)
    const owner=root+".find(b=>b.attributes.className?.includes('ab-purpose-about-story'))",tree=await js("(function flat(b){return [[b.name,b.isValid],...b.innerBlocks.flatMap(flat)]})("+owner+")")
    assert.ok(tree.every(([,v])=>v));for(const name of ['image','heading','paragraph','button'])assert.ok(tree.some(([n])=>n==='core/'+name))
    await js("wp.data.dispatch('core/block-editor').updateBlockAttributes("+root+".find(b=>b.attributes.className==='ab-about-pill').clientId,{content:'Visita il reparto'});wp.data.dispatch('core/block-editor').updateBlockAttributes("+owner+".clientId,{className:"+owner+".attributes.className+' design-aboutMode-gallery'});wp.data.dispatch('core/editor').savePost().then(()=>true)")
    await goto(wp+'/',"document.querySelector('.design-aboutMode-gallery .ab-about-pill')?.textContent==='Visita il reparto'")
    assert.ok(await js("getComputedStyle(document.querySelector('.ab-about-story')).display==='none'&&[...document.querySelectorAll('.ab-about-photos figure')].every(e=>e.offsetWidth>0)"))
    await js("document.querySelector('.ab-about-profile').scrollIntoView({block:'start'})");await capture('about-gallery-wordpress')
    await goto(editUrl,ready);assert.ok(await js(owner+".attributes.className.includes('design-aboutMode-gallery')"))
    await result(phase,{checks,wordpress:install.version,nativeBlocks:tree.length,galleryAndTextSaved:true});return
  }
  if(phase==='benefits'||phase==='benefits-live'){
    let id
    if(phase==='benefits-live')id=(await readFile(state+'/panorama-project','utf8')).trim()
    else{
      assert.ok(state.endsWith('/why-test/unified-qa'))
      id=await js(`fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Lombardia workshop QA',requestId:crypto.randomUUID(),prompt:'UI kit: Panorama; Name: Officina pilota; Services: diagnosi, carrozzeria, verniciatura, tagliando; Goal: estimate'})}).then(r=>r.json()).then(v=>v.projectId)`)
    }
    await editor(id);await js("select(currentPage().sections.find(b=>b.purpose==='benefit').id,true)")
    const section="document.querySelector('#canvas').contentDocument.querySelector('.ab-workshop-benefits')"
    await wait(`!!${section}?.querySelector('li')`)
    const action=label=>js(`[...document.querySelectorAll('#inspector button')].find(b=>b.textContent===${JSON.stringify(label)}).click();queue.then(()=>true)`)
    if(phase==='benefits-live'){
      assert.ok(await js("!dirty()&&!![...document.querySelectorAll('#inspector button')].find(b=>b.textContent==='Use Lombardia example')"))
      return
    }
    await action('Use Lombardia example')
    await wait(`${section}?.querySelector('.ab-kicker').textContent==='Officina in Lombardia'`)
    await action('Add reason');await wait("block().items.length===4")
    await press('undo');await wait("block().items.length===3")
    await set('Reason','La diagnosi ti aiuta a capire perché si è accesa una spia.')
    await js("document.querySelector('[data-tab=\"Media Studio\"]').click()")
    await set('Image description','Auto sollevata per il controllo del sottoscocca')
    await js("const replacement=[...document.querySelectorAll('#inspector .photo-choices button')].find(b=>b.getAttribute('aria-pressed')==='false');replacement.click();queue.then(()=>true)")
    await wait("block().media[0].asset!=='atelier-lift.jpg'");await press('undo');await wait("block().media[0].asset==='atelier-lift.jpg'")
    await press('save');await editor(id)
    await wait(`${section}?.querySelector('li').textContent.includes('spia')&&${section}?.querySelector('img').alt.includes('sottoscocca')`)
    await press('publish');await writeFile(state+'/benefits-project',id);return
  }
  if(phase==='benefits-outputs'){
    assert.ok(state.endsWith('/why-test/unified-qa'))
    const id=(await readFile(state+'/benefits-project','utf8')).trim(),wp='http://127.0.0.1:9896',checks=[]
    for(const [format,url] of [['hosted',config.SiteOrigin+'/s/'+id+'/'],['html','http://127.0.0.1:9897/'],['wordpress',wp+'/']]){
      for(const width of [1440,768,390]){
        await dims(width);await goto(url,"!!document.querySelector('.ab-workshop-benefits h2')")
        await js("document.querySelector('.ab-workshop-benefits').scrollIntoView({block:'start',behavior:'instant'})")
        await wait("document.querySelector('.ab-benefit-photo img').naturalWidth>0");await still()
        const m=await js(`(()=>{const s=document.querySelector('.ab-workshop-benefits'),p=s.querySelector('.ab-benefit-photo'),img=p.querySelector('img'),c=s.querySelector('.ab-benefit-copy'),a=p.getBoundingClientRect(),b=c.getBoundingClientRect(),i=img.getBoundingClientRect()
          return {covered:['width','height','top','left'].every(k=>Math.abs(i[k]-a[k])<=1)&&getComputedStyle(img).objectFit==='cover',
          sideBySide:Math.abs(a.right-b.left)<=1&&Math.abs(a.top-b.top)<=1&&Math.abs(a.height-b.height)<=1, stacked:a.bottom<=b.top+1&&Math.abs(a.left-b.left)<=1,
          overflow:document.documentElement.scrollWidth>innerWidth,order:[...c.children].map(e=>e.tagName),reasons:c.querySelectorAll('li').length,eyebrow:c.querySelector('.ab-kicker').textContent,alt:img.alt,check:getComputedStyle(c.querySelector('li'),'::before').borderLeftWidth}
        })()`)
        assert.ok(m.covered&&(width>640?m.sideBySide:m.stacked)&&!m.overflow,JSON.stringify({format,width,m}))
        assert.deepEqual(m.order,['P','H2','P','UL']);assert.equal(m.reasons,3);assert.equal(m.eyebrow,'Officina in Lombardia');assert.ok(m.alt.includes('sottoscocca'));assert.equal(m.check,'2px')
        checks.push({format,width,...m})
        if(width!==768)await capture('why-choose-'+format+'-'+width)
      }
    }
    const fixture=state+'/benefits-exports',install=JSON.parse(await readFile(fixture+'/result.json','utf8')),password=await readFile(fixture+'/login.txt','utf8')
    await dims(1440);await goto(wp+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(password)};document.querySelector('#loginform').requestSubmit()`);await wait("!!document.querySelector('#wpadminbar')")
    const editUrl=wp+'/wp-admin/post.php?post='+install.id+'&action=edit',root="(function flat(bs){return bs.flatMap(b=>[b,...flat(b.innerBlocks)])})(wp.data.select('core/block-editor').getBlocks()).find(b=>b.attributes.className?.includes('ab-workshop-benefits'))"
    await goto(editUrl,"window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0")
    const tree=await js(`(function flat(b){return [[b.name,b.isValid],...b.innerBlocks.flatMap(flat)]})(${root})`)
    for(const type of ['image','heading','paragraph','list','list-item'])assert.ok(tree.some(([n,v])=>n==='core/'+type&&v),JSON.stringify(tree))
    assert.ok(tree.every(([,v])=>v))
    const first=`(${root}).innerBlocks[1].innerBlocks.find(b=>b.name==='core/list').innerBlocks[0]`
    await js(`wp.data.dispatch('core/block-editor').updateBlockAttributes(${first}.clientId,{content:'Spiegazione della diagnosi prima del preventivo.'});wp.data.dispatch('core/editor').savePost().then(()=>true)`)
    await goto(wp+'/',"document.querySelector('.ab-benefit-reasons li')?.textContent==='Spiegazione della diagnosi prima del preventivo.'")
    await result(phase,{checks,wordpress:install.version,nativeListEditSaved:true});return
  }
  if(phase==='card-hover'||phase==='card-hover-live'){
    let id
    if(phase==='card-hover-live')id=(await readFile(state+'/panorama-project','utf8')).trim()
    else{
      assert.ok(state.endsWith('/hover-test/unified-qa'))
      id=await js(`fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Card contrast QA',requestId:crypto.randomUUID(),prompt:'UI kit: Panorama; Name: Officina Prova; City: Torino; Services: Diagnosi, Carrozzeria, Verniciatura, Tagliando; Goal: estimate'})}).then(r=>r.json()).then(v=>v.projectId)`)
    }
    await editor(id);await js("select('home-services',true)")
    assert.equal(await js("document.querySelector('[data-field=\"Card hover\"]').value"),'default')
    if(phase==='card-hover-live'){assert.ok(await js('!dirty()'));return}
    await set('Card illustration','icon');await set('Card hover','fill')
    await set('Accent palette','#9C4236')
    const shade=v=>js(`document.querySelector('input[name=serviceShade][value="${v}"]').click();queue.then(()=>true)`)
    assert.equal(await js("document.querySelectorAll('input[name=serviceShade]').length"),10)
    await shade('100');await shade('800');await press('undo')
    assert.equal(await js('block().style.serviceShade'),'100')
    await press('redo');await press('save');await editor(id);await js("select('home-services',true)")
    assert.equal(await js("document.querySelector('input[name=serviceShade]:checked').value"),'800')
    await press('publish');await writeFile(state+'/hover-project',id);return
  }
  if(phase==='card-hover-outputs'){
    assert.ok(state.endsWith('/hover-test/unified-qa'))
    const id=(await readFile(state+'/hover-project','utf8')).trim(),wp='http://127.0.0.1:9886',checks=[]
    const selector='#home-services :is([data-item-id],li.wp-block-post)'
    const inspect=()=>js(`(()=>{
      const card=document.querySelector('${selector}'),svg=card.querySelector('.ab-card-icon svg'),action=card.querySelector('.ab-service-action')
      const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
      const rgb=color=>{ctx.fillStyle=color;ctx.fillRect(0,0,1,1);return Array.from(ctx.getImageData(0,0,1,1).data).slice(0,3)}
      return {bg:rgb(getComputedStyle(card).backgroundColor),icon:rgb(svg?getComputedStyle(svg).color:getComputedStyle(card,'::before').backgroundColor),
        inks:[card.querySelector('h3 a,h3'),card.querySelector('p'),action.querySelector('a')||action].map(el=>rgb(getComputedStyle(el).color)).concat([rgb(getComputedStyle(action,'::after').color)])}
    })()`)
    const verify=(sample,bg)=>{
      assert.deepEqual(sample.bg,bg)
      const [r,g,b]=bg.map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4})
      const y=.2126*r+.7152*g+.0722*b,black=(y+.05)/.05,white=1.05/(y+.05),ink=black>=white?0:255
      for(const rgb of [sample.icon,...sample.inks])assert.deepEqual(rgb,[ink,ink,ink],JSON.stringify(sample))
      assert.ok(Math.max(black,white)>=4.5)
      return {foreground:ink,ratio:Number(Math.max(black,white).toFixed(2))}
    }
    for(const [format,url] of [['hosted',config.SiteOrigin+'/s/'+id+'/'],['html','http://127.0.0.1:9887/'],['wordpress',wp+'/']]){
      for(const width of [1440,768,390]){
        await dims(width);await goto(url,`!!document.querySelector('.design-serviceShade-800 ${selector}')`)
        const point=await js(`(()=>{const c=document.querySelector('${selector}');c.scrollIntoView({block:'center',behavior:'instant'});const b=c.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`)
        await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1});await still()
        const rest=await inspect()
        assert.deepEqual(rest.icon,[62,26,22])
        await call('Input.dispatchMouseEvent',{type:'mouseMoved',...point});await still()
        const mouse=verify(await inspect(),rest.icon)
        if(width===1440)await capture('card-hover-'+format)
        await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:1,y:1})
        await js(`const c=document.querySelector('${selector}');(c.matches('a')?c:c.querySelector('.wp-block-post-title a')).focus()`)
        verify(await inspect(),rest.icon)
        checks.push({format,width,...mouse})
      }
    }
    // Probe the shade ramp and WCAG crossover in the exported stylesheet.
    const scaleChecks=[]
    for(const accent of ['#9c4236','#757575','#767676','#ffee25','#18417e']){
      for(let level=0;level<=900;level+=100){
        await js(`(()=>{
          document.documentElement.style.setProperty('--wp--preset--color--accent','${accent}')
          const section=document.querySelector('#home-services').closest('.ab-design')
          for(const name of [...section.classList])if(name.startsWith('design-serviceShade-'))section.classList.remove(name)
          if(${level}!==500)section.classList.add('design-serviceShade-${level}')
        })()`)
        const brand=accent.slice(1).match(/../g).map(v=>parseInt(v,16)),weight=level===0?.05:level<=500?level/500:(1000-level)/500
        const expected=brand.map(v=>Math.round(v*weight+(level<500?255:0)*(1-weight)))
        const sample=await inspect()
        // Fractional sRGB channels can land on either side of a half-byte when rasterized.
        assert.ok(sample.bg.every((v,i)=>Math.abs(v-expected[i])<=1),JSON.stringify({accent,level,sample,expected}))
        scaleChecks.push(verify(sample,sample.bg).ratio)
      }
    }
    const fixture=state+'/hover-exports',install=JSON.parse(await readFile(fixture+'/result.json','utf8')),password=await readFile(fixture+'/login.txt','utf8')
    await dims(1440);await goto(wp+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(password)};document.querySelector('#loginform').requestSubmit()`)
    await wait("!!document.querySelector('#wpadminbar')")
    const editUrl=wp+'/wp-admin/post.php?post='+install.id+'&action=edit'
    const owner="(function flat(bs){return bs.flatMap(b=>[b,...flat(b.innerBlocks)])})(wp.data.select('core/block-editor').getBlocks()).find(b=>b.attributes.className?.includes('ab-owner-services'))"
    const nativeSelect=`label=>[...document.querySelectorAll('label')].filter(el=>el.textContent.trim()===label).map(el=>document.getElementById(el.htmlFor)).find(el=>el?.tagName==='SELECT')`
    async function openControls(){
      await goto(editUrl,"window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0")
      await js(`wp.data.dispatch('core/block-editor').selectBlock((${owner}).clientId)`)
      await wait(`!!(${nativeSelect})('Card hover')`)
    }
    await openControls()
    assert.equal(await js(`(${nativeSelect})('Card hover').value`),'fill')
    await js(`var el=(${nativeSelect})('Icon and hover shade');el.value='100';el.dispatchEvent(new Event('change',{bubbles:true}))`)
    await js("wp.data.dispatch('core/editor').savePost().then(()=>true)")
    await openControls();assert.equal(await js(`(${nativeSelect})('Icon and hover shade').value`),'100')
    await goto(wp+'/',`!!document.querySelector('.design-serviceShade-100 ${selector}')`)
    await js(`document.querySelector('${selector} .wp-block-post-title a').focus()`);const light=verify(await inspect(),[235,217,215])
    await capture('card-hover-wordpress-light')
    await openControls()
    await js(`var el=(${nativeSelect})('Card hover');el.value='default';el.dispatchEvent(new Event('change',{bubbles:true}))`)
    await js("wp.data.dispatch('core/editor').savePost().then(()=>true)")
    await goto(wp+'/',`!!document.querySelector('${selector}')&&!document.querySelector('.design-serviceHover-fill')`)
    await js(`document.querySelector('${selector} .wp-block-post-title a').focus()`);assert.notDeepEqual((await inspect()).bg,[235,217,215])
    await result(phase,{checks,light,scaleSamples:scaleChecks.length,lowestSampleRatio:Math.min(...scaleChecks),wordpress:install.version,nativeSaveReload:true,outlineRestored:true});return
  }
  if(phase==='service-icons'){
    assert.ok(state.endsWith('/auto-icon-test/unified-qa'))
    const id=await js(`fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Workshop icons QA',requestId:crypto.randomUUID(),prompt:'UI kit: Panorama; Name: Officina Prova; City: Torino; Services: Diagnosi, Carrozzeria, Verniciatura, Tagliando; Goal: estimate'})}).then(r=>r.json()).then(v=>v.projectId)`)
    await editor(id);await js("select('home-services',true)");await set('Card illustration','icon')
    const glyphs="Array.from($('canvas').contentDocument.querySelectorAll('#home-services [data-service-icon]'),s=>s.dataset.serviceIcon)"
    await wait(glyphs+".length>=4")
    const originals=await js(glyphs)
    assert.deepEqual([...originals].sort(),['gauge','hammer','paintbrush','wrench'])
    const open=()=>js("(()=>{const btn=document.querySelector('[data-icon-for]');btn.closest('details').open=true;btn.click()})()")
    const choose=key=>js(`document.querySelector('[data-icon-key="${key}"]').click();queue.then(()=>true)`)
    await open();assert.equal(await js("document.querySelectorAll('[data-icon-key]').length"),30)
    for(const width of [1440,768,390]){
      await dims(width);await still()
      assert.ok(await js("$('serviceIcons').getBoundingClientRect().width<=innerWidth&&$('iconChoices').scrollWidth<=$('iconChoices').clientWidth+1"))
      if(width!==768)await capture('automotive-icon-library-'+width)
    }
    await dims(1440)
    await js("$('iconSearch').value='batteria';$('iconSearch').dispatchEvent(new Event('input'))")
    assert.equal(await js("document.querySelector('[data-icon-key]').dataset.iconKey"),'carbattery')
    await choose('carbattery');await wait(glyphs+"[0]==='carbattery'")
    await press('undo');await wait(glyphs+"[0]==="+JSON.stringify(originals[0]))
    await press('redo');await wait(glyphs+"[0]==='carbattery'")
    await open();await choose('auto');await wait(glyphs+"[0]==="+JSON.stringify(originals[0]))
    await open();await choose('engine')
    await js("document.querySelector('[data-icon-for]').closest('details').querySelector('[aria-label=\"Move down\"]').click();queue.then(()=>true)")
    await wait(glyphs+"[1]==='engine'")
    await js("document.querySelector('[aria-label=\"New service\"]').value='adas';document.querySelector('[aria-label=\"Add service\"]').click();queue.then(()=>true)")
    await wait(glyphs+".includes('crosshair')")
    await js(`document.querySelector('[aria-label="New service"]').value='custom';document.querySelector('[aria-label="Add service"]').click()`)
    await wait("$('dialog').open")
    await js("$('answer').value='EV charging';$('dialog').querySelector('[value=ok]').click()")
    await wait(glyphs+".includes('chargingstation')")
    await press('save');await editor(id);await wait(glyphs+"[1]==='engine'")
    await press('publish');await writeFile(state+'/icon-project',id)
    await wait(glyphs+".includes('crosshair')")
    await result(phase,{id,icons:await js(glyphs),pickerWidths:[1440,768,390]});return
  }
  if(phase==='service-icon-outputs'){
    assert.ok(state.endsWith('/auto-icon-test/unified-qa'))
    const id=(await readFile(state+'/icon-project','utf8')).trim()
    const paths=JSON.parse(await readFile('platform/ui/sections.json','utf8')).automotiveIcons
    const expected=['gauge','engine','hammer','paintbrush','crosshair','chargingstation'],checks=[]
    const wp='http://127.0.0.1:9876',fixture=state+'/icon-exports-verified'
    for(const [format,url] of [['hosted',config.SiteOrigin+'/s/'+id+'/'],['html','http://127.0.0.1:9877/'],['wordpress',wp+'/']]){
      for(const width of [1440,768,390]){
        await dims(width);await goto(url,"!!document.querySelector('#home-services .ab-service-action')")
        const artwork=await js(`[...document.querySelector('#home-services').querySelectorAll('[data-item-id],.wp-block-post')].map(item=>{
          const svg=item.querySelector('[data-service-icon]')
          if(svg)return [svg.dataset.serviceIcon,svg.getBoundingClientRect().width,svg.firstElementChild.getAttribute('d')]
          const before=getComputedStyle(item,'::before'),encoded=before.maskImage.split('base64,')[1]?.split('"')[0]
          const doc=encoded&&new DOMParser().parseFromString(atob(encoded),'image/svg+xml')
          return [[...item.classList].find(c=>c.startsWith('ab-glyph-'))?.slice(9),before.display==='none'?0:parseFloat(before.width),doc?.querySelector('path')?.getAttribute('d')]
        })`)
        assert.deepEqual(artwork.map(item=>item[0]),expected)
        for(const [key,w,d] of artwork){assert.ok(w>=20);assert.equal(d,paths[key].path)}
        assert.ok(await js('document.documentElement.scrollWidth<=innerWidth'))
        if(width===1440){await js("document.querySelector('#home-services').scrollIntoView({behavior:'instant'})");await still();await capture('workshop-services-'+format)}
        checks.push({format,width})
      }
    }
    const install=JSON.parse(await readFile(fixture+'/result.json','utf8')),password=await readFile(fixture+'/login.txt','utf8')
    await dims(1440);await goto(wp+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(password)};document.querySelector('#loginform').requestSubmit()`)
    await wait("!!document.querySelector('#wpadminbar')")
    await goto(wp+'/',"!!document.querySelector('#home-services .ab-glyph-gauge')")
    const service=await js("document.querySelector('#home-services .ab-glyph-gauge .wp-block-post-title a').href")
    await goto(service,"!!document.querySelector('#wp-admin-bar-edit a')")
    const editUrl=await js("document.querySelector('#wp-admin-bar-edit a').href")
    await goto(editUrl,"!!document.querySelector('#ab-service-icon')&&window.wp?.data?.select('core/editor')?.getCurrentPost()?.id>0")
    await js("const el=document.querySelector('#ab-service-icon');el.value='seatbelt';el.dispatchEvent(new Event('change',{bubbles:true}));wp.data.dispatch('core/editor').savePost().then(()=>true)")
    await goto(wp+'/',"!!document.querySelector('#home-services .ab-glyph-seatbelt')")
    await goto(editUrl,"document.querySelector('#ab-service-icon')?.value==='seatbelt'")
    await result(phase,{checks,wordpress:install.version,wordpressServiceEdit:'seatbelt',matchedPaths:expected});return
  }
  if(phase==='service-icons-live'){
    await editor((await readFile(state+'/panorama-project','utf8')).trim())
    await js("select('home-services',true)")
    const revision=await js('saved.revision')
    await js("const card=document.querySelector('[data-icon-for]');card.closest('details').open=true;card.focus();card.click()")
    await wait("$('serviceIcons').open&&document.querySelectorAll('[data-icon-key]').length===30")
    await js("$('iconSearch').value='nonexistent';$('iconSearch').dispatchEvent(new Event('input'))")
    assert.ok(await js("$('iconChoices').textContent.includes('No matching icons')"))
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
    await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
    if(await js("$('serviceIcons').open")){
      await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
      await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
    }
    await wait("!$('serviceIcons').open&&document.activeElement.hasAttribute('data-icon-for')")
    assert.ok(await js("!dirty()&&saved.revision==="+revision))
    await result(phase,{revision,choices:29,readOnly:true});return
  }
  if(phase==='service-card-inspector'){
    await editor((await readFile(state+'/panorama-project','utf8')).trim())
    await js("select('home-services',true);document.querySelector('.service-card-settings').scrollIntoView({block:'nearest'})")
    assert.ok(await js("!dirty()&&document.querySelectorAll('.service-card-settings fieldset:has(:checked)').length===3"))
    await still();await capture('service-card-inspector');return
  }
  if(phase==='service-cards'){
    assert.ok(state.endsWith('/service-card-test/unified-qa'))
    const id=await js(`fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Service card QA',requestId:'service-cards-qa-01',prompt:'UI kit: Panorama; Name: Officina Test; City: Torino; Services: brakes, tires, oil changes, diagnostics, air conditioning, maintenance; Goal: estimate'})}).then(r=>r.json()).then(v=>v.projectId)`)
    await editor(id);await js("select('home-services',true)")
    assert.ok(await js("!advancedMode()&&document.querySelectorAll('.service-card-settings input:checked').length===3&&[...document.querySelectorAll('.service-card-settings label')].every(el=>el.checkVisibility())"))
    await set('Subtitle','Scegli un servizio per vedere tutti i dettagli.')
    await js("document.querySelector('[data-tab=Appearance]').click()");await set('Section heading alignment','center')
    await js("document.querySelector('[data-tab=Content]').click()")
    // Exercise native keyboard navigation and focus across an asynchronous inspector redraw.
    await set('Card corners','default')
    await js("document.querySelector('input[name=cards]:checked').focus()")
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39})
    await call('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowRight',code:'ArrowRight',windowsVirtualKeyCode:39})
    await wait("block().style.cards==='square'&&document.activeElement.matches('input[name=cards][value=square]:checked')")
    await press('undo');await wait("!block().style.cards")
    await press('redo');await wait("block().style.cards==='square'")
    for(const width of [900,390]){
      await dims(width);await js("if(innerWidth<=760)showPanel('settings')")
      const boxes=await js(`({panel:[$('settings').scrollWidth,$('settings').clientWidth],choices:[...document.querySelectorAll('.service-card-settings label')].map(l=>[l.textContent,l.offsetWidth,l.offsetHeight,l.scrollWidth,l.clientWidth])})`)
      assert.ok(boxes.panel[0]<=boxes.panel[1]&&boxes.choices.every(([,w,h,sw,cw])=>w>=24&&h>=40&&sw<=cw+1),JSON.stringify({width,boxes}))
    }
    await dims(1440)
    for(const [corner,px] of [['square',0],['soft',8],['round',20]]){
      await set('Card corners',corner)
      await wait(`frame.contentDocument?.querySelector('.design-cards-${corner} #home-services [data-item-id]') && parseFloat(getComputedStyle(frame.contentDocument.querySelector('#home-services [data-item-id]')).borderRadius)===${px}`)
    }
    for(const n of [1,2,3,4]){
      await set('Cards per row',String(n))
      await wait(`frame.contentDocument?.querySelector('.design-serviceColumns-${n} #home-services [data-part=items]') && getComputedStyle(frame.contentDocument.querySelector('#home-services [data-part=items]')).gridTemplateColumns.split(' ').length===${n}`)
    }
    for(const media of ['photo','icon']){
      const point=await js(`(()=>{const r=document.querySelector('input[name=cardMedia][value=${media}]');r.scrollIntoView({block:'nearest'});const b=r.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`)
      await call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...point})
      await call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...point})
      await js('queue.then(()=>true)')
      await wait(`frame.contentDocument?.querySelector('.design-cardMedia-${media} #home-services .ab-card-${media}')?.getBoundingClientRect().width>0`)
    }
    await press('save');await editor(id);await js("select('home-services',true)")
    assert.deepEqual(await js("[...document.querySelectorAll('.service-card-settings input:checked')].map(el=>el.value)"),['icon','round','4'])
    await press('publish');await writeFile(state+'/service-cards-project',id);await result(phase,{id,corners:3,columnChoices:4,media:['photo','icon']});return
  }
  if(phase==='inspector-controls'){
    assert.ok(state.endsWith('/service-card-test/unified-qa'))
    await editor((await readFile(state+'/service-cards-project','utf8')).trim())
    await js("select('home-services',true);modePicker.value='advanced';modePicker.dispatchEvent(new Event('change'));document.querySelector('[data-tab=Appearance]').click()")
    await set('Card title alignment','right');await set('Section heading alignment','center')
    await wait("frame.contentDocument?.querySelector('#home-services h3')&&getComputedStyle(frame.contentDocument.querySelector('#home-services h3')).textAlign==='right'&&getComputedStyle(frame.contentDocument.querySelector('.ab-service-intro')).textAlign==='center'")
    await js("document.querySelector('[data-tab=Content]').click()")
    for(const key of ['Cards per row','Card illustration','Card corners'])await set(key,'default')
    assert.ok(await js("!block().style.serviceColumns&&!block().style.cardMedia&&!block().style.cards"))
    await js("document.querySelector('#changeLayout').click()");await wait("!!document.querySelector('dialog[open]')");await press('cancelChoice')
    const count=await js('draft.data.services.length')
    await js(`document.querySelector('#inspector [aria-label="Add service"]').click();queue.then(()=>true)`)
    assert.equal(await js('draft.data.services.length'),count+1)
    await js(`document.querySelectorAll('#inspector [aria-label="Remove service"]').item(${count}).click();queue.then(()=>true)`)
    assert.equal(await js('draft.data.services.length'),count)
    await js("const first=document.querySelector('#inspector .property-group .property-group');first.open=true")
    await set('short','Revised service summary')
    assert.ok(await js("draft.data.services[0].short==='Revised service summary'&&document.querySelector('#inspector .property-group .property-group').open"))
    assert.ok(await js("[...document.querySelectorAll('#inspector .outline-icon path')].every(p=>p.getAttribute('d')&&p.getAttribute('d')!=='undefined')"))
    await js("if(document.documentElement.dataset.appearance!=='dark')document.querySelector('.night').click()")
    await dims(390);await js("showPanel('settings');document.querySelector('.service-card-settings').scrollIntoView({block:'center'})");await still()
    await capture('inspector-mobile-dark')
    await result(phase,{advanced:true,resetToRecipe:true,actions:true,accordionEdit:true});return
  }
  if(phase==='service-card-default'){
    assert.ok(state.endsWith('/service-card-test/unified-qa'))
    const id=await js(`fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Default photo cards QA',requestId:'default-service-cards-01',prompt:'UI kit: Panorama; Name: Officina Test; City: Torino; Services: brakes, tires, oil changes, diagnostics, air conditioning, maintenance; Goal: estimate'})}).then(r=>r.json()).then(v=>v.projectId)`)
    await editor(id);await js("select('home-services')");await set('Subtitle','Scegli un servizio per vedere tutti i dettagli.')
    await press('save');await press('publish');await writeFile(state+'/default-service-project',id);return
  }
  if(phase==='service-card-outputs'||phase==='service-card-default-outputs'){
    const photo=phase==='service-card-default-outputs',port=photo?9856:9846
    const id=(await readFile(state+(photo?'/default-service-project':'/service-cards-project'),'utf8')).trim(),wp='http://127.0.0.1:'+port,outputs=[]
    for(const [format,url] of [['hosted',config.SiteOrigin+'/s/'+id+'/'],['html','http://127.0.0.1:'+(port+1)+'/'],['wordpress',wp+'/']]){
      for(const [width,count] of [[1440,photo?3:4],[768,2],[390,1]]){
        await dims(width);await goto(url,"!!document.querySelector('#home-services .ab-service-action')");await still()
        const info=await js(`(()=>{const s=document.querySelector('#home-services'),grid=s.querySelector('[data-part=items],.wp-block-post-template'),card=grid.firstElementChild,
          icon=card.querySelector('.ab-card-icon svg'),iconStyle=icon?getComputedStyle(icon):getComputedStyle(card,'::before'),intro=s.querySelector('.ab-service-intro'),
          order=[intro.querySelector('.ab-kicker'),intro.querySelector('h2'),intro.querySelector('p:not(.ab-kicker)'),card].map(e=>e.getBoundingClientRect().top)
          const linksByRow=new Map()
          for(const item of grid.children){
            const at=item.getBoundingClientRect().top,y=item.querySelector('.ab-service-action').getBoundingClientRect().bottom
            if(!linksByRow.has(at))linksByRow.set(at,[]);linksByRow.get(at).push(y)
          }
          const aligned=[...linksByRow.values()].every(ys=>Math.max(...ys)-Math.min(...ys)<1)
          const link=card.matches('a')?card:card.querySelector('.ab-card-link')
          return {aligned,columns:getComputedStyle(grid).gridTemplateColumns.split(' ').length,inRow:[...grid.children].filter(c=>Math.abs(c.offsetTop-card.offsetTop)<1).length,
            corners:getComputedStyle(card).borderTopLeftRadius,items:grid.children.length,icon:iconStyle.display!=='none'&&parseFloat(iconStyle.width)>0&&(!!icon||iconStyle.maskImage.includes('url(')),
            photo:[...card.querySelectorAll('img')].some(e=>e.getClientRects().length>0),order,arrow:getComputedStyle(card.querySelector('.ab-service-action'),'::after').content,href:link.href,overflow:document.documentElement.scrollWidth-innerWidth}
        })()`)
        assert.ok(info.columns===count&&info.inRow===count&&info.items>4&&info.aligned&&info.icon===!photo&&info.photo===photo&&(photo||info.corners==='20px')&&info.overflow<=0&&info.order.every((v,i,a)=>!i||v>a[i-1])&&info.arrow!=='none',JSON.stringify({format,width,info}))
        await js("document.querySelector('#home-services').scrollIntoView({behavior:'instant'})");await still()
        if(width!==768)await capture('service-'+(photo?'photos':'cards')+'-'+format+'-'+width)
        await goto(info.href,"!!document.querySelector('h1')&&!document.querySelector('#home-services')")
        outputs.push({format,width,columns:info.columns,count:info.items,detail:await js("document.querySelector('h1').innerText")})
      }
    }
    if(photo){await result(phase,{outputs});return}
    const fixture=state+'/card-exports-final',install=JSON.parse(await readFile(fixture+'/result.json','utf8')),password=await readFile(fixture+'/login.txt','utf8')
    await dims(1440);await goto(wp+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(password)};document.querySelector('#loginform').requestSubmit()`)
    await wait("!!document.querySelector('#wpadminbar')")
    await goto(wp+'/wp-admin/post.php?post='+install.id+'&action=edit',"window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0")
    const owner=await js(`(function flat(bs){return bs.flatMap(b=>[b,...flat(b.innerBlocks)])})(wp.data.select('core/block-editor').getBlocks()).find(b=>b.attributes.className?.includes('ab-owner-services')).clientId`)
    await js(`wp.data.dispatch('core/block-editor').selectBlock('${owner}')`)
    const nativeSelect=`label=>[...document.querySelectorAll('label')].filter(el=>el.textContent.trim()===label).map(el=>document.getElementById(el.htmlFor)).find(el=>el?.tagName==='SELECT')`
    await wait(`!!(${nativeSelect})('Card illustration')`)
    for(const [key,value] of [['Cards per row','2'],['Card corners','square'],['Card illustration','photo']]){
      await js(`(()=>{const el=(${nativeSelect})(${JSON.stringify(key)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('change',{bubbles:true}))})()`)
    }
    const valid=await js(`(function flat(bs){return bs.flatMap(b=>[b,...flat(b.innerBlocks)])})([wp.data.select('core/block-editor').getBlock('${owner}')]).every(b=>b.isValid)`);assert.ok(valid)
    await js("wp.data.dispatch('core/editor').savePost().then(()=>true)")
    await goto(wp+'/',"!!document.querySelector('.design-cardMedia-photo #home-services')")
    assert.ok(await js(`(()=>{const card=document.querySelector('#home-services .wp-block-post'),img=card.querySelector('.wp-block-post-featured-image img');return img?.getBoundingClientRect().width>0&&getComputedStyle(card,'::before').display==='none'&&getComputedStyle(card.parentElement).gridTemplateColumns.split(' ').length===2&&parseFloat(getComputedStyle(card).borderRadius)===0})()`))
    await result(phase,{outputs,wordpress:install.version,nativeBlocksValid:valid,nativeEditSaved:true});return
  }
  if(phase==='partner-logo-preview-check'){
    const id=(await readFile(state+'/panorama-project','utf8')).trim()
    await editor(id);await js("select('home-kit-partner-logos',true)")
    const revision=await js('saved.revision')
    await js("document.querySelector('.partner-row button').click()")
    await js("$('logoLink').value='https://upload.wikimedia.org/wikipedia/commons/a/a9/Example.jpg';$('logoFetch').click()")
    await wait("!$('logoUse').disabled||!$('logoMessage').textContent.includes('Preparing')")
    assert.equal(await js("$('logoUse').disabled"),false,await js("$('logoMessage').textContent"))
    for(const test of ['byte','pixel']){
      await js(`(async()=>{let blob;if('${test}'==='pixel'){const c=document.createElement('canvas');c.width=4000;c.height=3200;blob=await new Promise(r=>c.toBlob(r))}else{blob=new Blob([new Uint8Array(8*1024*1024+1)])}
        const dt=new DataTransfer();dt.items.add(new File([blob],'sample.png',{type:'image/png'}));$('logoFile').files=dt.files;$('logoFile').dispatchEvent(new Event('change'))})()`)
      await wait("!$('logoMessage').textContent.includes('Preparing')")
      assert.ok(await js(`$('logoUse').disabled&&$('logoMessage').textContent.includes('${test==='byte'?'8 MiB':'12 megapixels'}')`))
    }
    await press('logoCancel');assert.ok(await js(`!dirty()&&saved.revision===${revision}`))
    await result(phase,{jpegPreview:true,byteLimit:true,pixelLimit:true,revision});return
  }
  if(phase==='partner-logo-import'){
    assert.ok(state.endsWith('/partner-logo-test/unified-qa'))
    const id=await js(`fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Partner logo QA',requestId:'logo-qa-'+crypto.randomUUID(),prompt:'UI kit: Panorama; Name: Garage QA; City: Torino; Services: freni; Brands: Go, Waldo, Spare; Goal: estimate'})}).then(r=>r.json()).then(v=>v.projectId)`)
    await editor(id)
    const section='home-kit-partner-logos',open=(name,action='Add')=>js(`document.querySelector('[aria-label="${action} logo for ${name}"]').click()`)
    const logos="draft.pages[0].sections.find(b=>b.type==='partner-logos').media"
    const fetchLink=async link=>{
      await js(`$('logoLink').value=${JSON.stringify(link)};$('logoLink').dispatchEvent(new Event('input'));$('logoFetch').click()`)
      await wait("!$('logoUse').disabled || $('logoMessage').textContent!=='Preparing preview…'")
    }
    const upload=async(which)=>{
      await js(`(async()=>{
        const c=document.createElement('canvas');c.width=1000;c.height=600
        const ctx=c.getContext('2d')
        if('${which}'==='solid'){ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)}
        ctx.fillStyle='#214896';ctx.beginPath();ctx.arc(500,300,220,0,2*Math.PI);ctx.fill()
        ctx.fillStyle='white';ctx.fillRect(450,260,100,80)
        const file='${which}'==='invalid'?new File(['not an image'],'logo.png',{type:'image/png'}):new File([await new Promise(r=>c.toBlob(r))],'logo.png',{type:'image/png'})
        const dt=new DataTransfer();dt.items.add(file);$('logoFile').files=dt.files;$('logoFile').dispatchEvent(new Event('change'))
      })()`)
      await wait("$('logoMessage').textContent!=='Preparing preview…'")
    }
    const pixels=()=>js(`(async()=>{const img=$('logoPreviews').firstElementChild;await img.decode();const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;const ctx=c.getContext('2d');ctx.drawImage(img,0,0);return [c.width,c.height,ctx.getImageData(0,0,1,1).data[3],...ctx.getImageData(c.width>>1,c.height>>1,1,1).data]})()`)
    await js(`select('${section}',true)`);await open('Go')
    await fetchLink('https://example.com/logo.png')
    assert.ok(await js("$('logoUse').disabled && $('logoMessage').textContent.includes('direct link')"))
    await fetchLink('https://raw.githubusercontent.com/github/explore/main/topics/go/go.png')
    assert.equal(await js("$('logoUse').disabled"),false,await js("$('logoMessage').textContent"))
    await press('logoUse');await wait(`${logos}.some(m=>m.partner==='Go')`)
    await open('Waldo');await upload('invalid')
    assert.ok(await js("$('logoUse').disabled && $('logoMessage').textContent.includes('valid still')"))
    await upload('transparent')
    assert.deepEqual((await pixels()).slice(2),[0,255,255,255,255])
    await upload('solid')
    assert.equal((await pixels())[2],255)
    await js("$('logoClean').click()");const sample=await pixels()
    assert.ok(sample[0]<=432&&sample[1]<=192);assert.deepEqual(sample.slice(2),[0,255,255,255,255])
    await capture('partner-logo-preview')
    await dims(390);assert.ok(await js("$('partnerLogo').getBoundingClientRect().right<=innerWidth&&$('partnerLogo').scrollWidth<=$('partnerLogo').clientWidth"));await capture('partner-logo-mobile')
    await dims(1440);await press('logoUse');await wait(`${logos}.some(m=>m.partner==='Waldo'&&m.original&&m.asset!==m.original)`)
    await press('save');await editor(id);await js(`select('${section}',true)`)
    await open('Waldo','Edit');assert.ok(await js("$('logoClean').checked"));await js("$('logoClean').click()")
    assert.equal((await pixels())[2],255);await press('logoUse')
    await wait(`!${logos}.find(m=>m.partner==='Waldo').original`);await press('undo')
    await js(`document.querySelector('[aria-label="Remove logo for Waldo"]').click();queue.then(()=>true)`)
    await wait("frame.contentDocument?.querySelector('.ab-logos p:last-child')&&[...frame.contentDocument.querySelectorAll('.ab-logos p')].some(p=>p.textContent==='Waldo')")
    await press('undo');await press('publish')
    await goto(config.SiteOrigin+'/s/'+id+'/',"!!document.querySelector('.ab-logos img[alt=Waldo]')")
    const check=await js(`(async()=>{const track=document.querySelector('.ab-logos'),imgs=[...track.querySelectorAll('img')];await Promise.all(imgs.map(i=>i.decode()));return [...track.children].map(e=>e.querySelector('img')?.alt||e.textContent)})()`)
    assert.deepEqual(check,['Go','Waldo','Spare'])
    await writeFile(state+'/logo-project',id);await result(phase,{check,sample});return
  }
  if(phase==='partner-logo-exports'){
    const fixture=state+'/logo-exports',wp='http://127.0.0.1:9826'
    const outputs=[]
    for(const [format,url] of [['html','http://127.0.0.1:9827/'],['wordpress',wp+'/']]){
      await goto(url,"!!document.querySelector('.ab-logos img[alt=Waldo]')")
      for(const width of [1440,768,390]){
        await dims(width)
        const check=await js(`(async()=>{const track=document.querySelector('.ab-logos'),logos=[...track.querySelectorAll('img')];await Promise.all(logos.map(img=>img.decode()))
          return {order:[...track.children].map(e=>e.querySelector('img')?.alt||e.textContent.trim()),local:logos.every(i=>new URL(i.src).origin===location.origin),fit:logos.every(i=>getComputedStyle(i).objectFit==='contain'),overflow:document.documentElement.scrollWidth>innerWidth}
        })()`)
        assert.deepEqual(check,{order:['Go','Waldo','Spare'],local:true,fit:true,overflow:false},format+' at '+width)
        outputs.push({format,width,...check})
      }
    }
    const cred=await readFile(fixture+'/login.txt','utf8'),install=JSON.parse(await readFile(fixture+'/result.json','utf8'))
    await dims(1440);await goto(wp+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(cred)};document.querySelector('#loginform').requestSubmit()`)
    await wait("!!document.querySelector('#wpadminbar')")
    await goto(wp+'/wp-admin/post.php?post='+install.id+'&action=edit',"window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0")
    const blocks=await js(`(function flat(bs){return bs.flatMap(b=>[b,...flat(b.innerBlocks)])})(wp.data.select('core/block-editor').getBlocks()).filter(b=>b.name==='core/image'&&['Go','Waldo'].includes(b.attributes.alt)).map(b=>[b.attributes.alt,b.isValid])`)
    assert.deepEqual(blocks,[['Go',true],['Waldo',true]])
    await result(phase,{outputs,wordpress:install.version,blocks});return
  }
  if(phase==='panorama-service-design'){
    const id=(await readFile(state+'/panorama-project','utf8')).trim()
    const appearance=()=>js("document.querySelector('[data-tab=Appearance]').click()")
    await editor(id);await js("select('home-kit-partner-logos',true)");await appearance()
    await set('Logo loop','off');await wait("frame.contentDocument?.querySelector('.design-logoLoop-off .ab-logos')&&!frame.contentDocument.querySelector('.ab-brand-belt')")
    await set('Logo loop','on');await set('Loop speed','fast');await set('Divider below logos','visible')
    await wait("!!frame.contentDocument?.querySelector('.design-logoDivider-visible .ab-brand-belt')")
    assert.equal(await js("getComputedStyle(frame.contentDocument.querySelector('.ab-brand-belt')).animationDuration"),'16s')
    assert.ok(await js("parseFloat(getComputedStyle(frame.contentDocument.querySelector('.ab-partner-logos')).borderBottomWidth)>0"))
    await js("select('home-services',true)");await set('Subtitle','Scegli il servizio per la tua auto.');await appearance()
    for(const [key,value] of [['Section heading alignment','center'],['Section title capitalization','sentence'],['Card title alignment','right'],['Card title capitalization','uppercase'],['Card link arrow','custom'],['Custom arrow','⇢']])await set(key,value)
    await wait("frame.contentDocument?.querySelector('.ab-custom-arrow')?.textContent==='⇢'")
    assert.deepEqual(await js("(()=>{const d=frame.contentDocument,s=d.querySelector('#home-services'),title=s.querySelector('h3'),mark=s.querySelector('.ab-custom-arrow');return [getComputedStyle(title).textAlign,getComputedStyle(title).textTransform,getComputedStyle(s.querySelector('.ab-service-intro')).textAlign,mark.getClientRects().length>0,s.querySelector('.ab-service-intro>p').textContent]})()"),['right','uppercase','center',true,'Scegli il servizio per la tua auto.'])
    await capture('panorama-services-inspector')
    await set('Card link arrow','none');await wait("!!frame.contentDocument?.querySelector('.design-serviceArrow-none .ab-service-action')")
    assert.equal(await js("getComputedStyle(frame.contentDocument.querySelector('.ab-service-action'),'::after').content"),'none')
    const checks=[]
    for(const [format,url] of [['hosted',origin.replace('app.','')+'/s/'+id+'/'],['html','http://127.0.0.1:9797/'],['wordpress','http://127.0.0.1:9796/']]){
      await goto(url,"!!document.querySelector('#home-services .ab-service-action')");await wait("!!document.querySelector('.ab-brand-belt')")
      for(const width of [1440,768,390]){
        await dims(width);await still()
        const info=await js(`(()=>{const q=s=>document.querySelector(s),logos=q('.ab-partner-logos'),services=q('#home-services'),action=services.querySelector('.ab-service-action'),title=services.querySelector('h3'),mark=action.querySelector('.ab-custom-arrow')
          const photo=services.querySelector('.ab-card-photo,.wp-block-post-featured-image'),image=photo.querySelector('img')
          return {imageGap:Math.abs(photo.getBoundingClientRect().height-image.getBoundingClientRect().height),overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,mask:getComputedStyle(q('.ab-brand-viewport')).maskImage,logos:getComputedStyle(logos).backgroundColor,services:getComputedStyle(services).backgroundColor,divider:getComputedStyle(logos).borderBottomWidth,
          button:!!logos.querySelector('button'),duration:getComputedStyle(q('.ab-brand-belt')).animationDuration,titleArrow:getComputedStyle(title,'::after').content,linkArrow:getComputedStyle(action,'::after').content,customVisible:!!mark.getClientRects().length,
          secondArrow:!!action.querySelector('svg')||(action.querySelector('a')&&getComputedStyle(action.querySelector('a'),'::after').content!=='none')}
        })()`)
        assert.ok(info.imageGap<2&&info.overflow<=0&&info.mask.includes('linear-gradient')&&info.logos!==info.services&&info.divider==='0px'&&!info.button&&info.duration==='30s'&&info.titleArrow==='none'&&info.linkArrow.includes('↗')&&!info.customVisible&&!info.secondArrow,JSON.stringify({format,width,info}))
        await js("document.querySelector('.ab-partner-logos').scrollIntoView({behavior:'instant'})");await still()
        if(width!==768)await capture('panorama-services-'+format+'-'+width)
        checks.push({format,width,...info})
      }
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
      assert.deepEqual(await js("['.ab-brand-belt','.ab-brand-viewport','.ab-brand-belt>[aria-hidden]'].map((s,i)=>getComputedStyle(document.querySelector(s))[['animationName','maskImage','display'][i]])"),['none','none','none'])
      await call('Emulation.setEmulatedMedia',{features:[]})
      const href=await js("document.querySelector('#home-services :is(a[data-item-id],.ab-card-link)').href")
      await goto(href,"!!document.querySelector('h1')&&!document.querySelector('#home-services')")
    }
    const qa=state+'/panorama-services',wp='http://127.0.0.1:9796'
    const install=JSON.parse(await readFile(qa+'/result.json','utf8')),password=await readFile(qa+'/login.txt','utf8')
    await dims(1440);await goto(wp+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(password)};document.querySelector('#loginform').requestSubmit()`)
    await wait("!!document.querySelector('#wpadminbar')")
    await goto(wp+'/wp-admin/post.php?post='+install.id+'&action=edit',"window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0")
    const invalid=await js("(function flat(bs){return bs.flatMap(b=>[b,...flat(b.innerBlocks)])})(wp.data.select('core/block-editor').getBlocks()).filter(b=>!b.isValid).map(b=>b.name)")
    assert.deepEqual(invalid,[])
    await result(phase,{checks,wordpress:install.version,invalidBlocks:invalid});return
  }
  if(phase==='panorama-navigation'){
    const id=(await readFile(state+'/panorama-project','utf8')).trim()
    await editor(id)
    const choose=(key,value)=>js(`document.querySelector('#inspector input[name="${key}"][value="${value}"]').click();queue.then(()=>true)`)
    await js("document.querySelector('#tree [data-type=header]').click();if(document.documentElement.dataset.appearance==='dark')document.querySelector('.night').click()")
    assert.ok(await js("!advancedMode()&&inspectorTab==='Content'&&[...document.querySelectorAll('.header-choice label')].every(l=>l.checkVisibility()&&l.getBoundingClientRect().bottom<=innerHeight)"))
    for(const [action,target] of [['Edit logo','brand-light'],['Menu links','site-navigation']]){
      await js(`document.querySelector('.header-shortcuts [aria-label="${action}"]').click()`)
      assert.ok(await js(`!$('theme').hidden&&$('${target}').open`))
      await press('propsTab')
    }
    await choose('brandPlacement','outside')
    await wait("!!frame.contentDocument?.querySelector('.design-brandPlacement-outside .ab-globe')")
    await press('undo');assert.ok(await js("document.querySelector('[name=brandPlacement][value=inside]').checked"))
    await press('redo')
    await js("document.querySelector('[data-tab=Appearance]').click()");await set('Menu pill color','white');await set('Header link capitalization','sentence');await choose('pillWidth','full')
    await wait("!!frame.contentDocument?.querySelector('.design-menuCase-sentence.design-brandPlacement-outside.design-pillWidth-full .ab-globe')")
    await choose('pillWidth','compact');await choose('brandPlacement','inside')
    await wait("!!frame.contentDocument?.querySelector('.design-menuFill-white .ab-wordmark')&&!frame.contentDocument.querySelector('.design-brandPlacement-outside,.design-pillWidth-full')")
    assert.equal(await js("getComputedStyle(frame.contentDocument.querySelector('.ab-wordmark span')).textShadow"),'none')
    await js("document.querySelector('[data-tab=Content]').click()")
    const city=await js("draft.data.shop.city")
    const clickCity=()=>js("document.querySelector('.header-city-toggle input').click();queue.then(()=>true)")
    assert.ok(city.trim())
    await clickCity()
    await wait("frame.contentDocument?.querySelector('.design-headerCity-hidden .ab-brand-city')?.getClientRects().length===0")
    assert.equal(await js("draft.data.shop.city"),city)
    await clickCity()
    await wait("frame.contentDocument?.querySelector('.ab-brand-city')?.getClientRects().length>0")
    await set('City (site-wide)','')
    await wait("frame.contentDocument?.querySelector('.ab-brand-name')?.getClientRects().length>0&&!frame.contentDocument.querySelector('.ab-brand-city')")
    await set('City (site-wide)',city)
    await wait("frame.contentDocument?.querySelector('.ab-brand-city')?.textContent==="+JSON.stringify(city.trim()))
    await capture('panorama-header-inside-inspector')
    await choose('brandPlacement','outside');await wait("!!frame.contentDocument?.querySelector('.design-brandPlacement-outside .ab-globe')")
    await capture('panorama-header-outside-inspector')
    await js("modePicker.value='advanced';modePicker.dispatchEvent(new Event('change'));document.querySelector('[data-tab=Layout]').click()")
    assert.ok(await js("document.querySelector('[name=brandPlacement]:checked').closest('label').checkVisibility()"))
    await dims(390);await js("document.querySelector('.mobile-nav [data-panel=outline]').click();document.querySelector('#tree [data-type=header]').click()")
    assert.ok(await js("document.body.dataset.panel==='settings'&&document.querySelector('.header-choice label').checkVisibility()&&$('settings').scrollWidth<=$('settings').clientWidth+1"))
    const checks=[]
    for(const [format,base] of [['hosted',origin.replace('app.','')+'/s/'+id+'/'],['html','http://127.0.0.1:9807/'],['wordpress','http://127.0.0.1:9806/']]){
      for(const width of [1440,1024,768,390,320]){
        await dims(width);await goto(base,"!!document.querySelector('.ab-menu-tools select')")
        await js("const sel=document.querySelector('.ab-menu-tools select');sel.value='it';sel.dispatchEvent(new Event('change'))")
        await still()
        for(const placement of ['inside','outside']){
          for(const size of ['compact','full']){
            const info=await js(`(()=>{
              const row=document.querySelector('.ab-menu-bar'),owner=row.closest('.ab-design'),cta=row.querySelector('.ab-menu-tools a'),globe=row.querySelector('.ab-globe'),brand=row.querySelector('.ab-brand,.ab-wordmark')
              owner.classList.add('design-menuFill-white');owner.classList.toggle('design-brandPlacement-outside',${placement==='outside'});owner.classList.toggle('design-pillWidth-full',${size==='full'});owner.classList.toggle('design-menuCase-sentence',${placement==='outside'})
              const nav=row.querySelector('nav'),link=nav.querySelector('a'),pill=${placement==='inside'}?nav.parentElement:nav.offsetWidth?nav:row.querySelector('button[aria-expanded]')
              const rect=e=>e.getBoundingClientRect(),r=rect(pill),a=rect(cta),g=rect(globe),b=rect(brand)
              const font=e=>['fontSize','fontWeight','fontFamily','letterSpacing','textTransform'].map(k=>getComputedStyle(e)[k])
              const city=brand.querySelector('.ab-brand-city'),name=brand.querySelector('.ab-brand-label>:last-child')
              const cityBox=rect(city),nameBox=rect(name)
              const cityAbove=cityBox.height>0&&nameBox.height>0&&cityBox.bottom<=nameBox.top+1&&parseFloat(getComputedStyle(city).fontSize)<parseFloat(getComputedStyle(name).fontSize)
              owner.classList.add('design-headerCity-hidden')
              const cityHidden=rect(city).height===0&&rect(name).height>0
              owner.classList.remove('design-headerCity-hidden')
              return {cityAbove,cityHidden,brandShadow:getComputedStyle(brand.querySelector('a,span')||brand).textShadow,link:font(link),cta:font(cta),first:getComputedStyle(cta,'::first-letter').textTransform,external:b.right<=r.left+1,
                center:(r.left+r.right-document.documentElement.clientWidth)/2,pill:r.width,height:r.height,ctaHeight:a.height,delta:g.left-r.right,globeGap:a.left-g.right,
                globeSize:getComputedStyle(globe).fontSize,fontLoaded:[...document.fonts].some(f=>f.family.includes('Material Symbols')&&f.status==='loaded'),overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth}
            })()`)
            const context=JSON.stringify({format,width,placement,size,info})
            assert.ok(info.cityAbove&&info.cityHidden,context)
            assert.equal(info.brandShadow,'none',context);assert.deepEqual(info.cta,info.link,context);assert.equal(info.link[4],placement==='outside'?'lowercase':'uppercase',context)
            if(placement==='outside')assert.ok(info.external&&info.first==='uppercase',context)
            if(width>=1024&&size==='compact')assert.ok(Math.abs(info.center)<=2,context)
            assert.ok(Math.abs(info.height-info.ctaHeight)<=1&&info.delta>=0&&info.globeGap>=0&&info.overflow<=0&&info.globeSize===info.cta[0]&&info.fontLoaded,context)
            assert.ok(info.height<=92,context)
            if(size==='full'&&width>=768)assert.ok(info.pill>checks.at(-1).pill+5,context)
            if(format==='hosted'&&placement==='outside'&&size==='compact'&&[1440,390].includes(width))await capture('panorama-header-'+width)
            checks.push({format,width,placement,size,...info})
          }
        }
        if(width<=1024){
          await js("document.querySelector('.ab-menu-bar :is(.ab-nav-row>button,.wp-block-navigation__responsive-container-open)').click()")
          await wait("[...document.querySelectorAll('.ab-menu-bar :is(.ab-mobile-links,.is-menu-open) nav a,.ab-menu-bar .is-menu-open a')].some(e=>e.getClientRects().length)")
        }
        await js("sel.value='en';sel.dispatchEvent(new Event('change'))")
        assert.equal(await js("document.querySelector('.ab-menu-tools a').textContent.trim()"),'Quote')
      }
    }
    await result(phase,{checks});return
  }
  if(phase==='panorama-inspector'){
    const id=(await readFile(state+'/panorama-project','utf8')).trim()
    const pill='.ab-menu-bar>:is(.ab-nav-row,.ab-header)'
    await editor(id);await js("select('home-hero')")
    const icons=await js("[...document.querySelectorAll('#settings nav[aria-label=Properties] button,.inspector-tabs button,#changeLayout')].map(b=>[b.ariaLabel,b.title,!!b.querySelector('svg[aria-hidden=true] path')])")
    assert.ok(icons.length>=6&&icons.every(([label,title,svg])=>label&&label===title&&svg),JSON.stringify(icons))
    await press('designTab');assert.ok(await js("!$('theme').hidden"));await press('propsTab')
    await set('Above the headline','reviews')
    const tab=()=>js("document.querySelector('[data-tab=Appearance]').click()")
    await tab();await set('Review badge color','black');await set('Review badge border','outline')
    await wait("!!frame.contentDocument?.querySelector('.design-reviewEdge-outline .ab-rating')")
    const badge=()=>js("(()=>{const el=frame.contentDocument.querySelector('.ab-rating'),css=el.ownerDocument.defaultView.getComputedStyle(el);return [css.backgroundColor,css.borderTopColor,el.ownerDocument.defaultView.getComputedStyle(el,'::before').color]})()")
    assert.deepEqual(await badge(),['rgb(0, 0, 0)','rgb(255, 255, 255)','rgb(255, 191, 0)'])
    await set('Review badge color','white');await wait("!!frame.contentDocument?.querySelector('.design-reviewFill-white .ab-rating')")
    assert.equal((await badge())[0],'rgb(255, 255, 255)')
    await capture('panorama-inspector-icons')
    await js("select('site-header')");await tab();await set('Menu pill color','white')
    await wait("!!frame.contentDocument?.querySelector('.design-menuFill-white .ab-menu-bar')")
    assert.equal(await js(`getComputedStyle(frame.contentDocument.querySelector('${pill}')).backgroundColor`),'rgb(255, 255, 255)')
    const checks=[]
    for(const [format,url] of [['hosted',origin.replace('app.','')+'/s/'+id+'/'],['html','http://127.0.0.1:9787/'],['wordpress','http://127.0.0.1:9786/']]){
      for(const width of [1440,768,390,320]){
        await dims(width);await goto(url,"document.querySelectorAll('#home-hero .ab-fact').length===4");await still()
        const geometry=await js(`(()=>{
          const cell=[...document.querySelectorAll('#home-hero .ab-fact')],nav=document.querySelector('${pill}'),bar=nav.parentElement
          const cta=bar.querySelector('a.ab-quote-cta,.ab-quote-cta a'),rect=e=>e.getBoundingClientRect(),btn=rect(cta),menu=rect(nav)
          return {cells:cell.map(e=>[rect(e).top,rect(e).bottom,rect(e.firstElementChild).top,getComputedStyle(e.firstElementChild).fontWeight,parseFloat(getComputedStyle(e.lastElementChild).fontSize),getComputedStyle(e).borderInlineStartWidth]),
            delta:Math.abs(menu.height-btn.height),gap:btn.left-menu.right,right:innerWidth-btn.right,pill:getComputedStyle(nav).backgroundColor,href:cta.href,
            inner:nav.querySelector('nav a[href]').href,duplicate:!!nav.querySelector('a[href="'+cta.getAttribute('href')+'"]'),overflow:document.documentElement.scrollWidth-innerWidth}
        })()`)
        const {cells,delta,gap,right,pill:color,href,inner,duplicate,overflow}=geometry
        assert.ok(delta<=1&&gap>0&&right>=0&&right<60&&overflow<=0&&!duplicate,JSON.stringify({format,width,geometry}))
        assert.equal(color,'rgb(0, 0, 0)')
        const columns=width>600?4:2
        cells.forEach(([top,bottom,label,weight,size,border],i)=>{
          const first=cells[i-i%columns]
          assert.ok(Math.max(Math.abs(top-first[0]),Math.abs(bottom-first[1]),Math.abs(label-first[2]))<=1&&Number(weight)>=700&&size>=16)
          if(i%columns)assert.equal(border,'1px')
        })
        if(width===390&&format==='wordpress'){
          assert.equal(await js("getComputedStyle(document.querySelector('.ab-header .ab-brand'),'::before').display"),'none')
        }
        if(width===1440||width===390)await capture('panorama-pill-'+format+'-'+width)
        await goto(href,"!!document.querySelector('form') && !document.querySelector('#home-hero')")
        await goto(inner,"document.querySelector('header nav') && !document.querySelector('#home-hero')")
        assert.equal(await js(`getComputedStyle(document.querySelector('${pill}')).backgroundColor`),color)
        checks.push({format,width,...geometry})
      }
    }
    await result(phase,{icons,checks});return
  }
  if(phase==='panorama-responsive'){
    const id=(await readFile(state+'/panorama-project','utf8')).trim()
    await editor(id);await js("select('home-hero')")
    await set('Company details','hidden');await wait("frame.contentDocument?.querySelector('#home-hero h1')&&!frame.contentDocument.querySelector('.ab-hero-facts')")
    await press('undo');await wait("frame.contentDocument?.querySelectorAll('#home-hero .ab-fact').length===4")
    await js("document.querySelector('[data-tab=\"Media Studio\"]').click()");await set('presentation','video')
    await wait("!!frame.contentDocument?.querySelector('#home-hero video')")
    const input=await call('Runtime.evaluate',{expression:"document.querySelector('#inspector input[accept=\"video/mp4\"]')"})
    await call('DOM.setFileInputFiles',{objectId:input.result.objectId,files:[path.resolve('automotive/src/assets/workshop-meter.mp4')]})
    await wait("block().content.clip.startsWith('video-') && frame.contentDocument?.querySelector('#home-hero video')?.currentSrc.startsWith('data:video/mp4')")
    await wait("frame.contentDocument.querySelector('#home-hero video').currentTime>0")
    await press('expand')
    await js("frame.contentDocument.querySelector('#home-hero .ab-video-switch').click()")
    assert.ok(await js("frame.contentDocument.querySelector('#home-hero video').paused"))
    await press('expand')
    await press('undo');await press('undo');assert.equal(await js('dirty()'),false)
    const checks=[]
    for(const [format,base] of [['hosted',origin.replace('app.','')+'/s/'+id+'/'],['html','http://127.0.0.1:9784/'],['wordpress','http://127.0.0.1:9785/']]){
      const bar="document.querySelector('header .ab-nav-row,header .ab-header')"
      for(const [width,height] of [[1920,1000],[1440,900],[768,900],[390,844],[320,568],[852,393]]){
        await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
        await goto(base,"!!document.querySelector('#home-hero .ab-fact')");await still()
        const row=await js(`(()=>{const h=document.querySelector('#home-hero'),f=h.querySelector('.ab-hero-facts'),a=h.querySelector('.ab-feature-art'),n=${bar}
          return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth,columns:getComputedStyle(f).gridTemplateColumns.split(' ').length,
            background:getComputedStyle(f).backgroundImage,covered:a.getBoundingClientRect().bottom>=f.getBoundingClientRect().bottom-1,phone:!!n.closest('header').querySelector('a[href^="tel:"]'),
            design:[getComputedStyle(n).borderRadius,getComputedStyle(n).backgroundColor],heroHeight:h.getBoundingClientRect().height}})()`)
        if(row.overflow)row.wide=await js("[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().right>innerWidth+1&&!e.closest('.ab-brand-viewport')).slice(0,12).map(e=>[e.tagName,e.className,Math.round(e.getBoundingClientRect().right)])")
        assert.ok(!row.overflow&&!row.phone&&row.covered&&row.background.includes('gradient'),JSON.stringify({format,row}))
        assert.equal(row.columns,width<=600?2:4)
        const inner=await js(`${bar}.querySelector('nav a[href]').href`)
        if(width===1440||width===390)await capture('panorama-hero-'+format+'-'+width)
        await goto(inner,"!!document.querySelector('header nav') && !document.querySelector('#home-hero')");await still()
        assert.deepEqual(await js(`[getComputedStyle(${bar}).borderRadius,getComputedStyle(${bar}).backgroundColor]`),row.design,format+' inner-page header')
        assert.ok(!await js("!!document.querySelector('header a[href^=\"tel:\"]')"))
        checks.push({format,...row})
      }
    }
    await result('panorama-responsive',{checks,uploadPlayback:true,companyDetailsToggle:true});return
  }
  if(phase==='panorama-kit'){
    const prompt='UI kit: Panorama; Name: Carrozzeria Rivamare; City: Genova; Address: Via del Porto 18; Phone: +39 010 000 0000; Hours: Lun–Ven 08:30–18:00; Services: carrozzeria, verniciatura, diagnosi; Headline: Il piacere di ritrovarla come prima.; Eyebrow: Carrozzeria indipendente · Genova; Subtitle: Dalla raddrizzatura alla finitura metallizzata, seguiamo ogni dettaglio della tua auto in un unico laboratorio.; Brands: Alfa Romeo, Audi, BMW, Mercedes-Benz, Porsche, Volvo; Goal: estimate; Accent: #ba324d'
    const id=await js(`fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Panorama · Rivamare (demo)',prompt:${JSON.stringify(prompt)},requestId:'panorama-kit-demo-001'})}).then(async r=>{const v=await r.json();if(!r.ok)throw Error(v.error);return v.projectId})`)
    await writeFile(state+'/panorama-project',id);await editor(id)
    const sampleCopy={
      'home-kit-about-story':{title:'Il laboratorio di Via del Porto',body:'Al banco accettazione osserviamo il danno insieme. In reparto confrontiamo la tinta con un campione della carrozzeria prima della verniciatura.'},
      'home-benefits':{title:'Sai quali lavori autorizzi',body:'Ricevi una scheda che distingue ricambi, preparazione e finitura. Puoi discutere ogni voce prima di lasciare le chiavi.'},
      'home-kit-proof':{title:'La riparazione, documentata',body:'Fotografie delle zone interessate, riferimenti delle tinte e riepilogo dei controlli accompagnano la consegna.'},
      'home-kit-reviews':{eyebrow:'Recensione dimostrativa',title:'«La tinta è identica al resto della portiera.»',body:'Elena R. · Esempio di testimonianza per il kit Rivamare.'},
      'home-kit-promotion':{eyebrow:'Proposta di stagione · Esempio',title:'Controllo della finitura dopo l’estate',body:'Porta l’auto in laboratorio per valutare piccoli segni, opacità e danni superficiali prima di scegliere il trattamento.',action:'Chiedi disponibilità'},
      'home-kit-final-cta':{eyebrow:'Inizia da una foto',title:'Facci vedere il danno.',body:'Indica modello, punto d’urto e disponibilità per il sopralluogo. Ci aiuta a preparare il tuo appuntamento.',action:'Prepara la scheda'}
    }
    const edits=Object.entries(sampleCopy).flatMap(([section,fields])=>Object.entries(fields).map(([key,value])=>({operation:'text',page:'home',section,key,value})))
    edits.push({operation:'token',key:'ab-action-radius',value:'2rem'})
    await js(`change(...${JSON.stringify(edits)}).then(()=>{if(status.dataset.state==='error')throw Error(status.textContent);return true})`)
    await press('designTab');await set('Website theme','dark')
    await wait("frame.contentDocument?.documentElement?.classList.contains('ab-site-dark')")
    await set('Accent palette','#26735C');await wait("frame.contentDocument?.querySelector('.ab-feature-copy .ab-cta') && getComputedStyle(frame.contentDocument.querySelector('.ab-feature-copy .ab-cta')).backgroundColor==='rgb(38, 115, 92)'")
    await capture('panorama-night-editor')
    await set('Website theme','light')
    await js("select('home-hero')");await set('Above the headline','reviews');await set('Review summary','4,8 / 5 · 12 recensioni di esempio')
    await wait("frame.contentDocument.querySelector('#home-hero .ab-rating')&&!frame.contentDocument.querySelector('#home-hero .ab-kicker')")
    await set('Above the headline','eyebrow');await wait("!!frame.contentDocument.querySelector('#home-hero .ab-kicker')")
    if(await js('dirty()'))await press('save')
    if(await js('saved.revision!==saved.publishedRevision'))await press('publish')
    await goto(config.AppOrigin.replace('app.','')+'/s/'+id+'/',"!!document.querySelector('.ab-brand-belt')")
    const sizes=[]
    for(const width of [1440,768,390]){
      await dims(width);await still()
      const metrics=await js(`(()=>{const h=document.querySelector('#home-hero'),cta=h.querySelector('.ab-cta'),img=h.querySelector('img');return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,ink:getComputedStyle(cta).backgroundColor,photos:img.complete&&img.naturalWidth>0,brands:document.querySelector('.ab-logos').children.length,facts:h.querySelectorAll('.ab-fact').length}})()`)
      assert.ok(!metrics.overflow&&metrics.photos&&metrics.brands===6&&metrics.facts===4,JSON.stringify(metrics));sizes.push(metrics)
      await capture('panorama-'+width)
    }
    await result('panorama',{id,sizes});return
  }
  if(phase==='panorama-exports'){
    const wp='http://127.0.0.1:9783',qa=state+'/panorama-final',metrics=[]
    for(const [format,url] of [['html','http://127.0.0.1:9784'],['wordpress',wp]]){
      await goto(url,"!!document.querySelector('#home-hero h1')");await wait("!!document.querySelector('.ab-brand-belt')")
      for(const width of [1440,768,390]){
        await dims(width);await still()
        await wait("document.querySelector('#home-hero img')?.naturalWidth>0")
        const row=await js(`(()=>{const h=document.querySelector('#home-hero'),cta=h.querySelector('.ab-hero-actions a'),track=document.querySelector('.ab-brand-belt');return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,hero:h.querySelector('h1').innerText,ink:getComputedStyle(cta).backgroundColor,photograph:h.querySelector('img').naturalWidth,brands:track.firstChild.children.length,facts:h.querySelectorAll('.ab-fact').length}})()`)
        assert.ok(row.overflow<=0&&row.photograph>0&&row.brands===6&&row.facts===4&&row.ink==='rgb(186, 50, 77)',JSON.stringify({format,row}))
        metrics.push({format,...row});await capture('panorama-'+format+'-'+width)
      }
      assert.equal(await js("document.querySelector('.ab-partner-logos button')===null"),true)
    }
    const password=await readFile(qa+'/login.txt','utf8'),install=JSON.parse(await readFile(qa+'/result.json','utf8'))
    await dims(1440);await goto(wp+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(password)};document.querySelector('#loginform').requestSubmit()`)
    await wait("!!document.querySelector('#wpadminbar')")
    const url=wp+'/wp-admin/post.php?post='+install.id+'&action=edit',ready="window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0"
    const tree="(function flat(xs){return xs.flatMap(b=>[b,...flat(b.innerBlocks)])})(wp.data.select('core/block-editor').getBlocks())"
    await goto(url,ready)
    const invalid=await js(tree+".filter(b=>!b.isValid).map(b=>b.name)");assert.deepEqual(invalid,[])
    const head=tree+".find(b=>b.name==='core/heading'&&b.attributes.level===1)"
    const original=metrics[0].hero,update=value=>js(`wp.data.dispatch('core/block-editor').updateBlockAttributes(${head}.clientId,{content:${JSON.stringify(value)}});wp.data.dispatch('core/editor').savePost().then(()=>true)`)
    try{await update('Prova Panorama');await goto(url,ready);assert.ok(await js(`wp.blocks.serialize([${head}]).includes('Prova Panorama')`))}
    finally{await update(original)}
    await goto(wp,`document.querySelector('h1')?.textContent===${JSON.stringify(original)}`)
    await result('panorama-exports',{metrics,wordpress:install.version,invalid,restoredHeading:original});return
  }
  if(phase==='panorama-sections'){
    const id=(await readFile(state+'/panorama-project','utf8')).trim()
    await editor(id);await js("select('home-hero')");await set('Above the headline','reviews');await set('secondary','')
    await wait("frame.contentDocument?.querySelector('#home-hero .ab-rating') && frame.contentDocument.querySelectorAll('#home-hero .ab-hero-actions a').length===1")
    await capture('panorama-review-one-action')
    const ids=await js("currentPage().sections.filter(b=>!b.hidden).map(b=>b.id)")
    await press('undo');await press('undo');assert.equal(await js('dirty()'),false)
    const checks=[]
    for(const [format,url] of [['html','http://127.0.0.1:9784'],['wordpress','http://127.0.0.1:9783']]){
      await dims(1440)
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
      await goto(url,"!!document.querySelector('.ab-brand-belt')")
      assert.equal(await js("getComputedStyle(document.querySelector('.ab-brand-belt')).animationName"),'none')
      const absent=await js(`${JSON.stringify(ids)}.filter(id=>!(document.getElementById(id)?.getBoundingClientRect().height>0))`);assert.deepEqual(absent,[])
      const contrasts=await js(`(()=>{
        const ctx=document.createElement('canvas').getContext('2d')
        const light=color=>{ctx.fillStyle=color;ctx.fillRect(0,0,1,1);const rgb=[...ctx.getImageData(0,0,1,1).data].slice(0,3).map(c=>{c/=255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4});return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2]}
        const pairs=[['.ab-purpose-promotion>:first-child','p'],['#home-process .grid>.bg-ink,#home-process .ab-step','h3']]
        return pairs.map(([selector,child])=>{const el=document.querySelector(selector),a=light(getComputedStyle(el).backgroundColor),b=light(getComputedStyle(el.querySelector(child)).color);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)})
      })()`)
      assert.ok(contrasts.every(v=>v>=4.5),format+' '+contrasts)
      const pages=await js("({width:document.documentElement.clientWidth,height:document.documentElement.scrollHeight})")
      const screenshot=await call('Page.captureScreenshot',{format:'jpeg',quality:80,captureBeyondViewport:true,clip:{x:0,y:0,...pages,scale:.65}})
      await writeFile(state+'/smoke/panorama-page-'+format+'.jpg',Buffer.from(screenshot.data,'base64'))
      checks.push({format,sectionIDs:ids,reducedMotion:true,contrasts})
    }
    await result('panorama-sections',{checks,oneCTA:true});return
  }
  if(phase==='outline-groups'){
    const id=(await readFile(state+'/universal-project','utf8')).trim()
    await editor(id)
    const group="[...document.querySelectorAll('#tree .outline-group')].find(g=>g.firstChild.textContent==='About Gallery')"
    for(const width of [1440,390]){
      await dims(width)
      await still()
      if(width===390)await js("document.querySelector('button[data-panel=outline]').click()")
      await js(`(${group}).open=false;(${group}).firstChild.focus()`)
      await wait(`document.activeElement===(${group}).firstChild`)
      await call('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32,text:' '})
      await call('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32})
      await wait(`(${group}).open`)
      assert.deepEqual(await js(`[...(${group}).querySelectorAll('[data-section]')].map(b=>b.textContent)`),['About','Gallery'])
      await js(`(${group}).querySelector('[data-section]').click()`)
      if(width===390)await js("document.querySelector('button[data-panel=outline]').click()")
      await still()
      assert.ok(await js(`(()=>{const g=(${group}),row=g.querySelector('.outline-row');return g.open && row.querySelector('[aria-current=true]')!==null && row.getBoundingClientRect().left-g.getBoundingClientRect().left>=20})()`))
      await capture('outline-groups-'+width)
      await js(`(${group}).firstChild.click()`);await wait(`!(${group}).open`)
    }
    return
  }
  if(phase==='builder-toolbar'){
    const id=(await readFile(state+'/universal-project','utf8')).trim()
    await editor(id);await still()
    assert.equal(await js('saved.name'),'Officina Nord · Universal builder')
    const expected=['Header','Hero','Partner Logos','Services','Why Choose Us','About Gallery','Customer Concerns','Process','Trust Signals','Reviews','Quote Request','Faq','Contact','Promotion','Final Cta','Footer']
    const pub=await js('saved.publishedRevision'),initial=await js('saved.revision')
    const rows=await js(`currentPage().sections.map(b=>({id:b.id,rank:homeOrder.includes(sectionKey(b))?homeOrder.indexOf(sectionKey(b)):homeOrder.length}))`)
    const order=rows.map(b=>b.id),ops=[]
    for(const [index,b] of [...rows].sort((a,b)=>a.rank-b.rank).entries()){
      const old=order.indexOf(b.id)
      if(old!==index){ops.push({operation:'move',page:'home',section:b.id,index});order.splice(index,0,...order.splice(old,1))}
    }
    if(ops.length){
      assert.equal(initial,13);assert.equal(pub,13)
      await js(`change(...${JSON.stringify(ops)}).then(()=>true)`)
      assert.deepEqual(await js("currentPage().sections.map(b=>b.id)"),order)
      await press('save');await editor(id);assert.equal(await js('saved.revision'),initial+1)
    }
    assert.deepEqual(await js("currentPage().sections.map(b=>b.id)"),order)
    assert.equal(await js('saved.publishedRevision'),pub)
    const labels=await js("[...$('tree').children].map(e=>e.querySelector('[data-section]')&&e.matches('.outline-row')?e.firstChild.textContent:e.querySelector('summary')?.firstChild.textContent).filter(t=>t!=='Additional sections')")
    assert.deepEqual(labels,expected)
    const openActions=id=>js(`document.querySelector('#tree [data-section="'+${JSON.stringify(id)}+'"]').nextElementSibling.click()`)
    const action=label=>js(`$('rowActions').querySelector('[aria-label="'+${JSON.stringify(label)}+'"]').click();queue.then(()=>true)`)
    await openActions('home-hero')
    await wait("$('rowActions').matches(':popover-open')")
    assert.deepEqual(await js("[...$('rowActions').children].map(b=>[b.ariaLabel,b.title===b.ariaLabel && !!b.querySelector('svg path') && !b.textContent])"),
      ['Edit content','Change layout','Hide','Duplicate','Remove'].map(label=>[label,true]))
    assert.equal(await js("document.querySelector('[data-section=home-hero]').draggable"),false)
    await capture('hero-action-menu')
    await action('Duplicate')
    const clone=await js('currentPage().sections[1].id')
    assert.ok(!order.includes(clone));await openActions(clone)
    assert.equal(await js("$('rowActions').querySelector('[aria-label=\"Move up\"]').disabled"),true)
    await action('Move down');assert.equal(await js('currentPage().sections[2].id'),clone)
    await openActions(clone);await action('Move up');assert.equal(await js('currentPage().sections[1].id'),clone)
    assert.equal(await js('currentPage().sections[0].id'),'home-hero')
    await press('undo');await press('undo');await press('undo')
    await openActions('home-hero');await action('Hide')
    assert.ok(await js("block().hidden"));await press('undo');assert.ok(!await js("block().hidden"));await press('redo');assert.ok(await js("block().hidden"));await press('undo')
    const dirtyState=await js('dirty()');assert.equal(dirtyState,false)
    await js("$('canvasWidth').focus()")
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38})
    await call('Input.dispatchKeyEvent',{type:'keyUp',key:'ArrowUp',code:'ArrowUp',windowsVirtualKeyCode:38})
    await js("$('canvasWidth').blur()")
    await wait('frame.contentWindow.innerWidth===1441')
    await js("$('canvasHeight').value=896;$('canvasHeight').dispatchEvent(new Event('change'));$('zoom').value='1.25';$('zoom').dispatchEvent(new Event('change'))")
    assert.deepEqual(await js('[frame.contentWindow.innerHeight,frame.style.zoom]'),[896,'1.25'])
    await js("$('zoom').value='fit';$('zoom').dispatchEvent(new Event('change'))")
    await press('expand');assert.equal(await js("$('expand').firstChild.textContent"),'visibility_off')
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
    await wait("!document.body.classList.contains('full-preview')")
    const theme=await js("document.documentElement.dataset.appearance")
    await js("document.querySelector('.night').click()");assert.notEqual(await js("document.documentElement.dataset.appearance"),theme)
    await js("if(document.documentElement.dataset.appearance==='dark')document.querySelector('.night').click()")
    const geometry=[]
    for(const width of [1913,1440,1101,1100,768,390]){
      await dims(width)
      const canvas=width>768?1440:width
      await js(`document.querySelector('[data-width="${canvas===1440?'100%':canvas+'px'}"]').click()`);await still()
      const row=await js(`(()=>{
        const header=document.querySelector('body>header'),tools=document.querySelector('.viewport-tools').getBoundingClientRect()
        const bounds=header.getBoundingClientRect(),icon=document.querySelector('header .symbol')
        const actions=document.querySelector('.toolbar-actions').getBoundingClientRect()
        return {width:innerWidth,canvas:frame.contentWindow.innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,
          titleFits:$('title').scrollWidth<=$('title').clientWidth,toolbarOverflow:header.scrollWidth>innerWidth,
          icons:document.fonts.check('200 20px ABSymbols'),weight:getComputedStyle($('title')).fontWeight,
          iconWeight:getComputedStyle(icon).fontWeight,publishBorder:getComputedStyle($('publish')).borderTopWidth,
          centerOffset:Math.abs(tools.left+tools.width/2-bounds.left-bounds.width/2),
          overlapsActions:tools.right>actions.left && tools.left<actions.right && tools.bottom>actions.top && tools.top<actions.bottom}
      })()`)
      assert.deepEqual([row.canvas,row.overflow,row.toolbarOverflow,row.icons,row.weight,row.titleFits],[canvas,false,false,true,'400',true])
      assert.ok(row.centerOffset<=1 && !row.overlapsActions,JSON.stringify(row))
      assert.equal(row.iconWeight,'200');assert.equal(row.publishBorder,'0px')
      assert.deepEqual(await js("[...document.querySelectorAll('.devices svg')].map(el=>getComputedStyle(el).strokeWidth)"),['1.7px','1.7px','1.7px'])
      const iconHeights=await js(`[...document.querySelectorAll('.devices svg')].map(icon=>{
        const stroke=parseFloat(getComputedStyle(icon).strokeWidth)
        return (icon.getBBox().height+stroke)*icon.getScreenCTM().d
      })`)
      assert.ok(iconHeights[0]>17 && Math.max(...iconHeights)-Math.min(...iconHeights)<0.1,JSON.stringify(iconHeights))
      geometry.push(row);await capture('toolbar-'+width)
    }
    await writeFile(state+'/smoke/toolbar.json',JSON.stringify({product,project:id,revision:await js('saved.revision'),published:pub,labels,geometry,customViewport:[1441,896],zoom:1.25},null,2));return
  }
  if(phase==='universal-editor'){
    const name='Officina Nord · Universal builder'
    const project=await js(`fetch('/api/projects').then(r=>r.json()).then(rows=>rows.find(p=>p.name===${JSON.stringify(name)})||fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:${JSON.stringify(name)},requestId:'universal-'+crypto.randomUUID(),prompt:'Name: Officina Nord; City: Torino; Auto repair; Services: freni, gomme, diagnosi; Goal: estimate'})}).then(r=>r.json()))`)
    assert.equal(project.name,name);await writeFile(state+'/universal-project',project.projectId)
    const proof={product,project:project.projectId,sections:[],viewports:[]}
    await editor(project.projectId)
    if(await js('saved.revision>1')){await press('original');await press('save')}
    const click=sel=>js(`document.querySelector(${JSON.stringify(sel)}).click();queue.then(()=>{if(status.dataset.state==='error')throw Error(status.textContent);return true})`)
    const select=id=>click('#tree [data-section="'+id+'"]')
    const choose=async id=>{await click('[data-choice="'+id+'"]');await wait("!$('applyChoice').disabled");await press('applyChoice')}
    const action=label=>js(`(()=>{const group=[...document.querySelectorAll('#inspector details')].find(d=>d.firstChild.textContent==='Section actions');group.open=true;const b=[...group.querySelectorAll('button')].find(e=>e.textContent===${JSON.stringify(label)});if(!b||b.disabled)throw Error('Unavailable '+${JSON.stringify(label)});b.click();return queue.then(()=>{if(status.dataset.state==='error')throw Error(status.textContent);return true})})()`)
    const changeMode=mode=>js(`modePicker.value=${JSON.stringify(mode)};modePicker.dispatchEvent(new Event('change'));true`)
    await changeMode('simple');await capture('universal-simple')
    await press('browse');const entries=await js("choices.map(c=>[c.id,c.label])");await capture('universal-library');await press('cancelBottom')
    const titles={header:'Officina Nord Torino',hero:'La tua officina a Torino','partner-logos':'Marchi in officina',services:'I nostri servizi',benefit:'Perché scegliere la nostra officina','about-story':'La storia di Officina Nord',gallery:'Dentro la nostra officina',concerns:'Prima di affidare la tua auto',process:'Come lavoriamo',proof:'Cosa verificare',reviews:'Le esperienze dei clienti',booking:'Richiedi una valutazione',faq:'Le domande più frequenti',area:'Dove trovarci',promotion:'Le proposte del mese','final-cta':'Prepariamo il tuo preventivo',footer:'Officina Nord · Contatti',hours:'Officina e orari',text:'Informazioni sulla manutenzione',offer:'Confronta le proposte',map:'La nostra sede'}
    assert.equal(Object.keys(titles).length,entries.length)
    for(const [key,label] of entries){
      const used=proof.sections.map(item=>item.id)
      let id=await js(`blocks().filter(b=>!${JSON.stringify(used)}.includes(b.id)).find(b=>sectionName(b)===${JSON.stringify(label)}||!b.purpose&&b.type===${JSON.stringify(key)}&&!['home-benefits','home-trust'].includes(b.id))?.id`)
      if(!id){await press('browse');await choose(key);id=await js('selected')}else await select(id)
      await js("if(inspectorTab!=='Content')document.querySelector('[data-tab=Content]').click()")
      const shared=['header','footer'].includes(key)
      await set(shared?'Brand text':'title',titles[key])
      assert.equal(await js("block().content.title"),titles[key],key)
      await press('changeLayout')
      const option=await js("choices.find(c=>!c.active&&c.id!=='default')?.id||choices.find(c=>!c.active)?.id")
      assert.ok(option,key);await choose(option)
      await action('Hide');assert.ok(await js('block().hidden'),key)
      await action('Show');assert.ok(!await js('block().hidden'))
      const ids=await js('blocks().map(b=>b.id)')
      await action('Duplicate')
      const copy=await js(`blocks().find(b=>!${JSON.stringify(ids)}.includes(b.id)).id`)
      await select(copy);const old=await js('JSON.stringify([draft.sharedSections,currentPage().sections].map(rows=>rows.map(b=>[b.id,b.placement])))')
      await action(id==='home-hero'?'Move down':'Move up');assert.notEqual(await js('JSON.stringify([draft.sharedSections,currentPage().sections].map(rows=>rows.map(b=>[b.id,b.placement])))'),old)
      await action('Remove');await select(id)
      await click('[data-tab=Layout]');await set('Mobile section spacing','compact')
      assert.equal(await js('block().style.mobileSpacing'),'compact',key)
      if(key==='partner-logos'){await click('[data-tab="Media Studio"]');await js("(()=>{const g=$('inspector').querySelector('details:not([hidden]) details');g.open=true;g.querySelector('button').click();return queue.then(()=>true)})()");assert.equal(await js('block().media.length'),1)}
      proof.sections.push({key,label,id,title:titles[key],layout:option})
      if(proof.sections.length%5===0)await press('save')
    }
    await changeMode('advanced');await press('designTab')
    await set('Website theme','dark')
    const color=await js("draft.theme['color-bg']")
    await set('Website theme','light');await set('Website theme','dark');assert.equal(await js("draft.theme['color-bg']"),color)
    await set('Mobile spacing default','48px');await set('Button corners','2rem');await set('Navigation layout','capsule')
    for(const [i,key] of ['light','dark','favicon'].entries()){
      const details=await js(`[...document.querySelectorAll('#theme>details')].findIndex(d=>d.firstChild.textContent===${JSON.stringify(['Light logo','Dark logo','Favicon'][i])})`)
      await js(`(()=>{const g=document.querySelectorAll('#theme>details')[${details}];g.open=true;return true})()`)
      const file=await call('Runtime.evaluate',{expression:`document.querySelectorAll('#theme>details')[${details}].querySelector('input[type=file]')`})
      await call('DOM.setFileInputFiles',{objectId:file.result.objectId,files:[path.resolve(state,'universal-'+key+'.png')]})
      await wait(`Boolean(draft.brand?.[${JSON.stringify(key)}])`)
    }
    await capture('universal-design')
    await press('save');await editor(project.projectId);assert.equal(await js('modePicker.value'),'advanced')
    assert.equal(await js('Object.keys(saved.brand).length'),3)
    for(const section of proof.sections)assert.equal(await js(`blocks().find(b=>b.id===${JSON.stringify(section.id)}).content.title`),section.title)
    await press('publish');proof.revision=await js('saved.publishedRevision');assert.equal(proof.revision,await js('saved.revision'))
    for(const width of [1440,768,390]){
      await dims(width);await click('[data-width="'+(width===1440?'100%':width+'px')+'"]');await still()
      const geometry=await js('({width:innerWidth,canvas:frame.contentWindow.innerWidth,overflow:document.documentElement.scrollWidth>innerWidth})')
      assert.equal(geometry.canvas,width);assert.ok(!geometry.overflow);proof.viewports.push(geometry);await capture('universal-editor-'+width)
    }
    await writeFile(state+'/smoke/universal-editor.json',JSON.stringify(proof,null,2));return
  }
  if(phase==='universal-design'){
    const fixture=JSON.parse(await readFile(state+'/smoke/universal-editor.json','utf8'))
    await editor(fixture.project);await press('designTab')
    const mode=m=>js(`modePicker.value=${JSON.stringify(m)};modePicker.dispatchEvent(new Event('change'));true`)
    await mode('simple');assert.ok(await js("!$('theme').querySelector('[data-field=\"Heading tracking\"]')"))
    await mode('advanced');assert.ok(await js("!!$('theme').querySelector('[data-field=\"Heading tracking\"]')"))
    const design=(key,value)=>js(`(()=>{const input=[...$('theme').querySelectorAll('[data-field]')].find(i=>i.dataset.field===${JSON.stringify(key)});input.value=${JSON.stringify(value)};input.dispatchEvent(new Event('change'));return queue.then(()=>{if(status.dataset.state==='error')throw Error(status.textContent);return true})})()`)
    await design('font-display','Georgia, serif');await design('color-accent','#A0D4BE');await design('Heading scale','clamp(2.5rem,4.5vw,4.6rem)');await design('Section spacing','clamp(2rem,4vw,4rem)')
    const group="([...$('theme').querySelectorAll('details')].find(d=>d.firstChild.textContent==='Navigation pages'))"
    await js(`${group}.open=true`)
    if(await js('!!draft.navigation?.length'))await js(`[...${group}.querySelectorAll('button')].find(b=>b.textContent==='Use recipe navigation').click();queue.then(()=>true)`)
    await js(`(()=>{const d=${group};d.open=true;d.querySelector('select').value='reviews';[...d.querySelectorAll('button')].find(b=>b.textContent==='Add page link').click();return queue.then(()=>true)})()`)
    await js(`${group}.querySelector('[aria-label="Move up reviews"]').click();queue.then(()=>true)`)
    await js(`(()=>{const row=[...${group}.querySelectorAll('.nav-page')].find(r=>r.querySelector('[aria-label="Move up gallery"]'));[...row.querySelectorAll('button')].find(b=>b.textContent==='Remove').click();return queue.then(()=>true)})()`)
    const navigation=await js("draft.navigation.map(slug=>({slug,title:draft.pages.find(p=>p.slug===slug).title}))")
    assert.ok(navigation.some(p=>p.slug==='reviews')&&!navigation.some(p=>p.slug==='gallery'))
    await wait(`JSON.stringify([...frame.contentDocument.querySelectorAll('.ab-custom-nav a')].map(a=>a.textContent))===${JSON.stringify(JSON.stringify(navigation.map(p=>p.title)))}`)
    await press('save');await editor(fixture.project);assert.deepEqual(await js('saved.navigation'),navigation.map(p=>p.slug))
    await press('publish');fixture.revision=await js('saved.publishedRevision')
    fixture.design={navigation,accent:'#A0D4BE',heading:'Georgia',theme:'dark',buttonCorners:'2rem',mobileSpacing:'48px'}
    await press('designTab');await capture('universal-design');await writeFile(state+'/smoke/universal-editor.json',JSON.stringify(fixture,null,2));return
  }
  if(phase==='universal-shared'){
    const fixture=JSON.parse(await readFile(state+'/smoke/universal-editor.json','utf8'))
    await editor(fixture.project)
    const beginning=await js('saved.revision')
    const select=id=>js(`document.querySelector('#tree [data-section="'+${JSON.stringify(id)}+'"]').click();true`)
    const action=label=>js(`(()=>{const panel=[...$('inspector').querySelectorAll('details')].find(d=>d.firstChild.textContent==='Section actions');panel.open=true;const b=[...panel.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(label)});if(!b||b.disabled)throw Error('Unavailable section action');b.click();return queue.then(()=>true)})()`)
    const header=await js("draft.sharedSections.find(b=>b.type==='header').id")
    await select(header);await action('Duplicate')
    const copy=await js("draft.sharedSections.filter(b=>b.type==='header')[1].id")
    await select(copy);await set('Brand text','Accettazione officina');await action('Move down')
    assert.equal(await js('block().placement'),'bottom')
    const check=async slug=>{
      await js(`$('page').value=${JSON.stringify(slug)};$('page').dispatchEvent(new Event('change'))`)
      await wait(`frame.contentDocument.querySelector('[data-ab-section="${copy}"] .ab-wordmark')?.innerText.includes('Accettazione officina')`)
      assert.ok(await js(`Boolean(frame.contentDocument.querySelector('main').compareDocumentPosition(frame.contentDocument.querySelector('[data-ab-section="${copy}"]')) & Node.DOCUMENT_POSITION_FOLLOWING)`))
    }
    await check('services');await check('home');await select(copy);await action('Hide')
    await wait(`!!frame.contentDocument.querySelector('main')&&!frame.contentDocument.querySelector('[data-ab-section="${copy}"]')`)
    await action('Show');await check('home')
    await editor(fixture.project)
    await press('designTab');await set('Website theme','light')
    await wait("frame.contentDocument.querySelector('img.ab-site-logo')?.getAttribute('src')===draft.uploads[draft.brand.light]")
    await set('Website theme','dark');await wait("frame.contentDocument.querySelector('img.ab-site-logo')?.getAttribute('src')===draft.uploads[draft.brand.dark]")
    await editor(fixture.project);assert.equal(await js('saved.revision'),beginning)
    for(const width of [1440,768,390]){
      await dims(width);await js(`document.querySelector('[data-width="${width===1440?'100%':width+'px'}"]').click()`)
      await still();await capture('universal-editor-'+width)
    }
    await writeFile(state+'/smoke/universal-shared.json',JSON.stringify({product,revision:beginning,pages:['home','services'],copyMovedBelowContent:true,hiddenRecovered:true,logoThemesVerified:true},null,2));return
  }
  if(phase==='universal-links'){
    const fixture=JSON.parse(await readFile(state+'/smoke/universal-editor.json','utf8')),routes=[]
    await dims(390);await call('Network.enable')
    for(const [format,base] of [['hosted',config.SiteOrigin+'/s/'+fixture.project+'/'],['html','http://127.0.0.1:9754/'],['wordpress','http://127.0.0.1:9755/']]){
      await call('Network.setBlockedURLs',{urls:format==='html'?['*alphabeta.localhost*']:[]})
      for(const {title,slug} of fixture.design.navigation){
        await goto(base,"!!document.querySelector('.ab-language select')")
        await js("(()=>{const e=document.querySelector('.ab-language select');e.value='it';e.dispatchEvent(new Event('change'))})()")
        const trigger=format==='wordpress'?'.wp-block-navigation__responsive-container-open':'.ab-nav-row button[aria-expanded]'
        await js(`document.querySelector(${JSON.stringify(trigger)}).click()`)
        const link=format==='wordpress'?'.is-menu-open a':"nav[aria-label='Menu mobile'] a"
        const target=`[...document.querySelectorAll(${JSON.stringify(link)})].find(a=>a.textContent.trim()===${JSON.stringify(title)})`
        await wait(target+'?.getBoundingClientRect().width>0')
        await js(target+'.click()')
        await wait(`location.pathname+location.search!==${JSON.stringify(new URL(base).pathname)}&&!!document.querySelector('h1')&&document.readyState==='complete'`)
        const destination=await js("({status:performance.getEntriesByType('navigation')[0].responseStatus,path:location.pathname+location.search,heading:document.querySelector('h1').innerText})")
        assert.equal(destination.status,200);routes.push({format,slug,...destination})
      }
    }
    const gallery=pathToFileURL(path.resolve('evidence/universal-builder/index.html')).href
    await goto(gallery,"!!document.querySelector('#view')")
    let views=0
    for(const v of ['editor','website','author'])for(const w of (v==='author'?[1440]:[1440,768,390])){
      await js(`view.value=${JSON.stringify(v)};width.value='${w}';show()`);await js("Promise.all([...document.images].map(i=>i.decode())).then(()=>true)")
      assert.ok(await js("[...document.images].every(i=>i.naturalWidth>0)"));views++
    }
    await writeFile(state+'/smoke/universal-links.json',JSON.stringify({product,routes,galleryViews:views},null,2));return
  }
  if(phase==='universal-outputs'){
    const fixture=JSON.parse(await readFile(state+'/smoke/universal-editor.json','utf8'))
    const wp='http://127.0.0.1:9755',qa=state+'/universal-delivery'
    const proof={product,project:fixture.project,outputs:[]}
    await call('Network.enable')
    for(const [format,url] of [['hosted',config.SiteOrigin+'/s/'+fixture.project+'/'],['html','http://127.0.0.1:9754/'],['wordpress',wp+'/']]){
      await call('Network.setBlockedURLs',{urls:format==='html'?['*alphabeta.localhost*']:[]})
      for(const width of [1440,768,390]){
        await dims(width);await goto(url,"!!document.querySelector('h1')&&!!document.querySelector('.ab-site-logo')")
        await js("document.fonts.ready.then(()=>true)")
        await wait("!!document.querySelector('.ab-language select')")
        await js("(()=>{const e=document.querySelector('.ab-language select');e.value='it';e.dispatchEvent(new Event('change'))})()")
        const data=await js(`(()=>{
          const labels=${JSON.stringify(fixture.sections.map(s=>s.title))},copy=document.body.innerText
          const logo=document.querySelector('img.ab-site-logo,.ab-site-logo img'),icon=document.querySelector('link[rel~=icon]')
          const ids=[...document.querySelectorAll('[id]')].map(e=>e.id)
          return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,missing:labels.filter(t=>!copy.includes(t)),
            logo:logo?.naturalWidth,icon:!!icon?.href,dark:!!document.querySelector('.ab-site-dark'),
            links:[...document.querySelectorAll('.ab-header nav .wp-block-navigation-item__label,.ab-custom-nav a')].map(a=>a.textContent.trim()),
            font:getComputedStyle(document.querySelector('h1')).fontFamily,accent:getComputedStyle(document.body).getPropertyValue('--color-accent').trim(),
            duplicateIds:ids.filter((id,i)=>ids.indexOf(id)!==i),services:document.querySelectorAll('#home-services [data-item-id],#home-services .wp-block-post-template>li').length}
        })()`)
        if(!data.logo){await wait("document.querySelector('img.ab-site-logo,.ab-site-logo img')?.naturalWidth>0");data.logo=await js("document.querySelector('img.ab-site-logo,.ab-site-logo img').naturalWidth")}
        const iconSource=await js("(()=>{const a=[...document.querySelectorAll('link[rel~=icon]')].at(-1);return new Promise(done=>{const im=new Image;im.onload=()=>done(im.naturalWidth);im.onerror=()=>done(0);im.src=a?.href||''})})()")
        proof.outputs.push({format,...data,iconPixels:iconSource})
        await capture('universal-'+format+'-'+width)
      }
    }
    await writeFile(state+'/smoke/universal-outputs.json',JSON.stringify(proof,null,2))
    for(const row of proof.outputs){assert.deepEqual(row.missing,[],row.format);assert.ok(row.overflow<=0,row.format+' '+row.width);assert.deepEqual(row.duplicateIds,[]);assert.deepEqual(row.links,fixture.design.navigation.map(p=>p.title));assert.ok(row.font.includes(fixture.design.heading));assert.equal(row.accent.toLowerCase(),fixture.design.accent.toLowerCase());assert.ok(row.logo&&row.dark&&row.iconPixels&&row.services>=2,row.format)}
    const password=await readFile(qa+'/login.txt','utf8'),install=JSON.parse(await readFile(qa+'/result.json','utf8'))
    await dims(1440);await goto(wp+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(password)};document.querySelector('#loginform').requestSubmit()`)
    await wait("!!document.querySelector('#wpadminbar')")
    const editURL=wp+'/wp-admin/post.php?post='+install.id+'&action=edit',ready="window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0"
    await goto(editURL,ready)
    const tree="(function flat(xs){return xs.flatMap(b=>[b,...flat(b.innerBlocks)])})"
    const blocks=tree+"(wp.data.select('core/block-editor').getBlocks())"
    const checks=await js(`(async()=>{const parts=await wp.apiFetch({path:'/wp/v2/template-parts?context=edit&per_page=100'});const rows=parts.filter(p=>['header','footer'].includes(p.slug)).map(p=>{const bs=${tree}(wp.blocks.parse(p.content.raw));return {slug:p.slug,invalid:bs.filter(b=>!b.isValid).map(b=>b.name),images:bs.filter(b=>b.name==='core/image').length}});return {count:${blocks}.length,invalid:${blocks}.filter(b=>!b.isValid).map(b=>b.name),parts:rows}})()`)
    const head=blocks+".find(b=>b.name==='core/heading'&&b.attributes.level===1)"
    const update=value=>js(`wp.data.dispatch('core/block-editor').updateBlockAttributes(${head}.clientId,{content:${JSON.stringify(value)}});wp.data.dispatch('core/editor').savePost().then(()=>true)`)
    const original=fixture.sections.find(s=>s.key==='hero').title
    try{await update('Verifica editor nativo');await goto(editURL,ready);assert.ok(await js(`wp.blocks.serialize([${head}]).includes('Verifica editor nativo')`));await goto(wp,"document.querySelector('h1')?.innerText==='Verifica editor nativo'")}
    finally{await goto(editURL,ready);await update(original)}
    await goto(wp,`document.querySelector('h1')?.innerText===${JSON.stringify(original)}`)
    proof.gutenberg={version:install.version,...checks,saveReloadFrontendRestore:true}
    await writeFile(state+'/smoke/universal-outputs.json',JSON.stringify(proof,null,2))
    assert.deepEqual(checks.invalid,[]);assert.equal(checks.parts.length,2);assert.ok(checks.parts.every(p=>!p.invalid.length&&p.images>0),JSON.stringify(checks.parts));return
  }
  if(phase==='builder-outputs'||phase==='builder-restore-heading'){
    const fixture=JSON.parse(await readFile(state+'/smoke/builder-accept.json','utf8'))
    const published=(await readFile(state+'/commercial-project','utf8')).trim(),milano=(await readFile(state+'/p0-project','utf8')).trim()
    const proof={product,pages:[],preserved:{}}
    for(const [name,id,head,pub] of [['milano',milano,3,0],['original',published,4,2]]){
      const shape=await js(`fetch('/api/projects/${id}').then(r=>r.json()).then(p=>[p.revision,p.publishedRevision])`)
      assert.deepEqual(shape,[head,pub]);proof.preserved[name]=shape
    }
    await call('Network.enable')
    if(phase==='builder-outputs')for(const [name,base] of [['hosted',config.SiteOrigin+'/s/'+fixture.project+'/'],['html','http://127.0.0.1:9742/'],['wordpress','http://127.0.0.1:9743/']]){
      await call('Network.setBlockedURLs',{urls:name==='html'?['*alphabeta.localhost*']:[]})
      await dims(390);await goto(base,"!!document.querySelector('#home-services .wp-block-post-template,#home-services [data-part=items]')&&!!document.querySelector('.ab-logos img')")
      const geometry=await js(`(()=>{
        const services=document.querySelector('#home-services'),cards=services.querySelector('[data-part=items],.wp-block-post-template')
        const logo=document.querySelector('.ab-logos img')
        return {title:document.querySelector('#home-hero h1').innerText,hrefs:[...cards.children].map(c=>c.href||c.querySelector('a')?.href),
          weight:getComputedStyle(services.querySelector('h2')).fontWeight,spacing:getComputedStyle(services).paddingTop,
          rail:services.classList.contains('ab-rail')||services.dataset.layout==='rail',overflow:document.documentElement.scrollWidth>innerWidth,
          logo:logo.alt,photo:!!logo.naturalWidth,details:!!document.querySelector('#home-hero .ab-secondary')}
      })()`)
      assert.equal(geometry.title,'Assistenza su misura');assert.equal(geometry.hrefs.length,6)
      assert.equal(geometry.weight,'600',name);assert.equal(geometry.spacing,'24px',name)
      assert.ok(geometry.rail&&!geometry.overflow&&geometry.photo&&geometry.details,JSON.stringify({name,geometry}))
      assert.equal(geometry.logo,'Immagine di prova')
      const destinations=[]
      for(const link of geometry.hrefs){
        await goto(link,"!!document.querySelector('h1')")
        await wait("!!document.querySelector('.ab-language select')")
        await js("(()=>{const language=document.querySelector('.ab-language select');language.value='it';language.dispatchEvent(new Event('change'))})()")
        const route=await js("({heading:document.querySelector('h1').innerText,status:performance.getEntriesByType('navigation')[0].responseStatus})")
        assert.equal(route.status,200);destinations.push(route.heading)
      }
      assert.equal(new Set(destinations).size,6)
      if(proof.pages.length)assert.deepEqual(destinations,proof.pages[0].destinations,name+' service titles')
      proof.pages.push({name,geometry,destinations})
    }
    const base='http://127.0.0.1:9743',qa=state+'/builder-release-wp'
    const install=JSON.parse(await readFile(qa+'/result.json','utf8')),password=await readFile(qa+'/login.txt','utf8')
    await dims(1440);await goto(base+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(password)};document.querySelector('#loginform').requestSubmit()`)
    await wait("!!document.querySelector('#wpadminbar')")
    const url=base+'/wp-admin/post.php?post='+install.id+'&action=edit',ready="window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0"
    await goto(url,ready)
    const tree="(function flat(xs){return xs.flatMap(b=>[b,...flat(b.innerBlocks)])})(wp.data.select('core/block-editor').getBlocks())"
    const check=await js(`({invalid:${tree}.filter(b=>!b.isValid).map(b=>b.name),count:${tree}.length,logos:${tree}.filter(b=>b.name==='core/image'&&b.attributes.alt==='Immagine di prova').length})`)
    assert.deepEqual(check.invalid,[]);assert.equal(check.logos,1)
    const selectHeading=tree+".find(b=>b.name==='core/heading'&&b.attributes.level===1)"
    const update=async value=>js(`wp.data.dispatch('core/block-editor').updateBlockAttributes(${selectHeading}.clientId,{content:${JSON.stringify(value)}});wp.data.dispatch('core/editor').savePost().then(()=>true)`)
    const headingText=()=>js(`new DOMParser().parseFromString(wp.blocks.serialize([${selectHeading}]),'text/html').querySelector('h1').textContent`)
    const original='Assistenza su misura'
    if(phase==='builder-restore-heading'){await update(original);await goto(base,"document.querySelector('#home-hero h1')?.innerText==='Assistenza su misura'");return}
    assert.equal(await headingText(),original)

    try{
      await update('Verifica del titolo');await goto(url,ready);assert.equal(await headingText(),'Verifica del titolo')
      await goto(base,"document.querySelector('#home-hero h1')?.innerText==='Verifica del titolo'")
    }finally{
      await goto(url,ready);await update(original)
    }
    await goto(base,"document.querySelector('#home-hero h1')?.innerText==='Assistenza su misura'")
    proof.wordpress={...check,version:install.version,savedReloadedAndRestored:true}
    await writeFile(state+'/smoke/builder-outputs.json',JSON.stringify(proof,null,2));return
  }
  if(phase==='builder-tools'){
    const id=(await readFile(state+'/builder-project','utf8')).trim()
    await editor(id)
    const beginning=await js('saved.revision'),proof={product}
    const click=selector=>js(`document.querySelector(${JSON.stringify(selector)}).click();queue.then(()=>true)`)
    const action=async label=>{await js(`(()=>{const advanced=[...document.querySelectorAll('#inspector details')].find(d=>d.firstChild.textContent==='Section actions');advanced.open=true;[...advanced.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(label)}).click();return queue.then(()=>true)})()`)}
    const go=id=>click('#tree [data-section="'+id+'"]')
    await go('home-process');await action('Duplicate');const copy=await js("currentPage().sections[currentPage().sections.findIndex(b=>b.id==='home-process')+1].id")
    assert.notEqual(copy,'home-process');await go(copy)
    const pos=()=>js("currentPage().sections.findIndex(b=>b.id===selected)")
    const index=await pos();await action('Move up');assert.equal(await pos(),index-1)
    await action('Hide');assert.ok(await js('block().hidden'));await action('Show');assert.ok(!await js('block().hidden'))
    await action('Remove');assert.equal(await js(`currentPage().sections.some(b=>b.id===${JSON.stringify(copy)})`),false)
    await click('#undo');await go(copy);assert.equal(await js('block().type'),'process')
    await go('site-footer');await click('#changeLayout');await click('[data-choice=columns]')
    await wait("!$('applyChoice').disabled");await click('#applyChoice')
    assert.equal(await js("block().style.footerLayout"),'columns')
    await click('#tree [data-type=header]');await click('#changeLayout');await click('[data-choice=capsule]')
    await wait("!$('applyChoice').disabled");await click('#applyChoice');assert.equal(await js("block().style.menu"),'capsule')
    await wait("!!frame.contentDocument?.querySelector('#home-hero h1')")
    const ink=await js("getComputedStyle(frame.contentDocument.documentElement).getPropertyValue('--color-accent')")
    await click('.night');await still();await capture('builder-appearance')
    assert.equal(await js("getComputedStyle(frame.contentDocument.documentElement).getPropertyValue('--color-accent')"),ink)
    await click('.night');await click('#expand');await wait("document.body.classList.contains('full-preview')")
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await wait("!document.body.classList.contains('full-preview')")
    await click('#exports summary')
    proof.downloads=await js("Promise.all([...document.querySelectorAll('#downloads a')].map(async a=>{const r=await fetch(a.href);return {label:a.textContent,status:r.status,type:r.headers.get('content-type')}}))")
    assert.ok(proof.downloads.length===3&&proof.downloads.every(d=>d.status===200))
    for(const width of [390,768,1440]){
      await dims(width);await click('.mobile-nav [data-panel=outline]');await click('#browse')
      assert.ok(await js("document.documentElement.scrollWidth<=innerWidth&&$('catalog').getBoundingClientRect().right<=innerWidth"))
      await click('#cancelBottom')
    }
    await editor(id);assert.equal(await js('saved.revision'),beginning)
    await writeFile(state+'/smoke/builder-tools.json',JSON.stringify({...proof,revision:beginning,sectionActions:true,sharedParts:true,fullPreview:true,appearance:true},null,2));return
  }
  if(phase==='builder-delivery'){
    const id=(await readFile(state+'/p0-project','utf8')).trim()
    await editor(id)
    const revision=await js('saved.revision')
    const atlas=await js("fetch('/builder-previews.webp').then(r=>r.blob()).then(createImageBitmap).then(i=>({width:i.width,height:i.height,entries:previewKeys.length}))")
    assert.equal(atlas.width,1536);assert.equal(atlas.height,112*Math.ceil(atlas.entries/8))
    const manifest=JSON.parse(await readFile(state+'/smoke/builder-thumbnails.json','utf8'))
    assert.deepEqual(await js('previewKeys'),manifest)
    await goto(origin+'/preview/'+id+'/',"!!document.querySelector('#home-hero h1')")
    const heading=await js("document.querySelector('#home-hero h1').innerText")
    await goto(pathToFileURL(path.resolve('evidence/visual-editor/index.html')).href,"!!document.querySelector('#comparison')")
    const comparisons=[]
    for(const view of ['1440','768','390','xx','picker']){
      await js(`choice.value=${JSON.stringify(view)};choice.dispatchEvent(new Event('change'))`)
      await wait("[...document.images].every(i=>i.complete&&i.naturalWidth>0)")
      comparisons.push(await js("[...document.images].map(i=>[i.alt,i.naturalWidth,i.naturalHeight])"))
    }
    await writeFile(state+'/smoke/builder-delivery.json',JSON.stringify({product,revision,heading,atlas,comparisons},null,2));return
  }
  if(phase==='builder-thumbnails'){
    await editor((await readFile(state+'/builder-project','utf8')).trim())
    const shots=[]
    async function take(key){
      await wait("['Preview only','Current layout','Optional section','Shared section · Edits apply across all pages.'].includes($('sampleStatus').textContent)||$('sampleStatus').textContent.startsWith('Optional ·')")
      await js("Promise.all([...sample.contentDocument.images].filter(i=>i.offsetWidth).map(i=>i.decode().catch(()=>{}))).then(()=>true)")
      const box=await js("(()=>{const r=sample.getBoundingClientRect(),node=sample.contentDocument.querySelector('[data-ab-section='+CSS.escape(candidate.section||selected)+']'),scale=r.width/viewport;return {x:r.x,y:r.y,width:r.width,height:Math.max(12,Math.min(r.height,node.offsetHeight*scale,r.width*.65))}})()")
      const shot=await call('Page.captureScreenshot',{format:'jpeg',quality:85,clip:{...box,scale:1}})
      await writeFile(state+'/smoke/thumb-'+key+'.jpg',Buffer.from(shot.data,'base64'));shots.push(key)
    }
    await press('browse')
    const options=await js("choices.map(c=>c.id)")
    for(const id of options){
      await js("document.querySelector('[data-choice="+id+"]').click()")
      await take('section-'+id)
    }
    await press('cancelBottom')
    // Layout swatches use the same recipe engine as the live preview.
    for(const type of ['hours','reviews','map','partner-logos']){
      if(await js(`blocks().some(b=>b.type===${JSON.stringify(type)}&&!b.hidden)`))continue
      await press('browse')
      await js(`document.querySelector('[data-choice="${type}"]').click()`)
      await wait("!$('applyChoice').disabled")
      await press('applyChoice')
    }
    const sections=await js("blocks().filter(b=>!b.hidden).map(b=>({id:b.id,type:b.type}))")
    const seen=new Set()
    for(const b of sections){
      if(seen.has(b.type))continue
      seen.add(b.type);await js("select("+JSON.stringify(b.id)+")")
      if(!await js("!!$('changeLayout')"))continue
      await press('changeLayout')
      const ids=await js("choices.map(c=>c.id)")
      for(const id of ids){
        await js("document.querySelector('[data-choice="+id+"]').click()")
        await take(b.type+'-'+id)
      }
      await press('cancelBottom')
    }
    await writeFile(state+'/smoke/builder-thumbnails.json',JSON.stringify(shots));return
  }
  if(phase==='builder-geometry'){
    await editor((await readFile(state+'/builder-project','utf8')).trim())
    for(const w of [1440,768,390]){
      await dims(w);await js("document.querySelector('[data-width=\""+(w===1440?'100%':w+'px')+"\"]').click()");await still()
      console.log(w,await js("({w:innerWidth,scroll:document.documentElement.scrollWidth,items:[...document.querySelectorAll('body *')].filter(e=>e.offsetWidth&&e.getBoundingClientRect().right>innerWidth+1).slice(0,15).map(e=>[e.tagName,e.id,e.className,Math.round(e.getBoundingClientRect().right)])})"))
    }
    return
  }
  if(phase==='builder-accept'){
    const name='Editor acceptance · Milwaukee'
    const created=await js(`fetch('/api/projects').then(r=>r.json()).then(rows=>rows.find(p=>p.name===${JSON.stringify(name)})||fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:${JSON.stringify(name)},requestId:'builder-accept-'+crypto.randomUUID(),prompt:'Name: Garage Milwaukee; Auto repair; City: Milwaukee; Services: diagnosi, freni, gomme, tagliando, clima, olio; Goal: estimate'})}).then(r=>r.json()))`)
    assert.equal(created.name,name)
    await writeFile(state+'/builder-project',created.projectId)
    await editor(created.projectId)
    const click=async selector=>js(`document.querySelector(${JSON.stringify(selector)}).click();queue.then(()=>true)`)
    const choose=async id=>{
      await click('[data-choice="'+id+'"]')
      try{await wait("!document.getElementById('applyChoice').disabled")}catch(e){throw Error(id+' preview: '+await js("JSON.stringify([$('sampleStatus').textContent,candidate?.id,choiceMode,previewVersion,catalog.open])")+e.message)}
      assert.equal(await js("sample.contentDocument.querySelectorAll('[data-ab-section]').length>0"),true)
    }
    const layout=async id=>{await click('#changeLayout');await choose(id);await click('#applyChoice')}
    if(await js('saved.revision>1')){await press('original');await press('save')}
    const base=await js('saved.revision')
    const proof={project:created.projectId,base}

    await click('#browse')
    proof.library=await js("[...document.querySelectorAll('#choices [data-choice]')].map(b=>b.textContent)")
    for(const name of ['Partner Logos','Promotion','Customer Concerns','Why Choose Us','Trust Signals','Final CTA'])assert.ok(proof.library.includes(name))
    await js("$('findSection').value='concerns';$('findSection').dispatchEvent(new Event('input'))")
    await choose('concerns');await capture('builder-library');await click('#applyChoice')
    assert.equal(await js('block().purpose'),'concerns')
    await click('#browse');await choose('partner-logos');await click('#applyChoice')
    await click('[data-tab="Media Studio"]');await js("const add=$('inspector').querySelector('.property-group:not([hidden]) details');add.open=true;add.querySelector('.photo-choices button').click();queue.then(()=>true)")
    assert.equal(await js('block().media.length'),1)
    await set('Caption','Immagine di prova');await layout('logo-grid')
    proof.logo=await js('({id:block().id,asset:block().media[0].asset})')
    await click('#undo');await click('#redo')
    await click('#tree [data-section="home-hero"]')
    const original=await js('JSON.stringify(block().content)')
    await click('#changeLayout');await choose('split');await capture('builder-layout')
    await click('#cancelBottom');assert.equal(await js('block().layout.mode'),'marketing')
    await layout('split');assert.equal(await js('JSON.stringify(block().content)'),original)
    await click('#changeLayout');await wait("!$('resetLayout').disabled");await click('#resetLayout');await wait("!$('applyChoice').disabled");await click('#applyChoice')
    assert.equal(await js('block().layout.mode'),'marketing')
    await click('#undo');assert.equal(await js('block().layout.mode'),'split')
    await set('title','Assistenza su misura');await click('[data-tab="Media Studio"]')
    await js("const panel=$('inspector').querySelector('[data-field=Caption]').closest('details');panel.open=true;panel.querySelector('.photo-choices [aria-pressed=false]').click();queue.then(()=>true)")
    await set('presentation','video');await wait("!!frame.contentDocument.querySelector('#home-hero video')");await click('[data-tab="Media Studio"]')
    const file=await call('Runtime.evaluate',{expression:"document.querySelector('#inspector input[accept=\"video/mp4\"]')"})
    await call('DOM.setFileInputFiles',{objectId:file.result.objectId,files:[path.resolve('automotive/src/assets/workshop-meter.mp4')]})
    await wait("block().content.clip.startsWith('video-')");await wait("document.querySelector('.clip-preview')?.src.startsWith('data:video/mp4')")
    await click('#undo');await click('#undo');proof.videoPreview=true
    proof.photo=await js('block().media[0].asset')
    await click('#tree [data-section="home-services"]')
    const links=()=>js("Array.from(frame.contentDocument.querySelectorAll('#home-services a[data-item-id]'),a=>a.getAttribute('href'))")
    await wait("frame.contentDocument.querySelectorAll('#home-services a[data-item-id]').length===6")
    const before=await links()
    await layout('rail');await wait("!!frame.contentDocument.querySelector('#home-services[data-layout=rail]')")
    assert.deepEqual(await links(),before);proof.services=before
    await click('[data-tab=Layout]');await set('Mobile section spacing','compact');await click('[data-tab=Appearance]');await set('Heading weight','semibold')
    await click('#designTab');await set('Heading scale','clamp(2.5rem,4.5vw,4.6rem)');await set('color-accent','#704838');await js("const rhythm=$('theme').querySelector('[data-field=\"Section spacing\"]');rhythm.value='clamp(2rem,4vw,4rem)';rhythm.dispatchEvent(new Event('change'));queue.then(()=>true)")
    assert.equal(await js("draft.theme['ab-rhythm']"),'clamp(2rem,4vw,4rem)');await click('#save');await editor(created.projectId);assert.equal(await js('saved.revision'),base+1)
    assert.equal(await js("saved.pages[0].sections.find(b=>b.type==='hero').media[0].asset"),proof.photo)
    await click('#tree [data-section="home-hero"]');await set('title','Revisione temporanea');await click('#save')
    await js(`$('history').value='${base+1}'`);await click('#restore');await click('#save')
    assert.equal(await js("block().content.title"),'Assistenza su misura')
    await click('#publish');assert.equal(await js('saved.publishedRevision'),base+3)
    await js("$('page').value='services';$('page').dispatchEvent(new Event('change'))")
    await wait("frame.contentDocument.querySelector('[data-ab-section]')&&page==='services'")
    proof.viewport=[]
    for(const w of [1440,768,390]){
      await dims(w);await click('[data-width="'+(w===1440?'100%':w+'px')+'"]');await still()
      const size=await js("({viewport:innerWidth,canvas:frame.contentWindow.innerWidth,overflow:document.documentElement.scrollWidth>innerWidth})")
      assert.equal(size.canvas,w);assert.equal(size.overflow,false);proof.viewport.push(size)
    }
    await click('.mobile-nav button[data-panel=outline]')
    await click('#browse');await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
    await wait("!$('catalog').open && document.activeElement.id==='browse'");proof.focus=await js('document.activeElement.id');assert.equal(proof.focus,'browse')
    await writeFile(state+'/smoke/builder-accept.json',JSON.stringify({product,...proof},null,2));return
  }
  if(phase==='builder-before'||phase==='builder-after'){
    await editor((await readFile(state+'/p0-project','utf8')).trim())
    for(const w of [1440,768,390]){
      await dims(w);if(phase==='builder-after')await js(`[...document.querySelectorAll('[data-width]')].find(b=>b.dataset.width===${JSON.stringify(w===1440?'100%':w+'px')}).click()`);await still();await capture(phase+'-'+w)
    }
    return
  }
  if(phase==='p0-review'){
    const qa=state+'/p0-final-wp',base='http://127.0.0.1:9731'
    const fixture=JSON.parse(await readFile(qa+'/result.json','utf8'))
    const password=await readFile(qa+'/login.txt','utf8')
    await goto(base+'/wp-login.php',"!!document.querySelector('#user_login')")
    await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(password)};document.querySelector('#loginform').requestSubmit()`)
    await wait("!!document.querySelector('#wpadminbar')")
    await goto(base+'/wp-admin/post.php?post='+fixture.id+'&action=edit',"window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0")
    const blocks=await js(`(()=>{
      const flat=xs=>xs.flatMap(b=>[b,...flat(b.innerBlocks)])
      const items=flat(wp.data.select('core/block-editor').getBlocks())
      return {total:items.length,invalid:items.filter(b=>!b.isValid).map(b=>b.name),types:[...new Set(items.map(b=>b.name))]}
    })()`)
    assert.deepEqual(blocks.invalid,[])
    assert.ok(['core/query','core/image','core/heading','core/details','core/button'].every(type=>blocks.types.includes(type)))
    await goto(pathToFileURL(path.resolve('evidence/milano-p0/index.html')).href,"!!document.querySelector('#format')")
    const comparisons=[]
    for(const format of ['hosted','html','wordpress']){
      for(const width of [1440,390]){
        await js(`document.querySelector('#format').value='${format}';document.querySelector('#width').value='${width}';document.querySelector('#width').dispatchEvent(new Event('change'))`)
        const sizes=await js("Promise.all([...document.images].map(async i=>{await i.decode();return [i.naturalWidth,i.naturalHeight]}))")
        assert.ok(sizes.length===2&&sizes.every(([w,h])=>w===width&&h>width))
        comparisons.push({format,width,sizes})
      }
    }
    await writeFile(state+'/smoke/p0-review.json',JSON.stringify({product,blocks,comparisons},null,2))
    return
  }
  if(['p0-before','p0-after','p0-preserved'].includes(phase)){
    const after=phase==='p0-after'
    const id=(await readFile(after?state+'/p0-project':projectFile,'utf8')).trim()
    const home=after?origin+'/preview/'+id+'/':config.SiteOrigin+'/s/'+id+'/'
    const formats=phase==='p0-preserved'?[['hosted',home]]:[['hosted',home],['html','http://127.0.0.1:'+(after?9730:9720)+'/'],['wordpress','http://127.0.0.1:'+(after?9731:9721)+'/']]
    const records=[]
    await call('Network.enable')
    for(const [format,url] of formats){
      await call('Network.setBlockedURLs',{urls:format==='html'?['*alphabeta.localhost*']:[]})
      for(const width of [1440,390]){
        await dims(width)
        await goto(url,"!!document.querySelector('#home-services')&&!!document.querySelector('.ab-language select')")
        await js("const lang=document.querySelector('.ab-language select');lang.value='it';lang.dispatchEvent(new Event('change'));document.querySelector('.ab-preferences')?.click()")
        const decline="[...document.querySelectorAll('[role=dialog] button,.ab-consent button')].find(b=>b.offsetWidth&&b.textContent.trim()==='Rifiuta')"
        await wait('!!('+decline+')');await js('('+decline+').click()')
        await js("Promise.all([...document.images].filter(i=>!i.closest('.leaflet-container')).map(async i=>{i.loading='eager';await i.decode()})).then(()=>true)")
        await js("document.querySelector('[data-ab-location]')?.scrollIntoView({behavior:'instant'})")
        await wait("[...document.querySelectorAll('.leaflet-tile-loaded')].some(i=>i.naturalWidth)")
        if(after)await wait("[...document.querySelectorAll('.leaflet-tile')].every(i=>i.complete)&&getComputedStyle(document.querySelector('.leaflet-tile-loaded')).opacity==='1'")
        await js("window.scrollTo({top:0,behavior:'instant'})");await still()
        const metrics=await js(`(()=>{const el=s=>document.querySelector(s),h=el('#home-hero h1'),grid=el('#home-services [data-part=items],#home-services .wp-block-post-template');return {width:innerWidth,height:document.documentElement.scrollHeight,overflow:document.documentElement.scrollWidth>innerWidth,title:h.innerText,headingPx:getComputedStyle(h).fontSize,bodyPx:getComputedStyle(el('#home-hero .ab-feature-copy>p:not(.ab-kicker)')).fontSize,cardPx:getComputedStyle(grid.querySelector('h3')).fontSize,cards:grid.children.length,links:[...grid.children].map(c=>c.getAttribute('href')||c.querySelector('a')?.getAttribute('href')),photos:[...document.querySelectorAll('#home-hero img,#home-services img,#home-gallery img')].map(i=>({src:i.currentSrc,alt:i.alt})),gallery:el('#home-gallery').querySelectorAll('figure').length}})()`)
        assert.ok(!metrics.overflow&&metrics.cards===6)
        if(after){assert.ok(parseFloat(metrics.headingPx)<=(width===390?48:76));assert.ok(parseFloat(metrics.bodyPx)>=16);assert.equal(metrics.gallery,3);assert.ok(metrics.links.every(Boolean))}
        records.push({format,...metrics})
        const box=(await call('Page.getLayoutMetrics')).cssContentSize
        const file=state+'/smoke/'+phase+'-'+format+'-'+width
        const shot=await call('Page.captureScreenshot',{format:'jpeg',quality:87,captureBeyondViewport:true,clip:{x:0,y:0,width,height:box.height,scale:1}})
        await writeFile(file+'.jpg',Buffer.from(shot.data,'base64'))
        if(after){
          assert.equal(new Set(metrics.photos.map(p=>p.src)).size,10)
          const captions=await js("[...document.querySelectorAll('#home-gallery figcaption')].map(c=>({text:c.innerText,height:c.offsetHeight,width:c.offsetWidth,clip:getComputedStyle(c).clipPath}))")
          assert.ok(captions.length===3&&captions.every(c=>c.text&&c.height>12&&c.width>90&&c.clip==='none'))
          const wp=format==='wordpress'
          if(width===390){
            const toggle=wp?'.wp-block-navigation__responsive-container-open':'button[aria-label="Apri menu"]'
            const close=wp?'.wp-block-navigation__responsive-container-close':'button[aria-label="Chiudi menu"]'
            await js('document.querySelector('+JSON.stringify(toggle)+').click()')
            await wait('document.querySelector('+JSON.stringify(close)+')?.offsetWidth>0')
            await js('document.querySelector('+JSON.stringify(close)+').click()')
          }
          const check=await js(`(()=>{
            const faq=document.querySelector('#home-faq summary,#home-faq button[aria-expanded]')
            faq.click()
            return {faqOpen:!!(faq.closest('details')?.open||faq.getAttribute('aria-expanded')==='true'),directions:[...document.querySelectorAll('a')].find(a=>a.textContent.includes('Indicazioni stradali'))?.href,
              quote:document.querySelector('#home-hero .ab-feature-copy a').href,services:document.querySelector('#home-hero a.ab-secondary,#home-hero .ab-secondary a').href}
          })()`)
          if(!check.faqOpen)check.faqOpen=await js("!!document.querySelector('#home-faq details[open],#home-faq button[aria-expanded=true]')")
          assert.ok(check.faqOpen&&check.directions?.startsWith('https://'))
          const routes=[]
          for(const link of [...metrics.links,check.services,check.quote]){
            await goto(new URL(link,url).href,"!!document.querySelector('main h1,.wp-site-blocks h1')")
            const info=await js("({title:document.querySelector('h1').innerText,status:performance.getEntriesByType('navigation')[0].responseStatus})")
            assert.ok(info.title&&info.status===200)
            routes.push(info)
          }
          await wait("!!document.querySelector('form textarea')")
          Object.assign(records.at(-1),{captions,routes,quoteForm:true,faqOpen:check.faqOpen,directions:check.directions,mobileMenu:width===390})
        }
        await writeFile(state+'/smoke/'+phase+'.json',JSON.stringify({product,records},null,2))
      }
    }
    return
  }
  if(['before','historical'].includes(phase)){
    const prior=(await readFile(state+'/launch-project','utf8')).trim()
    await editor(prior);await js("select('home-hero')");await still();await capture('commercial-'+phase+'-editor')
    const measures=[]
    for(const w of [1440,768,390]){
      await dims(w);await goto(config.SiteOrigin+'/s/'+prior+'/',"!!document.querySelector('#home-hero video')")
      await js("document.querySelector('.ab-preferences').click()")
      await js("[...document.querySelectorAll('[role=dialog] button')].at(0)?.click()")
      await still();await capture('commercial-'+phase+'-hero-'+w)
      measures.push(await js("(()=>{const h=document.querySelector('#home-hero h1'),m=h.getBoundingClientRect(),s=getComputedStyle(h);return [innerWidth,m.x,m.y,m.width,m.height,s.color,s.fontFamily,s.fontSize,h.textContent]})()"))
    }
    if(phase==='historical')assert.deepEqual(measures,JSON.parse(await readFile(state+'/smoke/commercial-before.json')).measures)
    return result(phase,{measures})
  }
  if(phase==='owner'){
    let id=await readFile(projectFile,'utf8').catch(()=>'')
    const prompt='Name: Autojolly Milano; Officina a Lambrate; City: Milano; Services: diagnosi, freni, gomme, tagliando, clima, olio; Goal: estimate; Coordinates: 45.4877974,9.241994; Headline: La tua auto, a Lambrate.'
    if(!id){
      await goto(origin+'/#generate',"!!document.querySelector('#create textarea')")
      await js("document.querySelector('#create textarea').value="+JSON.stringify(prompt)+";document.querySelector('#create').requestSubmit()")
      await wait("!!document.querySelector('#status a')")
      id=await js("document.querySelector('#status a').pathname.split('/')[2]")
      await writeFile(projectFile,id)
    }
    await editor(id);assert.equal(await js('saved.data.designEdition'),2)
    if(await js('saved.revision')===1){
      await js("select('home-hero')")
      await set('body','Dalla spia sul cruscotto alla frenata irregolare, scegli il controllo e prepara le informazioni da portare in officina.')
      await set('presentation','video');await set('Second button destination','services')
      await set('info','Via Crescenzago 23, 20134 Milano · 02 215 8466')
      await set('trust','Assistenza multimarca · Milano Lambrate')
      for(const [selector,file] of [['image/jpeg,image/png','automotive/src/assets/photos/atelier-bench.jpg'],['video/mp4','automotive/src/assets/workshop-meter.mp4']]){
        const {root}=await call('DOM.getDocument')
        const {nodeId}=await call('DOM.querySelector',{nodeId:root.nodeId,selector:'#inspector input[accept="'+selector+'"]'})
        await call('DOM.setFileInputFiles',{nodeId,files:[path.resolve(file)]})
        await wait(selector==='video/mp4'?"block().content.clip.startsWith('video-')":"block().media[0].asset.startsWith('image-')")
      }
      await js("select('home-services')");await mode('bento');await mode('compare');await press('undo')
      assert.equal(await js('block().layout.mode'),'bento')
      await set('Service icon','wheel');await set('Card opens','estimate')
      await js("document.querySelector('#tree [data-type=footer]').click()")
      await set('address','Via Crescenzago 23, 20134');await set('phone','02 215 8466')
      await set('openingHours','Lun–ven 08:00–12:00 e 14:00–18:00 · Sab 09:00–12:00 · Dom chiuso')
      await set('specialties','Diagnosi · Freni · Pneumatici')
      await js("showDesign(true)")
      await set('color-ink','#172b3b');await set('color-accent','#864028')
      await set('font-display','Georgia, serif');await set('Heading weight','400')
      await set('Grid spacing','1.75rem');await set('Body line height','1.75')
      await press('save');assert.equal(await js('saved.revision'),2,await js('status.textContent'))
    }
    await editor(id)
    if(await js('saved.revision')===2){
      await js("select('home-hero')");await set('title','Revisione di prova');await press('save')
    }
    if(await js('saved.revision')===3){
      await js("document.querySelector('#history').value='2'")
      await press('restore');assert.equal(await js("draft.pages[0].sections[0].content.title"),'La tua auto, a Lambrate')
      await press('save');await js("document.querySelector('#history').value='2';document.querySelector('#history').dispatchEvent(new Event('change'))")
      await press('publishRevision')
    }
    assert.equal(await js('saved.publishedRevision'),2)
    assert.equal(await js('saved.revision'),4)
    await js("select('home-services',true)")
    await wait("!!"+frame+".querySelector('[data-layout=bento]')")
    await capture('commercial-after-editor')
    await goto(origin,"!!document.querySelector('#projects li')")
    await capture('commercial-after-dashboard')
    return result('owner',{id,prompt,head:4,published:2,upload:true,cardEdit:true,undo:true,restore:true,customPalette:true})
  }
  if(phase==='controls'){
    const id=(await readFile(projectFile,'utf8')).trim()
    await editor(id)
    const section=type=>js("document.querySelector('#tree [data-type="+type+"]').click()")
    await section('services')
    const original=await js('JSON.stringify([block().id,block().content,draft.data.services])')
    for(const layout of ['compare','rail','alternating','four-up','bento']){
      await mode(layout);await wait("!!"+frame+".querySelector('[data-layout="+layout+"]')")
      assert.equal(await js('JSON.stringify([block().id,block().content,draft.data.services])'),original)
      if(layout==='rail'){
        await press('expand')
        await wait("!!"+frame+".querySelector('.ab-rail-controls button:last-child')")
        await js(frame+".querySelector('.ab-rail-controls button:last-child').focus()")
        for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:type==='keyDown'?'\r':''})
        await wait(frame+".querySelector('[data-layout=rail] [data-part=items]').scrollLeft>8")
        await press('expand')
      }
    }
    await press('expand')
    await wait(frame+".readyState==='complete'")
    const link=await js(frame+".querySelector('#home-services [data-item-id]').outerHTML.slice(0,500)")
    assert.ok(link.includes('estimate.html'),link)
    await js(frame+".querySelector('#home-services [data-item-id]').click()");await wait("page==='estimate'")
    await press('expand');await js("document.getElementById('page').value='home';document.getElementById('page').dispatchEvent(new Event('change'))")
    await section('services')
    await set('Service row heights','equal');await wait("!!"+frame+".querySelector('.design-gridRows-equal')")
    await section('process');await mode('timeline');await section('gallery');await mode('spread')
    await section('header');await set('Navigation layout','capsule');await set('Header position','overlay')
    await wait("!!"+frame+".querySelector('.design-headerPosition-overlay')")
    await section('footer');await set('Footer invitation','hidden')
    await wait(frame+".querySelector('.design-footerAction-hidden .ab-footer-invite')?.offsetHeight===0")
    await section('map');for(const style of ['wide','dark','split'])await set('Map arrangement',style)
    await section('hero')
    for(const layout of ['original','split','centered','spotlight','immersive','marketing']){await mode(layout);await wait("!!"+frame+".querySelector('#home-hero[data-layout="+layout+"]')")}
    await mode('cinema')
    await wait("!!"+frame+".querySelector('.design-height-screen video')")
    let undoCount=0
    while(await js('dirty()')&&undoCount++<40)await press('undo')
    assert.equal(await js('dirty()'),false)
    await editor(id);assert.equal(await js('saved.revision'),4);assert.equal(await js('saved.publishedRevision'),2)
    for(const w of [1440,768,390]){
      await dims(w);await goto(origin+'/#workspace',"!!document.querySelector('#projects li')")
      await capture('commercial-dashboard-'+w)
      await editor(id);await section('services')
      if(w===390)await js("showPanel('outline')")
      await capture('commercial-editor-'+w)
    }
    await goto(origin,"!!document.querySelector('.night')")
    const before=await js('document.documentElement.dataset.appearance')
    await js("document.querySelector('.night').click()")
    await goto(origin,"!!document.querySelector('.night')");assert.notEqual(await js('document.documentElement.dataset.appearance'),before)
    await js("document.querySelector('.night').click()")
    await goto(origin+'/preview/'+id+'/',"!!document.querySelector('#home-hero h1')")
    for(const kind of ['catalog','appointment']){
      const fixture=(await readFile(state+'/'+kind+'-project','utf8')).trim()
      await goto(config.SiteOrigin+'/s/'+fixture+'/',"!!document.querySelector('main h1')")
      assert.deepEqual(await js("JSON.parse(document.querySelector('#website-document').textContent)"),JSON.parse(await readFile(state+'/'+kind+'-published-baseline.json')))
    }
    await goto(origin,"!!document.querySelector('#projects')")
    await js("document.querySelector('form[action=\"/logout\"]').requestSubmit()");await wait("!!document.querySelector('[name=password]')")
    const password=await readFile(state+'/reader.txt','utf8')
    await js("document.querySelector('[name=user]').value='qa-reader';document.querySelector('[name=password]').value="+JSON.stringify(password)+";document.forms[0].requestSubmit()")
    await wait("!!document.getElementById('projects')")
    for(const suffix of ['','/revisions/2','/export/html','/export/wordpress','/export/project'])assert.equal(await js("fetch("+JSON.stringify('/api/projects/'+id+suffix)+").then(r=>r.status)"),404)
    return result('controls',{railKeyboard:true,previewCardDestination:true,heroLayouts:7,stableCardIdentity:true,footerToggle:true,header:true,map:true,cinema:true,rowHeights:true,themePersistence:true,preview:true,catalogAndAppointmentPreserved:true,readerDenied:404})
  }
  if(phase==='structure'){
    const id=(await readFile(projectFile,'utf8')).trim()
    await editor(id);await wait(frame+".readyState==='complete'")
    const count=await js('currentPage().sections.length')
    const heading=frame+".querySelector('#home-hero h1')"
    await js(heading+".click()");assert.equal(await js('selected'),'home-hero')
    await js(heading+".dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));true")
    await wait(heading+".isContentEditable");await js("const liveHeading="+heading+";liveHeading.innerText='Anteprima modifica';liveHeading.blur();queue.then(()=>true)")
    assert.equal(await js('block().content.title'),'Anteprima modifica')
    await press('undo')
    await js("document.querySelector('#kind').value='text'");await press('add')
    const added=await js('selected');assert.equal(await js('currentPage().sections.length'),count+1)
    const action=label=>js("[...document.querySelectorAll('#inspector button')].find(b=>b.textContent==="+JSON.stringify(label)+").click();queue.then(()=>true)")
    await action('Duplicate');assert.equal(await js('currentPage().sections.length'),count+2)
    await action('Hide');assert.equal(await js('block().hidden'),true);await action('Show')
    await js("(()=>{const source=document.querySelector('#tree [aria-current=true]'),dest=document.querySelector('#tree [data-type=services]'),data=new DataTransfer();source.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:data}));dest.dispatchEvent(new DragEvent('dragover',{bubbles:true,dataTransfer:data}));if(!dest.classList.contains('drop-here'))throw Error('Missing drag indicator');dest.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:data}));return queue.then(()=>true)})()")
    assert.equal(await js('currentPage().sections[1].id'),added)
    await action('Remove');assert.equal(await js('currentPage().sections.length'),count+1)
    for(let n=0;n<10&&await js('dirty()');n++)await press('undo')
    assert.equal(await js('dirty()'),false);assert.equal(await js('currentPage().sections.length'),count)
    return result('structure',{outlineDrag:true,canvasSelection:true,inlineHeading:true,insertDuplicateHideMoveRemove:true,savedHead:await js('saved.revision')})
  }
  if(phase==='media'){
    const id=(await readFile(projectFile,'utf8')).trim(),report={}
    await call('Network.enable')
    for(const [name,url] of [['hosted',config.SiteOrigin+'/s/'+id+'/'],['html','http://127.0.0.1:9720/'],['wordpress','http://127.0.0.1:9721/']]){
      await call('Network.setBlockedURLs',{urls:name==='html'?['*alphabeta.localhost*']:[]})
      await goto(url,"!!document.querySelector('#home-hero video[poster]')")
      await wait("!!document.querySelector('.ab-language select')")
      await js("const choice=document.querySelector('.ab-language select');choice.value='it';choice.dispatchEvent(new Event('change'))")
      const photos=await js("Promise.all([...document.querySelectorAll('#home-services img')].map(async i=>{i.loading='eager';await i.decode();return i.naturalWidth}))")
      assert.equal(photos.length,6);assert.ok(photos.every(w=>w>=300),JSON.stringify(photos))
      const poster=await js("(async()=>{const v=document.querySelector('#home-hero video'),im=new Image();im.src=v.poster;await im.decode();v.src='./missing-commercial-clip.mp4';v.load();return im.naturalWidth})()")
      await wait("!!document.querySelector('#home-hero video').error");assert.ok(poster>300)
      const ids=await js("['#home-process[data-layout=timeline]','#home-process.ab-timeline','#home-gallery[data-layout=spread]','#home-gallery.ab-spread'].map(s=>!!document.querySelector(s))")
      assert.ok((ids[0]||ids[1])&&(ids[2]||ids[3]))
      await js("document.querySelector('.ab-preferences').click()");await wait("[...document.querySelectorAll('[role=dialog] button,.ab-consent button')].some(b=>b.offsetWidth)")
      await js("[...document.querySelectorAll('[role=dialog] button,.ab-consent button')].find(b=>b.offsetWidth).click()")
      for(const w of [1440,768,390]){
        await dims(w);await js("document.querySelector('#home-services').scrollIntoView({block:'start',behavior:'instant'});window.scrollBy(0,-68)")
        await js("new Promise(done=>setTimeout(()=>done(true),300))");await capture('commercial-'+name+'-services-'+w)
      }
      report[name]={decodedServicePhotos:photos,failedClipPosterWidth:poster,timeline:true,spread:true}
    }
    return result('media',report)
  }
  if(phase==='outputs'){
    const id=(await readFile(projectFile,'utf8')).trim()
    const report={}
    await call('Network.enable')
    for(const [name,url] of [['hosted',config.SiteOrigin+'/s/'+id+'/'],['html','http://127.0.0.1:9720/'],['wordpress','http://127.0.0.1:9721/']]){
      await call('Network.setBlockedURLs',{urls:name==='html'?['*alphabeta.localhost*']:[]})
      await dims(1440)
      await goto(url,"!!document.querySelector('#home-hero video')&&!!document.querySelector('.ab-language select')")
      await js("const lang=document.querySelector('.ab-language select');lang.value='it';lang.dispatchEvent(new Event('change'));document.querySelector('.ab-preferences')?.click()")
      const decline="[...document.querySelectorAll('[role=dialog] button,.ab-consent button')].find(b=>b.offsetWidth&&b.textContent.trim()==='Rifiuta')"
      await wait('!!('+decline+')');await js('('+decline+').click()')
      await js("document.querySelector('.ab-video-switch').focus()")
      const enter=async()=>{for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:type==='keyDown'?'\r':''})}
      await enter();await wait("document.querySelector('video').currentTime>.25")
      const video=await js("(()=>{const v=document.querySelector('video');return {width:v.videoWidth,height:v.videoHeight,poster:!!v.poster||!!document.querySelector('.ab-feature-art img')}})()")
      await js("document.querySelector('.ab-video-switch').click()")
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
      const widths=[]
      for(const w of [1440,1025,1023,769,768,767,761,759,741,739,641,639,390]){
        await dims(w);await still()
        const geometry=await js(`(()=>{
          const el=s=>document.querySelector(s), head=el('#home-hero h1'),cards=el('#home-services [data-part=items],#home-services .wp-block-post-template')
          const map=el('[data-ab-location]').getBoundingClientRect(), h=getComputedStyle(head),first=cards.children[0], container=getComputedStyle(cards)
          return {w:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,mapInside:map.left>=-1&&map.right<=innerWidth+1,mapHeight:map.height,heading:head.innerText,h1s:document.querySelectorAll('h1').length,
            family:h.fontFamily,weight:h.fontWeight,size:h.fontSize,ink:h.getPropertyValue('--color-ink').trim(),gap:container.columnGap,columns:container.gridTemplateColumns,
            cards:cards.children.length,links:[...cards.children].map(c=>c.href||c.querySelector('a')?.href),symbol:first.dataset.symbol,
            motion:getComputedStyle(first).transitionDuration,bodySize:getComputedStyle(el('#home-hero p:not(.ab-kicker)')).fontSize}
        })()`)
        assert.ok(geometry.overflow<=0&&geometry.mapInside&&geometry.mapHeight>=250&&geometry.cards===6&&geometry.symbol==='wheel'&&geometry.gap==='28px'&&geometry.h1s===1,JSON.stringify({name,geometry}))
        assert.ok(geometry.links[0].includes('estimate')&&geometry.weight==='400'&&geometry.family.includes('Georgia')&&geometry.motion==='0s')
        if(w===390){
          assert.equal(geometry.columns.split(' ').length,1,name+' mobile columns')
          const toggle=name==='wordpress'?'.wp-block-navigation__responsive-container-open':'button[aria-label="Apri menu"]'
          await js("document.querySelector("+JSON.stringify(toggle)+").click()")
          await wait(name==='wordpress'?"!!document.querySelector('.is-menu-open')":"!!document.querySelector('button[aria-label=\"Chiudi menu\"]')")
          await js(name==='wordpress'?"document.querySelector('.wp-block-navigation__responsive-container-close').click()":"document.querySelector('button[aria-label=\"Chiudi menu\"]').click()")
          geometry.mobileMenu=true
        }
        widths.push(geometry)
        if([1440,768,390].includes(w)){
          for(const [part,selector] of [['hero','#home-hero'],['services','#home-services'],['map','[data-ab-location]'],['footer','footer']]){
            await js(part==='hero'?"window.scrollTo({top:0,behavior:'instant'})":"document.querySelector("+JSON.stringify(selector)+").scrollIntoView({block:'center',behavior:'instant'})")
            if(part==='map'){
              try{await wait("document.querySelector('[data-ab-location]').dataset.layer==='streets'&&[...document.querySelectorAll('.leaflet-tile-loaded')].some(i=>i.naturalWidth>0)") ;geometry.streets=true}catch{geometry.streets=false}
            }
            await still();await capture('commercial-'+name+'-'+part+'-'+w)
          }
        }
      }
      const wp=name==='wordpress'
      const pages=wp?await js("fetch('/?rest_route=/wp/v2/pages&per_page=100').then(r=>r.json()).then(ps=>ps.filter(p=>p.slug!=='sample-page').map(p=>p.link))"):
        ['index','about','gallery','faq','estimate','reviews','services','privacy','cookies','terms','accessibility',...['freni','diagnosi','gomme','tagliando','olio','clima'].map(x=>'service-'+x)].map(p=>url+p+'.html')
      const routes=[]
      for(const link of pages){
        await goto(link,"!!document.querySelector('h1')")
        routes.push([link,await js("performance.getEntriesByType('navigation')[0].responseStatus"),await js("document.querySelector('h1').innerText")])
      }
      const missing=await js("fetch("+JSON.stringify(url+'absent-commercial-page')+").then(r=>r.status)")
      const sitemap=await js("fetch("+JSON.stringify(url+(wp?'wp-sitemap.xml':'sitemap.xml'))+").then(async r=>r.ok&&(await r.text()).includes('<loc>'))")
      assert.equal(missing,404);assert.ok(sitemap&&video.poster&&video.width===768&&routes.every(([,status,title])=>status===200&&title))
      assert.ok(widths.filter(g=>[390,768,1440].includes(g.w)).every(g=>g.streets))
      await goto(url,"!!document.querySelector('#home-services [data-symbol=wheel]')");await still()
      const credit=await js("fetch([...document.querySelectorAll('a')].find(a=>a.textContent.trim()==='Crediti fotografici').href).then(async r=>r.ok&&(await r.text()).includes('Neodarkshadow'))")
      const contrast=await js(`(()=>{const l=rgb=>rgb.match(/[\\d.]+/g).slice(0,3).map(v=>Number(v)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((n,v,i)=>n+[.2126,.7152,.0722][i]*v,0)
        const ratio=(a,b)=>(Math.max(l(a),l(b))+.05)/(Math.min(l(a),l(b))+.05)
        const primary=document.querySelector('.ab-feature-copy .ab-cta,.ab-feature-copy .wp-block-button__link'),card=document.querySelector('#home-services [data-symbol=wheel]'),h=card.querySelector('h3 a,h3')
        const btn=getComputedStyle(primary);return {button:ratio(btn.color,btn.backgroundColor),card:ratio(getComputedStyle(h).color,getComputedStyle(card).backgroundColor),buttonHeight:primary.getBoundingClientRect().height}})()`)
      await js("document.querySelector('.ab-video-switch').focus()")
      await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9})
      await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9})
      const focus=await js("({tag:document.activeElement.tagName,outline:getComputedStyle(document.activeElement).outlineStyle})")
      assert.ok(credit&&contrast.card>=4.5&&contrast.button>=4.5&&contrast.buttonHeight>=44&&focus.outline!=='none',JSON.stringify({name,contrast,focus,credit}))
      report[name]={widths,video,routes,missing,sitemap,credit,contrast,focus}
      await result('outputs',report)
    }
  }

}
