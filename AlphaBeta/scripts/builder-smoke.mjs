const state=process.env.ALPHABETA_STATE || '.local'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
export async function builderSmoke({origin,config,js,wait,goto,capture,call,exceptions,product}){
  const prompt='Build a website for Garage Aurora in Torino offering brakes and diagnostics. Accent #174A69.'
  const id=await js("fetch('/api/projects').then(r=>r.json()).then(rows=>rows.find(p=>p.name==='Garage Aurora')?.projectId)")
  let project=id
  if(!project){
    await js(`document.querySelector('textarea[name=prompt]').value=${JSON.stringify(prompt)}`)
    await capture('builder-prompt')
    await js("document.querySelector('#create').requestSubmit()")
    await wait("!!document.querySelector('#status a')")
    project=await js("document.querySelector('#status a').pathname.split('/')[2]")
  }
  await writeFile(state+'/mission2-project',project)
  const api='/api/projects/'+project
  const snapshot=()=>js(`fetch('${api}').then(r=>r.json())`)
  const original=await js(`fetch('${api}/revisions/1').then(r=>r.json())`)
  assert.equal(original.data.shop.name,'Garage Aurora');assert.equal(original.data.shop.city,'Torino')
  assert.equal(original.data.shop.phone,'');assert.equal(original.data.services.length,2)
  await goto(origin+'/preview/'+project+'/','!!document.querySelector("#home-hero")')
  await capture('builder-generated')
  await goto(origin,'!!document.querySelector("#projects li a")')
  await js(`document.querySelector('a[href="/editor/${project}"]').click()`)
  const doc="document.querySelector('#canvas')?.contentDocument"
  const inCanvas=s=>doc+'?.querySelector('+JSON.stringify(s)+')'
  const hero=inCanvas('#home-hero h1')
  await wait('!!'+hero)
  if(await js('saved.revision>1')){await js("document.getElementById('original').click();queue.then(()=>true)");await wait(hero+"?.textContent==='Garage Aurora'")}
  const txt="Assistenza Aurora Torino"
  async function inline(selector,value){
    const el=inCanvas(selector)
    await js(`{const el=${el};el.click();el.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));if(!el.isContentEditable)throw Error('No inline editor');el.innerText=${JSON.stringify(value)};el.blur()}`)
    await wait(`${el}?.textContent===${JSON.stringify(value)} && document.getElementById('status').textContent==='Unsaved changes'`)
    await js('queue.then(()=>true)')
  }
  await inline('#home-hero h1',txt)
  await wait('!!'+inCanvas('#home-services [data-item-id=freni] h3'))
  await inline('#home-services [data-item-id=freni] h3','Freni Aurora')
  const choose=async(label,value,host='inspector')=>{
    await js(`{const field=[...document.querySelectorAll('#${host} label')].find(l=>l.firstChild.textContent===${JSON.stringify(label)}).querySelector('select');field.value=${JSON.stringify(value)};field.dispatchEvent(new Event('change'))};queue.then(()=>true)`)
  }
  await js("document.querySelector('[data-layout=three-column]').click();queue.then(()=>true)")
  await choose('Accent palette','#26735C','theme')
  await js("document.querySelector('[data-section=home-hero]').click()")
  const photo='diagnosi-1.jpg'
  await choose('Image',photo)
  await wait('!!'+hero)
  for(const [mode,width] of [['100%',1280],['768px',768],['390px',390]]){
    await js(`{const s=document.getElementById('width');s.value='${mode}';s.dispatchEvent(new Event('change'))}`)
    await wait(`Math.abs(document.getElementById('canvas').contentWindow.innerWidth-${width})<3`)
    await capture('builder-editor-'+width)
  }
  await js("document.getElementById('save').click();queue.then(()=>true)")
  const saved=await snapshot()
  assert.equal(saved.pages[0].sections[0].content.title,txt)
  assert.equal(saved.pages[0].sections[0].media[0].asset,photo)
  assert.equal(saved.data.services[0].name,'Freni Aurora')
  assert.equal(saved.pages[0].sections.find(s=>s.type==='services').layout.mode,'three-column')
  assert.equal(saved.theme['color-accent'],'#26735C')
  await goto(origin+'/editor/'+project,'!!'+hero)
  assert.equal(await js(hero+'.textContent'),txt)
  await js("document.getElementById('publish').click();queue.then(()=>true)")
  await goto(config.SiteOrigin+'/s/'+project+'/','!!document.querySelector("#home-hero h1")')
  assert.equal(await js("document.querySelector('#home-hero h1').textContent"),txt)
  await capture('builder-published')
  assert.deepEqual(exceptions,[])
  console.log(JSON.stringify({browser:product,project,revision:saved.revision,verified:['prompt','project preview','canvas inline hero and card','layout','palette','stock replacement','three widths','save/reload','publish']}))
}

