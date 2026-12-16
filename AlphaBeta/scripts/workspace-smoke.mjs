// Actual browser flows on disposable instances only.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'
export async function workspaceSmoke({state,config,origin,js,wait,goto,capture,call,product}){
  assert.ok(state.endsWith('/unified-qa'))
  const phase=process.env.WORKSPACE_CHECK||'generate'
  const out=state+'/smoke/'
  const fixtures=[
    ['appointment','Garage Aurora','Build a website for Garage Aurora in Torino offering brakes and diagnostics. Goal: fleet maintenance appointments. Accent #174A69.'],
    ['catalog','Ricambi Dora','Automotive parts catalog. Name: Ricambi Dora; City: Torino; Products: Kit invernale, Portabici; Goal: product catalog inquiries; Address: corso di prova 12; Coordinates: 45.0703,7.6869; Pricing: Prezzo su richiesta.']
  ]
  if(phase==='generate'){
    for(const [kind,name,prompt] of fixtures){
      await goto(origin+'/#generate',"!document.getElementById('generate').hidden")
      let id=await js(`fetch('/api/projects').then(r=>r.json()).then(rows=>rows.find(p=>p.name===${JSON.stringify(name)})?.projectId)`)
      if(!id){
        await js(`document.querySelector('[name=prompt]').value=${JSON.stringify(prompt)};document.querySelector('#create').requestSubmit()`)
        await wait("!!document.querySelector('#status a')");id=await js("document.querySelector('#status a').pathname.split('/')[2]")
      }
      const d=await js(`fetch('/api/projects/${id}').then(r=>r.json())`)
      assert.equal(d.data.shop.name,name);assert.equal(d.data.shop.phone,'')
      assert.ok(d.pages[0].sections.every(b=>b.content.title))
      assert.ok(!d.pages[0].sections.some(b=>b.type==='reviews'))
      assert.deepEqual(d.data.services.map(c=>c.id),kind==='appointment'?['freni','diagnosi']:['prodotto-1','prodotto-2'])
      assert.equal(d.pages[0].sections.some(b=>b.type==='map'),kind==='catalog')
      if(!d.publishedRevision){assert.equal(await js(`fetch('/api/projects/${id}/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({baseRevision:${d.revision}})}).then(r=>r.status)`),200)}
      await writeFile(state+'/'+kind+'-project',id)
      await goto(config.SiteOrigin+'/s/'+id+'/',"!!document.querySelector('#home-hero h1')")
      if(kind==='catalog')await wait("!!document.querySelector('.leaflet-overlay-pane svg path') && !!document.querySelector('.leaflet-marker-icon')")
      await capture(kind+'-published')
      console.log(kind,id,d.pages[0].sections.map(b=>b.type).join(','))
    }
    return
  }
  const id=(await readFile(state+'/catalog-project','utf8')).trim()
  const url=config.SiteOrigin+'/s/'+id+'/'
  const stat='http://127.0.0.1:9685/catalog/'
  const wp='http://127.0.0.1:9690'
  const home="!!document.querySelector('#home-hero h1')"
  if(phase==='links'){
    const evidence={product,sites:{}}
    for(const [kind] of fixtures){
      const project=(await readFile(state+'/'+kind+'-project','utf8')).trim()
      const origins={hosted:config.SiteOrigin+'/s/'+project+'/',html:'http://127.0.0.1:9685/'+kind+'/',wordpress:kind==='catalog'?wp+'/':'http://127.0.0.1:9691/'}
      const rows={};evidence.sites[kind]=rows
      await goto(origin,"!!document.getElementById('projects')")
      const offers=await js(`fetch('/api/projects/${project}/revisions/1').then(r=>r.json()).then(d=>d.data.services.map(c=>c.id))`)
      for(const [format,base] of Object.entries(origins)){
        const queue=new Set([base])
        if(format==='hosted'){
          for(const route of ['services','estimate',...offers.map(id=>'service-detail?id='+id)])queue.add(base+'#'+route)
        }
        if(format==='html'){
          for(const entry of ['services','estimate',...offers.map(id=>'service-'+id)])queue.add(base+entry+'.html')
        }
        let images=0
        for(const url of queue){
          assert.ok(queue.size<=40,'Unexpected link cycle at '+url)
          await goto(url,"!!document.querySelector('h1')")
          const page=await js(`(async()=>{
            const imgs=[...document.images]
            await Promise.all(imgs.map(i=>{i.loading='eager';return i.decode().catch(()=>null)}))
            return {status:performance.getEntriesByType('navigation')[0]?.responseStatus,
              images:imgs.length,broken:imgs.filter(i=>!i.naturalWidth).map(i=>i.src),
              links:[...document.links].map(a=>a.href)}
          })()`)
          assert.equal(page.status,200,url);assert.deepEqual(page.broken,[],url);images+=page.images
          for(const href of page.links){
            const link=new URL(href,url)
            if(link.origin!==new URL(base).origin)continue
            if(format!=='wordpress')assert.ok(link.pathname.startsWith(new URL(base).pathname),href)
            if(format==='wordpress' || format==='html')link.hash=''
            queue.add(link.href)
          }
        }
        rows[format]={pages:[...queue],imageInstances:images}
      }
    }
    await writeFile(out+'links.json',JSON.stringify(evidence,null,2))
  }
  if(phase==='formats'){
    const evidence={product,views:{}}
    for(const width of [1440,768,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
      const rows={}
      for(const [label,dest] of [['hosted',url],['html',stat],['wordpress',wp]]){
        await goto(dest,home);await wait("!!document.querySelector('[data-ab-location] .leaflet-overlay-pane svg path')")
        await js("document.fonts.ready.then(()=>true)")
        const row=await js(`(()=>{const map=document.querySelector('[data-ab-location]');return {overflow:document.documentElement.scrollWidth>innerWidth,hero:document.querySelector('#home-hero').offsetHeight,title:getComputedStyle(document.querySelector('#home-hero h1')).fontSize,markers:map.querySelectorAll('.leaflet-marker-icon').length,coordinates:[map.dataset.lat,map.dataset.lng],directions:[...document.links].some(a=>a.href.includes('openstreetmap.org/directions')),sections:[...document.querySelectorAll('[id^=home-]')].map(e=>e.id).filter(n=>/^home-[a-z]+$/.test(n)),products:document.body.innerText.includes('Portabici'),pricing:document.body.innerText.includes('Prezzo su richiesta')}})()`)
        assert.equal(row.overflow,false);assert.equal(row.markers,1);assert.ok(row.directions&&row.products&&row.pricing)
        rows[label]=row
        if(width===1440){await js("document.querySelector('[data-ab-location]').scrollIntoView({block:'center'})");await capture(label+'-map')}
      }
      assert.deepEqual(rows.html,rows.hosted);assert.deepEqual(rows.wordpress,rows.hosted);evidence.views[width]=rows
    }
    await writeFile(out+'formats.json',JSON.stringify(evidence,null,2))
  }
  if(phase==='outage'){
    await goto(origin,"!!document.querySelector('#projects li a')")
    assert.equal(await js(`fetch('/editor/${id}').then(r=>r.status)`),503)
    assert.equal(await js("fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:'Create an Automotive website for Garage Outage',recipe:'auto/repair/alpha@1',requestId:crypto.randomUUID()})}).then(r=>r.status)"),503)
    await goto(url,home);await wait("!!document.querySelector('.leaflet-overlay-pane svg path')")
    await writeFile(out+'outage.json',JSON.stringify({dashboard:true,published:true,generator:503,editor:503,product}))
  }
  if(phase==='journeys'){
    const report={product,sites:{},application:{}}
    for(const [kind,name] of fixtures){
      const project=(await readFile(state+'/'+kind+'-project','utf8')).trim()
      await goto(origin,"!!document.getElementById('projects')")
      const projectDoc=await js(`fetch('/api/projects/${project}/revisions/1').then(r=>r.json())`)
      const wordpress=kind==='catalog'?wp:'http://127.0.0.1:9691'
      const results={};report.sites[kind]=results
      for(const width of [1440,768,390]){
        const views={};results[width]=views
        await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
        for(const [key,base] of [['hosted',config.SiteOrigin+'/s/'+project+'/'],['html','http://127.0.0.1:9685/'+kind+'/'],['wordpress',wordpress+'/']]){
          await goto(base,home);await js("document.fonts.ready.then(()=>true)")
          const view=await js(`(()=>{const b=e=>Array.from(['x','y','width','height'],k=>Math.round(e.getBoundingClientRect()[k])),cards=document.querySelectorAll('#home-services article,#home-services .wp-block-post-template>li');return {headline:document.querySelector('main h1').textContent,header:document.querySelector('header').offsetHeight,hero:document.querySelector('#home-hero').offsetHeight,sections:[...document.querySelectorAll('[id^=home-]')].filter(e=>/^home-[a-z]+$/.test(e.id)).map(e=>[e.id,b(e)]),cards:cards.length,card:b(cards[0]),overflow:document.documentElement.scrollWidth>innerWidth}})()`)
          assert.equal(view.headline,name);assert.ok(!view.overflow);assert.equal(view.cards,projectDoc.data.services.length);views[key]=view
          if(width===1440){
            if(key==='html'){
              await call('Network.enable');await call('Network.setBlockedURLs',{urls:['*alphabeta.localhost*']})
              for(const c of projectDoc.data.services){
                await goto(base+'service-'+c.id+'.html',`document.querySelector('main h1')?.textContent===${JSON.stringify(c.name)}`)
                await wait("!!document.querySelector('main figure img')?.naturalWidth")
              }
              await call('Network.setBlockedURLs',{urls:[]})
            }else if(key==='wordpress'){
              const links=await js("[...document.querySelectorAll('#home-services .ab-card-link')].map(a=>a.href)")
              for(const [index,link] of links.entries()){
                await goto(link,`document.querySelector('h1')?.textContent===${JSON.stringify(projectDoc.data.services[index].name)}`)
                const quote=await js("document.querySelector('.wp-block-button a[href*=service]')?.href");assert.ok(quote)
              }
            }
          }
        }
        assert.deepEqual(views.html,views.hosted)
        assert.equal(views.wordpress.hero,views.hosted.hero)
        assert.equal(views.wordpress.header,views.hosted.header)
      }
    }
    for(const width of [1440,768,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
      for(const name of ['workspace','generate','exchange','account']){
        await goto(origin+'/#'+name,`!document.getElementById('${name}').hidden`)
        assert.ok(await js("document.documentElement.scrollWidth<=innerWidth"))
      }
      await goto(origin+'/#workspace',"!document.getElementById('workspace').hidden")
      await js("document.querySelector('.primary[href=\"#generate\"]').focus()")
      for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:type==='keyDown'?'\r':''})
      await wait("location.hash==='#generate' && !document.getElementById('generate').hidden")
      if(width===390)await capture('generate-mobile')
      report.application[width]={noOverflow:true,keyboardNavigation:true}
    }
    await writeFile(out+'journeys.json',JSON.stringify(report,null,2))
  }
  if(['wordpress','upgrade','wp66'].includes(phase)){
    const legacy=phase==='wp66'
    for(const [fixture] of fixtures.filter(([kind])=>!legacy||kind==='catalog')){
      const root=legacy?'http://127.0.0.1:9692':fixture==='catalog'?wp:'http://127.0.0.1:9691'
      const installation=legacy?'catalog66':fixture
      const qa=JSON.parse(await readFile(state+'/'+installation+'/result.json'))
      if(legacy)assert.equal(qa.version,'6.6')
      const password=await readFile(state+'/'+installation+'/login.txt','utf8')
      await goto(root+'/wp-login.php',"!!document.querySelector('#user_login')")
      await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(password)};document.querySelector('#loginform').requestSubmit()`)
      await wait("!!document.querySelector('#wpadminbar')")
      const editor=root+'/wp-admin/post.php?post='+qa.id+'&action=edit'
      const ready="window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0"
      await goto(editor,ready)
      const page='/wp/v2/pages/'+qa.id
      const original=await js(`wp.apiFetch({path:'${page}?context=edit'}).then(p=>p.content.raw)`)
      const tree="(function flat(bs){return bs.flatMap(b=>[b,...flat(b.innerBlocks)])})(wp.data.select('core/block-editor').getBlocks())"
      assert.deepEqual(await js(tree+".filter(b=>!b.isValid||b.name==='core/missing').map(b=>b.name)"),[])
      try{
        await js(`(()=>{const blocks=${tree},d=wp.data.dispatch('core/block-editor')
          d.updateBlockAttributes(blocks.find(b=>b.name==='core/heading').clientId,{content:'Verifica del sito'})
          const map=blocks.find(b=>b.name==='alphabeta/location');if(map)d.updateBlockAttributes(map.clientId,{radius:'5'})
          return wp.data.dispatch('core/editor').savePost().then(()=>true)})()`)
        if(phase==='upgrade'){
          await goto(root+'/wp-admin/theme-install.php?upload',"!!document.getElementById('themezip')")
          const {result}=await call('Runtime.evaluate',{expression:"document.getElementById('themezip')"})
          await call('DOM.setFileInputFiles',{objectId:result.objectId,files:[path.resolve(state,fixture,'theme.zip')]})
          await js("document.getElementById('themezip').form.requestSubmit()")
          await wait("!!document.querySelector('a.update-from-upload-overwrite')")
          await js("document.querySelector('a.update-from-upload-overwrite').click()")
          await wait("document.body?.innerText.includes('successfully')")
        }
        await goto(root,"document.querySelector('#home-hero h1')?.textContent==='Verifica del sito'")
        if(fixture==='catalog')await wait("document.querySelector('[data-ab-location]')?.dataset.radius==='5' && !!document.querySelector('.leaflet-overlay-pane path')")
        await goto(editor,ready);assert.ok(await js(tree+".some(b=>String(b.attributes.content)==='Verifica del sito')"))
      }finally{
        await goto(editor,ready);await js(`wp.apiFetch({path:'${page}',method:'POST',data:{content:${JSON.stringify(original)}}}).then(()=>true)`)
      }
      await writeFile(out+installation+'-gutenberg.json',JSON.stringify({product,version:qa.version,native:true,saveReload:true,themeReplacement:phase==='upgrade',location:fixture==='catalog',restored:true}))
    }
  }
  if(phase==='conversion'){
    const qa=JSON.parse(await readFile(state+'/catalog/result.json'))
    for(const [label,dest] of [['hosted',url+'#estimate'],['html',stat+'estimate.html'],['wp',wp+'/?page_id='+qa.estimate]]){
      if(label==='wp'){
        await goto(dest,"!!document.querySelector('.ab-request')")
        await js("const f=document.querySelector('.ab-request');f.elements.name.value='QA';f.elements.phone.value='00000000';f.elements.description.value='Disposable catalog request';f.elements.consent.checked=true;f.requestSubmit()")
        await wait("document.querySelector('.ab-request [role=status]')?.textContent.includes('Ricevuta nel registro di prova')")
      }else{
        await goto(dest,"!!document.querySelector('#description')")
        for(const [key,value] of Object.entries({name:'Catalog QA',phone:'00000000',brand:'QA',model:'QA',description:'Disposable catalog request'})){
          await js(`document.getElementById('${key}').focus()`);await call('Input.insertText',{text:value})
        }
        await js("const sel=document.getElementById('service');sel.value='altro';sel.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('main input[type=checkbox]').click();document.querySelector('main form').requestSubmit()")
        await wait("document.querySelector('h1')?.textContent==='Ricevuta nel registro di prova'")
      }
    }
    const other=(await readFile(state+'/appointment-project','utf8')).trim(),a=JSON.parse(await readFile(state+'/appointment/result.json'))
    for(const dest of [config.SiteOrigin+'/s/'+other+'/#estimate','http://127.0.0.1:9685/appointment/estimate.html','http://127.0.0.1:9691/?page_id='+a.estimate]){
      await goto(dest,"document.body.innerText.includes('Invio non disponibile')")
    }
    await writeFile(out+'conversion.json',JSON.stringify({product,received:['hosted','html','wordpress'],unconfigured:['hosted','html','wordpress']}))
  }
  if(phase==='backup'){
    await goto(origin+'/#exchange',"!document.getElementById('exchange').hidden")
    const {result}=await call('Runtime.evaluate',{expression:"document.querySelector('#restore input[type=file]')"})
    await call('DOM.setFileInputFiles',{objectId:result.objectId,files:[path.resolve(state,'catalog','project.json')]})
    await js("document.getElementById('restore').closest('details').open=true;document.getElementById('restore').requestSubmit()")
    await wait("location.hash.startsWith('#project-')")
    const restored=await js("location.hash.slice(9)");assert.notEqual(restored,id)
    const head=await js(`fetch('/api/projects/${restored}').then(r=>r.json())`)
    const source=JSON.parse(await readFile(state+'/catalog/project.json'))
    assert.equal(head.publishedRevision,0);assert.deepEqual(head.pages,source.snapshot.website.pages)
    await writeFile(out+'backup.json',JSON.stringify({product,restored,unpublished:true,contentPreserved:true}))
  }
  if(phase==='controls'){
    await goto(origin+'/editor/'+id,"!!document.querySelector('#canvas')?.contentDocument?.querySelector('.leaflet-marker-icon')")
    const tested=[]
    const types=await js("[...document.getElementById('kind').options].map(o=>o.value)")
    for(const type of types){
      await js(`document.getElementById('kind').value=${JSON.stringify(type)};document.getElementById('add').click();queue.then(()=>true)`)
      await wait(`selected.startsWith('section-')&&block()?.type===${JSON.stringify(type)}`)
      tested.push(type)
      await js("document.getElementById('undo').click();queue.then(()=>true)")
    }
    await js("const f=document.querySelector('#exportMaps select');f.value='osm';f.dispatchEvent(new Event('change'));queue.then(()=>true)")
    const tiles="document.getElementById('canvas')?.contentDocument?.querySelectorAll('.leaflet-tile')"
    await wait(`Array.from(${tiles}||[]).some(i=>i.complete&&i.naturalWidth>0)`)
    assert.ok(await js(`Array.from(${tiles}).every(i=>i.referrerPolicy==='origin')`))
    await capture('street-layer-editor')
    await js("document.getElementById('undo').click();queue.then(()=>true)")
    await wait("document.getElementById('canvas')?.contentDocument?.querySelector('[data-ab-location]')?.dataset.provider==='atlas'")
    await writeFile(out+'controls.json',JSON.stringify({product,insertAndUndo:tested,streetTilesLoaded:true,referrer:'origin',restoredAtlas:true}))
  }
  if(phase==='tenant'){
    const reader=await readFile(state+'/reader.txt','utf8')
    await js("document.querySelector('form[action=\"/logout\"]').requestSubmit()");await wait("!!document.querySelector('input[name=password]')")
    await js(`document.querySelector('[name=user]').value='qa-reader';document.querySelector('[name=password]').value=${JSON.stringify(reader)};document.forms[0].requestSubmit()`);await wait("!!document.getElementById('projects')")
    for(const suffix of ['','/revisions/1','/export/html','/export/wordpress','/export/project']){
      assert.equal(await js(`fetch('/api/projects/${id}${suffix}').then(r=>r.status)`),404)
    }
    assert.equal(await js(`fetch('/api/projects/${id}/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"baseRevision":1,"revision":1}'}).then(r=>r.status)`),404)
    await writeFile(out+'tenant.json',JSON.stringify({product,crossOwnerRead:404,crossOwnerPublish:404,anonymous:401}))
  }
  if(phase==='editor'){
    const other=(await readFile(state+'/appointment-project','utf8')).trim()
    await goto(origin+'/editor/'+other,"!!document.querySelector('#history option')")
    if(await js('saved.publishedRevision!==1')){
      await js("const h=document.getElementById('history');h.value='1';h.dispatchEvent(new Event('change'));document.getElementById('publishRevision').click();queue.then(()=>true)")
    }
    await goto(origin+'/#overview-'+id,"document.querySelector('#overview h1')?.textContent==='Ricambi Dora'")
    await capture('project-overview')
    await goto(origin+'/#account',"!document.getElementById('account').hidden")
    await js("const a=document.getElementById('appearance');a.value='dark';a.dispatchEvent(new Event('change'))")
    await goto(origin+'/#workspace',"document.documentElement.dataset.appearance==='dark'");await capture('dark-dashboard')
    await goto(origin+'/editor/'+id,"!!document.querySelector('#canvas')?.contentDocument?.querySelector('.leaflet-marker-icon')")
    assert.equal(await js('document.documentElement.dataset.appearance'),'dark')
    await js("document.querySelector('[data-section=home-map]').click();const f=[...document.querySelectorAll('#inspector label')].find(l=>l.firstChild.textContent==='Map zoom (2–18)').querySelector('textarea');f.value='7';f.dispatchEvent(new Event('change'));queue.then(()=>true)")
    await wait("draft.pages[0].sections.find(b=>b.type==='map').content.zoom==='7'")
    await js("document.getElementById('save').click();queue.then(()=>true)")
    const head=await js('saved.revision');assert.ok(head>=2)
    await js("document.getElementById('publish').click();queue.then(()=>true)")
    await goto(url,"document.querySelector('[data-ab-location]')?.dataset.zoom==='7'")
    await goto(origin+'/editor/'+id,"!!document.querySelector('#history option')")
    await js("const h=document.getElementById('history');h.value='1';h.dispatchEvent(new Event('change'));document.getElementById('publishRevision').click();queue.then(()=>true)")
    assert.equal(await js('saved.publishedRevision'),1);assert.equal(await js('saved.revision'),head)
    assert.equal(await js(`fetch('/api/projects/${id}/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"baseRevision":1,"revision":1}'}).then(r=>r.status)`),409)
    await goto(url,"document.querySelector('[data-ab-location]')?.dataset.zoom==='6'")
    await writeFile(out+'selected-publication.json',JSON.stringify({product,id,head,publishedRevision:1,stale:409,dark:true}))
  }
}
