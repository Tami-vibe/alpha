import {readFile,writeFile,readdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
export async function studioSmoke({state,config,origin,js,wait,goto,call,capture,product}){
  assert.ok(state.endsWith('/unified-qa'))
  const phase=process.env.STUDIO_PHASE||'before'
  if(phase==='generate'){
    const prompt='Officina Levante in Genova offering brakes and diagnostics. Goal: estimate. Coordinates: 44.4071,8.9339.'
    await goto(origin+'/#generate',"!document.getElementById('generate').hidden")
    let id=await js("fetch('/api/projects').then(r=>r.json()).then(ps=>ps.find(p=>p.name==='Officina Levante')?.projectId)")
    if(!id){
      await js(`document.querySelector('[name=prompt]').value=${JSON.stringify(prompt)};document.querySelector('#create').requestSubmit()`);await wait("!!document.querySelector('#status a')")
      id=await js("document.querySelector('#status a').pathname.split('/')[2]")
    }
    await writeFile(state+'/studio-project',id)
    const editor=origin+'/editor/'+id,doc="document.getElementById('canvas').contentDocument"
    await goto(editor,"!!"+doc+".querySelector('.ab-feature')")
    const click=id=>js(`document.getElementById('${id}').click();queue.then(()=>true)`)
    const set=(field,value)=>js(`(()=>{const e=document.querySelector('[data-field="'+${JSON.stringify(field)}+'"]');e.value=${JSON.stringify(value)};e.dispatchEvent(new Event('change'));return queue.then(()=>true)})()`)
    if(!await js('saved.publishedRevision')){
      await js("select('home-hero')")
      const before=await js('block().content.title')
      await js("document.querySelector('[data-layout=spotlight]').click();queue.then(()=>true)")
      await wait("!!"+doc+".querySelector('.ab-spotlight')");assert.equal(await js('block().content.title'),before)
      await click('undo');await wait("!!"+doc+".querySelector('.ab-immersive')")
      await set('presentation','video');await set('title','Officina Levante');await set('Heading size','display');await set('Hero height','screen');await set('Media focal point','right');await set('Media shading','deep');await set('Button shape','pill')
      await wait("!!"+doc+".querySelector('video[poster][controls]')")
      await js("select('home-benefits')");await set('Background','mist');await set('Section spacing','compact')
      await js("select('home-services')");await set('Card corners','round');await set('Card border','bold')
      await js("select('home-hero')");await click('save')
      await goto(editor,"!!"+doc+".querySelector('video[poster]')")
      assert.equal(await js('saved.revision'),2)
      await click('original');await wait("!!"+doc+".querySelector('.ab-photo-controls')");await click('save')
      await js("document.getElementById('history').value='2'");await click('restore');await wait("!!"+doc+".querySelector('video[poster]')")
      await click('save');await click('publish')
    }
    assert.equal(await js('saved.publishedRevision'),4)
    assert.equal(await js(`fetch('/api/projects/${id}/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"baseRevision":1}'}).then(r=>r.status)`),409)
    await wait("!!"+doc+".querySelector('.ab-feature')")
    await click('expand');assert.equal(await js("document.querySelector('.full-preview #expand').textContent"),'Exit preview')
    await js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");assert.equal(await js("document.body.classList.contains('full-preview')"),false)
    await writeFile(state+'/smoke/studio-generation.json',JSON.stringify({product,id,prompt,published:4,stale:409,sections:await js("saved.pages.map(p=>({page:p.slug,sections:p.sections.map(b=>b.id)}))")},null,2));return
  }
  const id=(await readFile(state+'/'+(phase==='before'?'premium':'studio')+'-project','utf8')).trim()
  const site=config.SiteOrigin+'/s/'+id+'/'
  if(phase==='inspector'){
    const doc="document.getElementById('canvas').contentDocument"
    await goto(origin+'/editor/'+id,"!!"+doc+".querySelector('main h1')")
    const press=id=>js("document.getElementById("+JSON.stringify(id)+").click();queue.then(()=>true)")
    const action=name=>js("[...document.querySelectorAll('#inspector button')].find(b=>b.textContent==="+JSON.stringify(name)+").click();queue.then(()=>true)")
    for(const region of ['header','footer']){
      await js("document.querySelector('#tree [data-type="+region+"]').click()")
      await js("(()=>{const control=document.querySelector('[data-field=Background]');control.value='mist';control.dispatchEvent(new Event('change'));return queue.then(()=>true)})()")
      await wait("!!"+doc+".querySelector('.design-surface-mist "+region+"')")
      assert.equal(await js("getComputedStyle("+doc+".querySelector('"+region+"')).backgroundColor"),'rgb(230, 236, 231)')
      await press('undo')
    }
    await js("const search=document.getElementById('findSection');search.value='trust';search.dispatchEvent(new Event('input'))")
    assert.equal(await js("document.getElementById('kind').value"),'proof')
    const count=await js('currentPage().sections.length')
    await press('add')
    assert.equal(await js('block().content.title'),'Come valutare una proposta')
    await action('Move up');assert.equal(await js('currentPage().sections.findIndex(s=>s.id===selected)'),count-1)
    await action('Duplicate');assert.equal(await js('currentPage().sections.length'),count+2)
    await action('Hide');assert.equal(await js('block().hidden'),true)
    await action('Show');assert.equal(await js('Boolean(block().hidden)'),false)
    await action('Remove');assert.equal(await js('currentPage().sections.length'),count+1)
    while(await js('dirty()'))await press('undo')
    assert.equal(await js('currentPage().sections.length'),count)
    await js("select('home-hero')")
    for(const group of ['Style','Media']){
      await js("document.querySelectorAll('#inspector>.property-group').forEach(d=>d.open=d.firstChild.textContent==="+JSON.stringify(group)+")")
      await wait("!!"+doc+".querySelector('main h1')")
      await capture('studio-inspector-'+group.toLowerCase())
    }
    await press('expand')
    await wait("[..."+doc+".querySelectorAll('style')].some(s=>s.textContent.includes('[data-ab-picked]'))")
    await js(doc+".querySelector('.ab-feature .ab-cta').click()")
    await wait("page==='estimate'&&!!"+doc+".querySelector('form')")
    await press('expand')
    assert.equal(await js("document.getElementById('page').value"),'estimate')
    await writeFile(state+'/smoke/studio-inspector.json',JSON.stringify({product,sharedSurfaces:true,librarySearch:true,addMoveDuplicateHideShowRemove:true,undo:true,previewNavigation:true,revision:await js('saved.revision')},null,2))
    return
  }
  if(phase==='finish'){
    const frame="document.getElementById('canvas').contentDocument"
    await goto(origin+'/editor/'+id,"!!"+frame+".querySelector('.ab-video-switch')")
    await wait("[..."+frame+".querySelectorAll('style')].some(s=>s.textContent.includes('[data-ab-picked]'))")
    if(await js('saved.revision')===4){
      await js("select('home-hero')")
      const h=frame+".querySelector('main h1')"
      await js(h+".dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))")
      assert.ok(await js(h+'.isContentEditable'))
      await call('Input.insertText',{text:'Freni e diagnosi, a Genova.'})
      await js(h+".blur();queue.then(()=>true)")
      assert.equal(await js('block().content.title'),'Freni e diagnosi, a Genova.')
      await js("document.getElementById('save').click();queue.then(()=>true)")
      await js("document.getElementById('publish').click();queue.then(()=>true)")
    }
    assert.equal(await js('saved.publishedRevision'),5)
    const snapshot=await js(`fetch('/api/projects/${id}/export/project').then(r=>r.json())`)
    const backupResult=await js(`fetch('/api/projects/restore',{method:'POST',headers:{'Content-Type':'application/json'},body:${JSON.stringify(JSON.stringify(snapshot))}}).then(r=>r.json())`)
    assert.ok(backupResult.projectId&&backupResult.projectId!==id)
    const restored=await js(`fetch('/api/projects/${backupResult.projectId}').then(r=>r.json())`)
    assert.deepEqual(restored.pages,snapshot.snapshot.website.pages);assert.equal(restored.publishedRevision,0)
    await writeFile(state+'/smoke/studio-owner.json',JSON.stringify({product,id,published:5,inlineHeading:true,backupRoundTrip:true},null,2));return
  }
  if(phase==='native'){
    const {premiumSmoke}=await import('./premium-smoke.mjs')
    return premiumSmoke({state,config,origin,js,wait,goto,call,capture,product,studioNative:true})
  }
  if(phase==='outputs'){
    const wordpressOnly=process.env.STUDIO_WP_ONLY==='1'
    const report=wordpressOnly?JSON.parse(await readFile(state+'/smoke/studio-outputs.json','utf8')).report:{}
    await call('Network.enable')
    const files=(await readdir(state+'/studio-final-static')).filter(n=>n.endsWith('.html')&&!['404.html','index.html'].includes(n))
    const viewport=width=>call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
    for(const [format,base] of [['hosted',site],['html','http://127.0.0.1:9702/'],['wordpress','http://127.0.0.1:9705/']]){
      if(wordpressOnly&&format!=='wordpress')continue
      await viewport(1440);const blocked=format==='html'?['*alphabeta.localhost*']:[]
      await call('Network.setBlockedURLs',{urls:blocked})
      await goto(base,"!!document.querySelector('.ab-feature-art .ab-video-switch')")
      const buttonRadius=await js("getComputedStyle(document.querySelector('.ab-feature-copy a')).borderTopLeftRadius")
      assert.equal(buttonRadius,'48px',format+' Hero button shape')
      await js("document.querySelector('.ab-video-switch').focus()")
      for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:type==='keyDown'?'\r':''})
      await wait("document.querySelector('video').currentTime>.7")
      await capture('studio-playing-'+format)
      const video=await js("(async()=>{const v=document.querySelector('video'),i=new Image();i.src=v.poster;await i.decode();return {width:v.videoWidth,height:v.videoHeight,poster:i.naturalWidth,preload:v.preload,autoplay:v.autoplay}})()")
      assert.equal(video.width,960);assert.equal(video.autoplay,false)
      await js("document.querySelector('.ab-video-switch').click()");await wait("document.querySelector('video').paused")
      await wait("document.querySelector('[data-ab-location]')?.dataset.layer==='streets' && [...document.querySelectorAll('.leaflet-tile')].some(i=>i.naturalWidth>0)")
      const map=await js("({zoom:document.querySelector('[data-ab-location]').dataset.zoom,marker:document.querySelector('.leaflet-tooltip').textContent,attribution:document.querySelector('.leaflet-control-attribution').textContent})")
      assert.equal(map.marker,'Genova');assert.equal(map.zoom,'16')
      const cards=await js("(()=>{const c=document.querySelector('[data-item-id],.ab-service-query .wp-block-post'),b=document.getElementById('home-benefits');return {radius:getComputedStyle(c).borderRadius,border:getComputedStyle(c).borderTopWidth,photo:c.querySelector('img')?.naturalWidth,surface:getComputedStyle(b).backgroundColor,spacing:getComputedStyle(b).paddingTop}})()")
      assert.equal(cards.radius,'20px');assert.equal(cards.border,'3px');assert.ok(cards.photo>0);assert.equal(cards.surface,'rgb(230, 236, 231)')
      const widths={}
      for(const w of [1440,768,390]){
        await viewport(w)
        const h=await js("(()=>{const s=document.querySelector('.ab-feature'),v=s.querySelector('video'),c=s.querySelector('a');const r=v.getBoundingClientRect();return {height:s.offsetHeight,videoWidth:v.offsetWidth,videoHeight:v.offsetHeight,heading:s.querySelector('h1').textContent,cta:c.href,overflow:document.documentElement.scrollWidth>innerWidth}})()")
        assert.ok(!h.overflow&&h.height>=899&&h.videoWidth>=w-8&&h.videoHeight>=899,format+JSON.stringify(h))
        assert.equal(h.heading,'Freni e diagnosi, a Genova.');widths[w]=h
      }
      const pages=[]
      for(const file of files){
        const slug=file.replace('.html','')
        if(format==='wordpress'&&['cookies','terms','privacy','service-detail'].includes(slug))continue
        const url=base+(format==='wordpress'?(slug.startsWith('service-')?'services/':'')+slug+'/':file)
        await goto(url,"!!document.querySelector('h1') && !!document.querySelector('footer')")
        const page=await js("({title:document.title,h1:document.querySelector('h1').textContent,count:document.querySelectorAll('h1').length,status:performance.getEntriesByType('navigation')[0].responseStatus,canonical:document.querySelector('link[rel=canonical]')?.href})")
        assert.equal(page.count,1,url);assert.equal(page.status,200,url);assert.ok(page.canonical)
        for(const w of [390,768,1440]){await viewport(w);assert.ok(await js("document.documentElement.scrollWidth<=innerWidth"),url+' '+w)}
        if(['about','services','service-freni'].includes(slug))await capture('studio-'+format+'-'+slug)
        pages.push(page)
      }
      await call('Network.setBlockedURLs',{urls:[...blocked,'*tile.openstreetmap.org*']});await call('Network.setCacheDisabled',{cacheDisabled:true})
      await goto(base,"document.querySelector('[data-ab-location]')?.dataset.layer==='regional'")
      assert.ok(await js("document.querySelector('.ab-map-status').textContent.includes('Strade non disponibili')"))
      assert.equal(await js("fetch('missing-example').then(r=>r.status)"),404)
      report[format]={video,map,cards,buttonRadius,widths,pages,tileFallback:true,keyboardPlayback:true}
      await writeFile(state+'/smoke/studio-outputs.json',JSON.stringify({product,report},null,2))
    }
    return
  }
  if(phase==='theme'){
    const views=[['dashboard',origin,'projects'],['generator',origin+'/#generate','create'],['settings',origin+'/#account','appearance'],['files',origin+'/#exchange','packages'],['overview',origin+'/#overview-'+id,'overviewContent'],['editor',origin+'/editor/'+id,'canvas']]
    for(const mode of ['light','dark']){
      await goto(origin,"!!document.querySelector('.night')")
      if(await js("document.documentElement.dataset.appearance")!==mode)await js("document.querySelector('.night').click()")
      for(const [name,url,selector] of views){
        await goto(url,"!!document.getElementById('"+selector+"')")
        if(name==='editor')await wait("!!document.querySelector('#canvas').contentDocument.querySelector('main h1')")
        if(name==='dashboard')await wait("!!document.querySelector('#projects li')")
        if(name==='overview')await wait("!!document.querySelector('#overviewContent li')")
        assert.equal(await js("document.documentElement.dataset.appearance"),mode)
        await capture('studio-'+mode+'-'+name)
      }
    }
    await goto(site,"!!document.querySelector('video')");assert.equal(await js("document.documentElement.hasAttribute('data-appearance')"),false)
    await goto(origin+'/#account',"!!document.querySelector('form[action=\"/logout\"]')");await js("document.querySelector('form[action=\"/logout\"]').requestSubmit()");await wait("!!document.querySelector('form.login')");await capture('studio-signin');return
  }
  for(const width of [1440,768,390]){
    await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
    for(const [name,url,ready] of [
      ['dashboard',origin,"!!document.querySelector('#projects li')"],['generate',origin+'/#generate',"!document.getElementById('generate').hidden"],
      ['editor',origin+'/editor/'+id,"!!document.querySelector('#canvas')?.contentDocument?.querySelector('main h1')"],
      ['website',site,"!!document.querySelector('main h1')"]]){
      await goto(url,ready)
      if(name==='editor')await js("select('home-hero')")
      const fonts=name==='editor'?"document.getElementById('canvas').contentDocument.fonts":"document.fonts"
      await js("(async()=>{const fonts="+fonts+";await fonts.ready;await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));return true})()")
      assert.ok(await js("document.documentElement.scrollWidth<=innerWidth"),name+' '+width)
      await capture('studio-'+phase+'-'+name+'-'+width)
    }
  }
}