export async function compositionSmoke({origin,config,js,wait,goto,capture,call,exceptions,product}){
  const prompt='Create a website for Rossi Autocarrozzeria in Milano.'
  let preview=process.env.ROSSI_QA_PREVIEW
  if(!preview){
    await js(`document.querySelector('[name=prompt]').value=${JSON.stringify(prompt)};document.querySelector('#create').requestSubmit()`)
    await wait("!!document.querySelector('#status a')")
    preview=await js("document.querySelector('#status a').href")
  }
  const id=new URL(preview).pathname.split('/')[2]
  const api='/api/projects/'+id, editor=origin+'/editor/'+id, live=config.SiteOrigin+'/s/'+id+'/'
  const snapshot=()=>js(`fetch('${api}').then(r=>r.json())`)
  const doc=await snapshot(), home=doc.pages[0]
  assert.equal(doc.data.shop.name,'Rossi Autocarrozzeria');assert.equal(doc.data.shop.city,'Milano')
  assert.equal(doc.data.shop.phone,'');assert.equal(doc.data.shop.legalName,'');assert.equal(doc.data.shop.lat,null)
  assert.equal(home.sections.length,9);assert.equal(doc.data.services.length,4)
  await goto(origin+'/#project-'+id, `!!document.getElementById('project-${id}')`)
  assert.equal(await js(`document.getElementById('project-${id}').querySelector('strong').textContent`),doc.name)
  const metrics=width=>call('Emulation.setDeviceMetricsOverride',{width,height:width===390?844:900,deviceScaleFactor:1,mobile:width===390})
  const hasHero="!!document.querySelector('#home-hero h1')"
  await goto(preview,hasHero)
  await wait("!!document.querySelector('[aria-label=\"Informativa cookie\"]')")
  await js("[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Rifiuta').click()")
  await js("document.fonts.ready.then(()=>true)")
  const visual=await js(`({height:document.querySelector('#home-hero').offsetHeight,font:getComputedStyle(document.querySelector('h1')).fontFamily,accent:getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim(),sections:[...document.querySelectorAll('main>section')].map(s=>s.innerText.trim().length),slides:document.querySelectorAll('[data-part=slide]').length})`)
  assert.equal(visual.height,712);assert.match(visual.font,/Outfit/);assert.equal(visual.accent,'#2F59ED');assert.equal(visual.slides,3)
  assert.equal(visual.sections.length,9);assert.ok(visual.sections.every(n=>n>35))
  assert.ok(await js("!/(4,8|Marco|Chiavari|entro 24 ore|garanzia 12 mesi)/i.test(document.body.innerText) && !document.querySelector('a[href=\"tel:\"]')"))
  await capture('rossi-website')
  await js("document.getElementById('home-services').scrollIntoView()");await capture('rossi-services')
  await js("document.querySelector('#home-faq button').click()");await wait("!!document.querySelector('#home-faq dd')")
  await js("document.querySelector('#home-gallery button').click()");await wait("document.querySelectorAll('#home-gallery figure').length===12")
  await js("Promise.all([...document.querySelectorAll('main img')].map(i=>{i.loading='eager';return i.decode()})).then(()=>true)")
  await js("document.querySelector('[aria-label=\"Slide 2\"]').click()");await wait("document.querySelector('[aria-label=\"Slide 2\"]').getAttribute('aria-selected')==='true'")
  for(const width of [1440,768,390]){
    await metrics(width);await js('scrollTo(0,0)')
    assert.ok(await js("document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('main h1,main h2,main h3')].every(h=>h.scrollWidth<=h.clientWidth+1)"),'website overflow '+width)
    if(width===390){await capture('rossi-mobile');await js("document.querySelector('[aria-label=\"Apri menu\"]').click()");await wait("!!document.querySelector('[aria-label=\"Menu mobile\"]')")}
  }
  await metrics(1440)
  await js("document.querySelector('#home-booking button').click()");await wait("!!document.querySelector('main form')")
  await goto(preview,hasHero)
  for(const card of doc.data.services){
    await js(`document.querySelector('[data-item-id=${card.id}]').click()`)
    await wait(`document.querySelector('main h1')?.textContent===${JSON.stringify(card.name)}`)
    if(card!==doc.data.services.at(-1))await goto(preview,hasHero)
  }
  await js("[...document.querySelectorAll('main button')].find(b=>b.textContent.trim()==='Richiedi Preventivo').click()")
  await wait("document.querySelector('#service')?.value==='cristalli'")
  await js("document.querySelector('main form').requestSubmit()")
  await wait("document.querySelector('main').innerText.includes('Campo obbligatorio')")
  for(const [key,value] of Object.entries({name:'Prova locale',phone:'0000000000',brand:'Prova',model:'Prova',description:'Verifica modulo'})){
    await js(`document.getElementById('${key}').focus()`);await call('Input.insertText',{text:value})
  }
  await js("document.querySelector('main form').requestSubmit()");await wait("document.querySelector('main h1')?.textContent==='Richiesta salvata'")
  const frame="document.querySelector('#canvas')?.contentDocument", ready='!!'+frame+"?.querySelector('#home-hero h1')"
  await goto(editor,ready)
  const use=exp=>js(exp+';queue.then(()=>true)')
  const choose=id=>use(`document.querySelector('[data-section=${id}]').click()`)
  const click=id=>use(`document.getElementById('${id}').click()`)
  const inspect=label=>use(`[...document.querySelectorAll('#inspector button')].find(b=>b.textContent===${JSON.stringify(label)}).click()`)
  const set=async(label,value,host='#inspector')=>use(`{const label=[...document.querySelectorAll('${host} label')].find(l=>l.firstChild.textContent===${JSON.stringify(label)});const input=label.querySelector('select,textarea');input.value=${JSON.stringify(value)};input.dispatchEvent(new Event('change'))}`)
  for(const b of [...doc.sharedSections,...home.sections]){
    await choose(b.id);assert.equal(await js("document.querySelector('#tree [aria-current=true]').dataset.section"),b.id)
    assert.ok(await js("!!document.querySelector('#inspector strong')"))
  }
  await choose('home-hero')
  await js(frame+".defaultView.scrollTo(0,0)")
  await capture('rossi-editor')
  const title='Rossi Autocarrozzeria Milano'
  await set('Heading',title)
  await use("document.querySelector('[data-layout=centered]').click()")
  await wait(frame+"?.querySelector('#home-hero')?.dataset.layout==='centered'")
  await set('Image','diagnosi-1.jpg')
  await choose('home-services');await set('Name','Ripristino della lamiera','#inspector details')
  await set('Image','diagnosi-1.jpg','#inspector details')
  await use("document.querySelector('[data-layout=three-column]').click()")
  await choose('home-faq');await inspect('Add question')
  assert.equal(await js('block().items.length'),4)
  await click('undo')
  await set('Description','Prepara marca, modello e una foto della parte interessata.','#inspector details')
  await inspect('Move up')
  await choose('home-process');await use("document.querySelector('[data-layout=stacked]').click()")
  await click('designTab');await use("document.querySelector('[aria-label=\"Forest palette\"]').click()")
  await click('undo');assert.equal(await js("draft.theme['color-accent']"),'#2F59ED')
  await set('Heading font','Georgia, serif','#theme')
  await click('save')
  const edited=await snapshot();assert.equal(edited.revision,doc.revision+1);assert.equal(edited.theme['font-display'],'Georgia, serif')
  assert.equal(edited.pages[0].sections[0].media[0].asset,'diagnosi-1.jpg');assert.equal(edited.data.services[0].name,'Ripristino della lamiera');assert.equal(edited.data.services[0].img,'diagnosi-1.jpg')
  assert.ok(edited.pages[0].sections.findIndex(b=>b.type==='faq')<edited.pages[0].sections.findIndex(b=>b.type==='area'))
  await goto(editor,ready);await wait(frame+"?.querySelector('h1')?.textContent==="+JSON.stringify(title))
  for(const width of [768,390]){
    await metrics(width)
    await js(`document.getElementById('width').value='${width}px';document.getElementById('width').dispatchEvent(new Event('change'))`)
    assert.ok(await js("document.documentElement.scrollWidth<=innerWidth"))
    if(width===390){
      await js("document.querySelector('button[data-panel=outline]').click();document.querySelector('[data-section=home-services]').click()")
      assert.ok(await js("document.getElementById('inspector').offsetWidth>0"))
      await capture('rossi-editor-mobile')
      await js("document.querySelector('button[data-panel=canvas]').click()")
    }
  }
  await metrics(1440)
  await goto(preview,hasHero);assert.equal(await js("document.querySelector('h1').textContent"),title)
  await goto(editor,ready);await click('original');await click('save')
  const restored=await snapshot();assert.equal(restored.revision,doc.revision+2);assert.deepEqual(restored.pages,doc.pages);assert.deepEqual(restored.data,doc.data);assert.deepEqual(restored.theme,doc.theme)
  await click('publish')
  for(const format of ['html','wordpress']){
    const check=await js(`fetch('${api}/export/${format}').then(async r=>{const b=new Uint8Array(await r.arrayBuffer());return [r.status,b.length,b[0],b[1]]})`)
    assert.ok(check[0]===200 && check[1]>10000 && check[2]===80 && check[3]===75,format)
  }
  await goto(live,hasHero)
  assert.equal(await js("document.querySelector('h1').textContent"),doc.data.shop.name)
  assert.equal(await js("document.querySelectorAll('main>section').length"),9)
  assert.deepEqual(exceptions,[])
  console.log(JSON.stringify({product,id,editor,preview,live,visual,saved:restored.revision}))
  await writeFile(state+'/rossi-project',id)
}
