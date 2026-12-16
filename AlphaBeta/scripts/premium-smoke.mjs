import path from 'node:path'
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
export async function premiumSmoke({state,config,origin,js,wait,goto,call,capture,product,studioNative=false,launchNative=false}){
  assert.ok(state.endsWith('/unified-qa'))
  const phase=studioNative?'native':process.env.PREMIUM_PHASE||'before'
  if(phase==='generate'){
    const prompt='Garage Olmo in Torino offering brakes and diagnostics. Goal: estimate. Coordinates: 45.0703,7.6869.'
    await goto(origin+'/#generate',"!document.getElementById('generate').hidden")
    let id=await js("fetch('/api/projects').then(r=>r.json()).then(ps=>ps.find(p=>p.name==='Garage Olmo')?.projectId)")
    if(!id){
      await js(`document.querySelector('[name=prompt]').value=${JSON.stringify(prompt)};document.querySelector('#create').requestSubmit()`)
      await wait("!!document.querySelector('#status a')")
      id=await js("document.querySelector('#status a').pathname.split('/')[2]")
    }
    await writeFile(state+'/premium-project',id)
    const editor=origin+'/editor/'+id,frame="document.querySelector('#canvas').contentDocument"
    const ready="!!"+frame+".querySelector('.ab-feature-art img')"
    await goto(editor,ready)
    const selectHero=()=>js("select('home-hero')")
    const ctrl=(name,value)=>js(`(()=>{const f=[...document.querySelectorAll('#inspector label')].find(l=>l.firstChild.textContent===${JSON.stringify(name)}).querySelector('select');f.value=${JSON.stringify(value)};f.dispatchEvent(new Event('change'));return queue.then(()=>true)})()`)
    const press=id=>js(`document.getElementById('${id}').click();queue.then(()=>true)`)
    if(!await js('saved.publishedRevision')){
      await selectHero()
      for(const mode of ['filled','none','plain','outline']){
        await ctrl('Section label style',mode);await wait("!!"+frame+".querySelector('.ab-eyebrow-"+mode+"')")
      }
      await ctrl('Hero media','image');await wait(ready)
      assert.equal(await js(frame+".querySelectorAll('.ab-photo-controls').length"),0)
      const first=await js("block().media[0].asset")
      await js("document.querySelector('#inspector details').open=true")
      await wait("document.querySelector('#inspector .photo-choices img')?.naturalWidth>0")
      await js("document.querySelector('#inspector .photo-choices button[aria-pressed=false]').click();queue.then(()=>true)")
      assert.notEqual(await js("block().media[0].asset"),first)
      await press('undo')
      await js("select('home-area');const input=[...document.querySelectorAll('#inspector label')].find(l=>l.firstChild.textContent==='Illustrative hours · unconfirmed').querySelector('textarea');input.value='Sabato, 09:00–12:00';input.dispatchEvent(new Event('change'));queue.then(()=>true)")
      await wait(frame+".querySelector('.ab-sample-hours')?.textContent.includes('Sabato')")
      await selectHero()
      await ctrl('Hero media','video');await wait("!!"+frame+".querySelector('video[controls][poster]')")
      await js(frame+".querySelector('video').load()");await wait(frame+".querySelector('video')?.videoWidth>0")
      const before=await js("block().content.title")
      await js("document.querySelector('[data-layout=split]').click();queue.then(()=>true)")
      await wait("!!"+frame+".querySelector('.ab-feature.ab-split')")
      assert.equal(await js('block().content.title'),before)
      await press('undo');await press('save')
      await goto(editor,"!!"+frame+".querySelector('video[controls]')")
      assert.ok(await js(frame+".querySelector('footer').textContent.includes('Sabato')"))
      await press('original');await wait(ready);await press('save');await press('publish')
    }
    const doc=await js(`fetch('/api/projects/${id}').then(r=>r.json())`)
    assert.equal(doc.publishedRevision,doc.revision);assert.ok(doc.revision>=3)
    const stale=await js(`fetch('/api/projects/${id}/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"baseRevision":1,"revision":1}'}).then(r=>r.status)`)
    assert.equal(stale,409)
    await writeFile(state+'/smoke/premium-generation.json',JSON.stringify({product,prompt,id,revision:doc.revision,stale,sections:doc.pages.map(p=>({page:p.slug,sections:p.sections.map(b=>b.id)})),services:doc.data.services.map(c=>c.id)},null,2))
    return
  }
  const id=(await readFile(state+'/'+(phase==='before'?'quality':'premium')+'-project','utf8')).trim()
  const base=config.SiteOrigin+'/s/'+id+'/'
  if(['video-publish','video-restore','video-check'].includes(phase)){
    const testId=await js("fetch('/api/projects').then(r=>r.json()).then(ps=>ps.find(p=>p.name==='Garage Selva')?.projectId)")
    assert.ok(testId&&testId!==id)
    const project=origin+'/api/projects/'+testId
    const meta=await js(`fetch('${project}').then(r=>r.json())`)
    assert.equal(meta.revision,3)
    if(phase!=='video-check'){
      const revision=phase==='video-publish'?2:3
      await js(`fetch('${project}/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({baseRevision:3,revision:${revision}})}).then(r=>{if(!r.ok)throw Error(r.status);return true})`)
      await writeFile(state+'/premium-video-project',testId)
      return
    }
    const results={}
    for(const [key,url] of [['hosted',config.SiteOrigin+'/s/'+testId+'/'],['html','http://127.0.0.1:9689/'],['wordpress','http://127.0.0.1:9698/']]){
      await goto(url,"!!document.querySelector('video[controls][poster]')")
      results[key]=await js(`(async()=>{const v=document.querySelector('video'),image=new Image();image.src=v.poster;await image.decode();v.muted=true;await v.play();return {width:v.videoWidth,height:v.videoHeight,posterWidth:image.naturalWidth,preload:v.preload,autoplay:v.autoplay}})()`)
      await wait("document.querySelector('video').currentTime>0");await js("document.querySelector('video').pause()")
      assert.equal(results[key].width,960);assert.equal(results[key].autoplay,false)
    }
    await writeFile(state+'/smoke/premium-video.json',JSON.stringify({product,results},null,2));return
  }
  if(phase==='timings'){
    const report={}
    await call('Network.enable');await call('Network.setCacheDisabled',{cacheDisabled:true})
    await call('Page.addScriptToEvaluateOnNewDocument',{source:`window.abMetric={lcp:0,cls:0};new PerformanceObserver(l=>{for(const e of l.getEntries())window.abMetric.lcp=Math.round(e.startTime)}).observe({type:'largest-contentful-paint',buffered:true});new PerformanceObserver(l=>{for(const e of l.getEntries())if(!e.hadRecentInput)window.abMetric.cls+=e.value}).observe({type:'layout-shift',buffered:true})`})
    for(const [name,url] of [['hosted',base],['html','http://127.0.0.1:9688/'],['wordpress','http://127.0.0.1:9697/']]){
      await goto(url,"document.querySelector('.ab-feature-art img')?.naturalWidth>0")
      await wait("abMetric.lcp>0")
      await js("new Promise(done=>setTimeout(()=>done(true),1200))")
      report[name]=await js("({...abMetric,loadMs:Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd),localTransferBytes:performance.getEntriesByType('resource').filter(e=>new URL(e.name).origin===location.origin).reduce((n,e)=>n+e.transferSize,0)})")
    }
    await call('Network.setBlockedURLs',{urls:['*.mp4*']})
    for(const [label,url] of [['staticVideo','http://127.0.0.1:9689/'],['nativeVideo','http://127.0.0.1:9698/']]){
      await goto(url,"!!document.querySelector('video[poster]')")
      await js("document.querySelector('video').load()")
      await wait("!!document.querySelector('video').error")
      report[label]=await js("(async()=>{const v=document.querySelector('video'),p=new Image();p.src=v.poster;await p.decode();return {error:v.error.code,posterWidth:p.naturalWidth,posterHeight:p.naturalHeight,viewport:v.offsetWidth}})()")
      await capture('premium-fallback-'+label)
    }
    await writeFile(state+'/smoke/premium-timings.json',JSON.stringify({product,report},null,2));return
  }
  if(phase==='native'){
    const dir=launchNative&&process.env.COMMERCIAL_WP_DIR?process.env.COMMERCIAL_WP_DIR:launchNative?'launch-final-wp':studioNative?'studio-release':'premium-delivery'
    const wp='http://127.0.0.1:'+(launchNative?(process.env.COMMERCIAL_WP_PORT||'9714'):studioNative?'9705':'9697'),ready="window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0"
    const pw=await readFile(state+'/'+dir+'/login.txt','utf8')
    await goto(wp+'/wp-login.php',"!!document.getElementById('user_pass')")
    await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(pw)};document.querySelector('#loginform').requestSubmit()`)
    await wait("!!document.getElementById('wpadminbar')")
    const installed=JSON.parse(await readFile(state+'/'+dir+'/result.json','utf8'))
    const edit=page=>goto(wp+'/wp-admin/post.php?post='+page+'&action=edit',ready)
    await edit(installed.id)
    const tree="(function flat(xs){return xs.flatMap(b=>[b,...flat(b.innerBlocks)])})(wp.data.select('core/block-editor').getBlocks())"
    if(studioNative){
      const hero=tree+".find(b=>b.attributes.className?.split(' ').includes('ab-owner-hero'))"
      const original=await js(hero+'.attributes.className')
      try{
        await js("document.querySelector('.components-modal__header button[aria-label=Close]')?.click();wp.data.dispatch('core/edit-post').openGeneralSidebar('edit-post/block');wp.data.dispatch('core/block-editor').selectBlock("+hero+".clientId);true")
        const radius="[...document.querySelectorAll('label')].find(l=>l.textContent==='Button shape')?.control"
        await wait("!!("+radius+")")
        await js("(()=>{const control="+radius+";control.value='square';control.dispatchEvent(new Event('change',{bubbles:true}))})()")
        await wait(hero+".attributes.className.includes('design-button-square')")
        await js("wp.data.dispatch('core/editor').savePost().then(()=>true)")
        await edit(installed.id);assert.ok(await js(hero+".attributes.className.includes('design-button-square')"))
        await goto(wp+'/',"!!document.querySelector('.ab-feature-copy a')")
        assert.equal(await js("getComputedStyle(document.querySelector('.ab-feature-copy a')).borderRadius"),'0px')
      }finally{
        await edit(installed.id)
        await js("wp.data.dispatch('core/block-editor').updateBlockAttributes("+hero+".clientId,{className:"+JSON.stringify(original)+"});wp.data.dispatch('core/editor').savePost().then(()=>true)")
      }
    }
    if(dir==='commercial-release'){
      const services=tree+".find(b=>b.attributes.className?.split(' ').includes('ab-services'))"
      const prior=await js(services+'.attributes.className')
      try{
        await js("wp.data.dispatch('core/block-editor').selectBlock("+services+".clientId)")
        const layout="[...document.querySelectorAll('label')].find(l=>l.textContent==='Layout')?.control"
        await wait("!!("+layout+")")
        await js("(()=>{const c="+layout+";c.value='compare';c.dispatchEvent(new Event('change',{bubbles:true}))})()")
        await wait(services+".attributes.className.includes('ab-compare')")
        await js("wp.data.dispatch('core/editor').savePost().then(()=>true)")
        await goto(wp+'/',"!!document.querySelector('.ab-services.ab-compare')")
        assert.equal(await js("document.querySelectorAll('.ab-compare .wp-block-post-template>li').length"),6)
        assert.equal(await js("getComputedStyle(document.querySelector('.ab-compare .wp-block-post-template')).gridTemplateColumns.split(' ').length"),1)
        await capture('commercial-native-comparison-layout')
      }finally{
        await edit(installed.id)
        await js("wp.data.dispatch('core/block-editor').updateBlockAttributes("+services+".clientId,{className:"+JSON.stringify(prior)+"});wp.data.dispatch('core/editor').savePost().then(()=>true)")
      }
    }
    const pages=await js("wp.apiFetch({path:'/wp/v2/pages?context=edit&status=publish,draft&per_page=100'}).then(ps=>ps.map(({id,slug,status,link})=>({id,slug,status,link})))")
    const native=[]
    for(const p of pages.filter(p=>!['sample-page','privacy-policy'].includes(p.slug))){
      await edit(p.id)
      const blocks=await js(tree+".map(b=>({name:b.name,valid:b.isValid}))")
      assert.deepEqual(blocks.filter(b=>!b.valid||b.name==='core/missing'),[],p.slug)
      native.push({...p,blocks:blocks.map(b=>b.name)})
    }
    const about=pages.find(p=>p.slug==='about');await edit(about.id)
    const selector=tree+".find(b=>b.name==='core/heading')"
    const original=await js('String('+selector+'.attributes.content)')
    async function rename(value){await js(`wp.data.dispatch('core/block-editor').updateBlockAttributes(${selector}.clientId,{content:${JSON.stringify(value)}});wp.data.dispatch('core/editor').savePost().then(()=>true)`)}
    try{
      await rename('Garage · verifica editor');
      if(process.env.VERIFY_REPLACEMENT==='1'){
        await goto(wp+'/wp-admin/theme-install.php?upload',"!!document.getElementById('themezip')")
        const {result}=await call('Runtime.evaluate',{expression:"document.getElementById('themezip')"})
        await call('DOM.setFileInputFiles',{objectId:result.objectId,files:[path.resolve(state,dir,'wordpress.zip')]})
        await js("document.getElementById('themezip').form.requestSubmit()")
        await wait("!!document.querySelector('a.update-from-upload-overwrite')")
        await js("document.querySelector('a.update-from-upload-overwrite').click()")
        await wait("document.body?.innerText.includes('successfully')")
      }
      await edit(about.id);assert.equal(await js('String('+selector+'.attributes.content)'),'Garage · verifica editor')
      await goto(about.link,"document.querySelector('h1')?.textContent==='Garage · verifica editor'")
    }finally{await edit(about.id);await rename(original)}
    await writeFile(state+'/smoke/'+(dir==='commercial-wp66'?'commercial-66':dir==='commercial-release'?'commercial':launchNative?'launch':studioNative?'studio':'premium')+'-native.json',JSON.stringify({product,installed,pages:native,themeReplacement:process.env.VERIFY_REPLACEMENT==='1',ownerSaveReload:true,...(dir==='commercial-release'?{nativeComparisonLayout:true}:{}),...(studioNative?{nativeShapeControl:true}:{})},null,2));return
  }
  if(phase==='outputs'){
    const results={}
    await call('Network.enable');await call('Network.setCacheDisabled',{cacheDisabled:true})
    for(const [format,url] of [['hosted',base],['html','http://127.0.0.1:9688/'],['wordpress','http://127.0.0.1:9697/']]){
      const blocks=format==='html'?['*alphabeta.localhost*']:[]
      await call('Network.setBlockedURLs',{urls:blocks})
      await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false})
      await goto(url,"!!document.querySelector('.ab-photo-controls button') && !!document.querySelector('.leaflet-marker-icon')")
      const focus="document.querySelector('.ab-photo-controls button:last-child')" 
      await js(focus+".focus()")
      for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:type==='keyDown'?'\r':''})
      await wait("document.querySelector('.ab-photo-controls span')?.textContent.includes('2 / 3')")
      await wait("document.querySelector('[data-ab-location]').dataset.layer!=='loading'")
      const getMap=()=>js(`(()=>{const e=document.querySelector('[data-ab-location]');return {source:e.dataset.provider,layer:e.dataset.layer,tiles:[...e.querySelectorAll('.leaflet-tile')].filter(i=>i.complete&&i.naturalWidth>0).map(i=>new URL(i.src).pathname),zoom:e.dataset.zoom,attribution:e.querySelector('.leaflet-control-attribution')?.textContent,marker:e.querySelector('.leaflet-tooltip')?.textContent,directions:[...document.links].find(a=>a.href.includes('directions?'))?.href,fallback:e.querySelector('.ab-map-status')?.textContent}})()`)
      if(await js("document.querySelector('[data-ab-location]').dataset.layer==='streets'")){
        await wait("[...document.querySelectorAll('.leaflet-tile')].every(i=>i.complete)")
        await js("new Promise(done=>setTimeout(()=>done(true),450))")
      }
      const map=await getMap()
      assert.equal(map.layer,'streets',format+' '+JSON.stringify(map))
      assert.ok(map.tiles.length>0&&map.marker==='Torino'&&map.attribution.includes('OpenStreetMap'))
      await js("document.querySelector('[data-ab-location]').scrollIntoView({block:'center',behavior:'instant'})")
      await capture('premium-map-'+format)
      await js("window.scrollTo({top:0,behavior:'instant'})")
      if(format==='hosted'){
        for(const part of ['home-benefits','home-estimate-guide','home-area']){
          await js(`document.getElementById('${part}').scrollIntoView({block:'center',behavior:'instant'})`);await capture('premium-section-'+part)
        }
      }
      const pages=new Map()
      const links=new Set([url])
      for(const link of links){
        if(links.size>40)throw Error('Unexpected route count')
        await goto(link,"!!document.querySelector('h1') && !!document.querySelector('footer')")
        const info=await js(`(async()=>{const imgs=[...document.images].filter(i=>!i.closest('.leaflet-container'));await Promise.all(imgs.map(i=>{i.loading='eager';return i.decode().catch(()=>false)}));return {h1:[...document.querySelectorAll('h1')].map(h=>h.textContent),title:document.title,canonical:document.querySelector('link[rel=canonical]')?.href,broken:imgs.filter(i=>!i.naturalWidth).map(i=>i.src),description:document.querySelector('meta[name=description]')?.content,links:[...document.links].map(a=>a.href),status:performance.getEntriesByType('navigation')[0].responseStatus}})()`)
        assert.equal(info.status,200,link);assert.deepEqual(info.broken,[],link)
        for(const href of info.links){const u=new URL(href);u.hash='';if(u.origin===new URL(url).origin&&u.href.startsWith(url)&&!u.searchParams.has('service')&&!u.pathname.includes('/wp-content/')&&!u.pathname.includes('/wp-admin'))links.add(u.href)}
        assert.equal(info.h1.length,1,link);assert.ok(info.description&&info.canonical,link);delete info.links;info.widths={}
        for(const width of [390,768,1440]){
          await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
          info.widths[width]=await js(`(()=>{const f=document.querySelector('.ab-feature'),p=f?.querySelector('.ab-feature-copy>p:not(.ab-kicker)'),h=document.querySelector('h1');return {overflow:document.documentElement.scrollWidth>innerWidth,body:p&&getComputedStyle(p).fontSize,headline:getComputedStyle(h).fontSize,hero:f?.offsetHeight,loadMs:Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd)}})()`)
          assert.equal(info.widths[width].overflow,false,link+' '+width)
          if(link===url||link.includes('about')||link.includes('service-freni'))await capture('premium-output-'+format+'-'+(link===url?'home':link.includes('about')?'about':'detail')+'-'+width)
        }
        pages.set(link,info)
      }
      const detail=[...pages.keys()].find(k=>k.includes('service-freni'))
      await goto(detail,"!!document.querySelector('.ab-feature')")
      const quote=await js("document.querySelector('.ab-feature-copy a.ab-cta,.ab-feature-copy .wp-block-button a').href")
      await goto(quote,"!!document.querySelector('form button[type=submit]')")
      if(format==='wordpress'){
        assert.equal(await js("document.querySelector('.ab-request [name=service]').value"),'freni')
        await js("const f=document.querySelector('.ab-request');f.elements.vehicle.value='Veicolo di prova';f.elements.description.value='Verifica locale';f.requestSubmit()")
        await wait("document.querySelector('.ab-request [role=status]').textContent.includes('Scheda salvata')")
      }else{
        assert.equal(await js("document.getElementById('service').value"),'freni')
        await js("for(const [k,v] of Object.entries({name:'Esempio',brand:'Auto',model:'Prova',phone:'000000',description:'Verifica locale'})){const e=document.getElementById(k);Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e,v);e.dispatchEvent(new Event('input',{bubbles:true}))};document.querySelector('form').requestSubmit()")
        await wait("document.querySelector('main').textContent.includes('Richiesta salvata')")
      }
      assert.ok(await js("JSON.parse(sessionStorage.getItem('alphabeta.lead.last.'+location.pathname)).description.includes('Verifica locale')"))
      await call('Network.setBlockedURLs',{urls:[...blocks,'*tile.openstreetmap.org*']})
      await goto(url,"document.querySelector('[data-ab-location]')?.dataset.layer==='regional' && !!document.querySelector('.leaflet-overlay-pane path')")
      const fallback=await getMap();assert.ok(fallback.fallback.includes('Strade non disponibili')&&fallback.directions)
      const notFound=await js(`fetch(${JSON.stringify(url+'missing-premium-page')}).then(r=>r.status)`);assert.equal(notFound,404)
      results[format]={map,forcedOutage:fallback,pages:Object.fromEntries(pages),keyboardCarousel:true,localWorksheet:true,notFound}
      await writeFile(state+'/smoke/premium-outputs.json',JSON.stringify({product,results},null,2))
    }
    return
  }
  const result={product,views:{}}
  for(const width of [1440,768,390]){
    await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
    for(const [key,url] of [['home',base],['about',base+'about.html'],['services',base+'services.html'],['editor',origin+'/editor/'+id]]){
      await goto(url,key==='editor'?"!!document.getElementById('canvas')?.contentDocument?.querySelector('main h1')":"!!document.querySelector('footer')")
      await js("document.fonts.ready.then(()=>true)")
      if(key==='editor')await js("document.querySelector('[data-section=home-hero]').click()")
      result.views[key+'-'+width]=await js(`(()=>{const p=document.querySelector('.ab-feature-copy>p:not(.ab-kicker), main p:not(.ab-kicker)'),h=document.querySelector('main h1');return {title:h?.textContent,body:p&&getComputedStyle(p).fontSize,headline:h&&getComputedStyle(h).fontSize,overflow:document.documentElement.scrollWidth>innerWidth,loadMs:Math.round(performance.getEntriesByType('navigation')[0].loadEventEnd)}})()`)
      await capture('premium-'+phase+'-'+key+'-'+width)
    }
  }
  await goto(base,"!!document.querySelector('.leaflet-marker-icon')")
  result.map=await js("(()=>{const m=document.querySelector('[data-ab-location]');return {provider:m.dataset.provider,zoom:m.dataset.zoom,tileRequests:performance.getEntriesByType('resource').filter(r=>r.name.includes('tile.openstreetmap.org')).length}})()")
  await writeFile(state+'/smoke/premium-'+phase+'.json',JSON.stringify(result,null,2))
}
