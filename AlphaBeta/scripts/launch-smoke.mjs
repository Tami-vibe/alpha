import {readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
export async function launchSmoke({state,origin,config,js,wait,goto,call,capture,product}){
  assert.ok(state.endsWith('/unified-qa'))
  const phase=process.env.LAUNCH_PHASE||'after'
  const prior=(await readFile(state+'/studio-project','utf8')).trim()
  const screenshot=async(name,selector)=>{
    await wait('!!document.querySelector('+JSON.stringify(selector)+')')
    await js("document.querySelector("+JSON.stringify(selector)+").scrollIntoView({block:'center',behavior:'instant'});document.fonts.ready.then(()=>true)")
    if(phase==='outputs'&&selector==='[data-ab-location]'){
      await wait("document.querySelector('[data-ab-location]').dataset.layer==='streets'&&[...document.querySelectorAll('.leaflet-tile')].some(i=>i.classList.contains('leaflet-tile-loaded'))")
      await js("new Promise(done=>setTimeout(()=>done(true),450))")
      await wait("[...document.querySelectorAll('.leaflet-tile-loaded')].some(i=>{const t=i.getBoundingClientRect(),m=document.querySelector('[data-ab-location]').getBoundingClientRect();return i.naturalWidth>0&&t.left<m.right&&t.right>m.left&&t.bottom>m.top&&t.top<m.bottom})")
    }
    await capture('launch-'+phase+'-'+name)
  }
  if(phase==='before'){
    await capture('launch-before-dashboard')
    await goto(origin+'/editor/'+prior,"!!document.querySelector('#canvas')?.contentDocument?.querySelector('h1')")
    await js("select('home-hero')");await capture('launch-before-editor')
    for(const [name,url] of [['site',config.SiteOrigin+'/s/'+prior+'/'],['wordpress','http://127.0.0.1:9705/']]){
      await goto(url,"!!document.querySelector('.ab-feature')")
      for(const [part,selector] of Object.entries({hero:'.ab-feature',services:'#home-services',map:'[data-ab-location]',footer:'footer'}))await screenshot(name+'-'+part,selector)
    }
    return
  }
  const frame="document.querySelector('#canvas').contentDocument"
  const projectFile=state+'/launch-project'
  const project=async()=>(await readFile(projectFile,'utf8')).trim()
  const editor=id=>origin+'/editor/'+id
  const set=(name,value)=>js("(()=>{const e=[...document.querySelectorAll('[data-field]')].find(x=>x.dataset.field==="+JSON.stringify(name)+");e.value="+JSON.stringify(value)+";e.dispatchEvent(new Event('change'));return queue.then(()=>true)})()")
  const press=id=>js("document.getElementById("+JSON.stringify(id)+").click();queue.then(()=>true)")
  if(phase==='create'){
    let id=await readFile(projectFile,'utf8').catch(()=>'')
    const prompt='Name: Autojolly Milano; Officina multimarca; City: Milano; Address: Via Crescenzago 23, 20134 Milano; Phone: 02 215 8466; VAT: 09673240967; Services: tagliando, diagnosi, gomme, freni, clima, olio; Goal: estimate; Coordinates: 45.4877974,9.241994; Hours: Lun–ven 08:00–12:00 e 14:00–18:00 · Sab 09:00–12:00 · Dom chiuso; Headline: La tua officina a Lambrate; Summary: Officina multimarca in via Crescenzago, nel quartiere Lambrate di Milano; Trust strip: Assistenza multimarca · Milano Lambrate'
    if(!id){
      await goto(origin+'/#generate',"!!document.querySelector('#create textarea')")
      await js("document.querySelector('#create textarea').value="+JSON.stringify(prompt)+";document.querySelector('#create').requestSubmit()")
      await wait("!!document.querySelector('#status a')")
      id=await js("document.querySelector('#status a').pathname.split('/')[2]")
      await writeFile(projectFile,id)
    }
    await goto(editor(id),"!!"+frame+".querySelector('.ab-marketing')")
    if(await js('saved.publishedRevision')===0){
      await js("select('home-hero')")
      const heading=await js('block().content.title')
      await js("document.querySelector('[data-layout=split]').click();queue.then(()=>true)");assert.equal(await js('block().content.title'),heading);await press('undo')
      await set('body','Tagliando, freni o una spia da controllare? Scegli l’intervento e prepara i dati della tua auto per parlarne con l’officina.')
      await set('rating','Esempio di valutazione · anteprima')
      await wait("!!"+frame+".querySelector('.ab-rating')");await press('undo')
      await set('presentation','video');await set('clip','brake-disc');await set('clip','headlight')
      async function upload(selector,file){
        const {root}=await call('DOM.getDocument')
        const {nodeId}=await call('DOM.querySelector',{nodeId:root.nodeId,selector})
        assert.ok(nodeId,selector)
        await call('DOM.setFileInputFiles',{nodeId,files:[path.resolve(file)]})
      }
      await upload('#inspector input[accept="image/jpeg,image/png"]','automotive/src/assets/photos/workshop-lift.jpg')
      await wait("block()?.media[0].asset.startsWith('image-')")
      await upload('#inspector input[accept="video/mp4"]',state+'/launch-upload.mp4')
      await wait("block()?.content.clip?.startsWith('video-')")
      await js("select('home-services')");await js("document.querySelector('[data-layout=rail]').click();queue.then(()=>true)")
      await set('Card icon','wheel')
      await js("select('home-map')");await set('Map arrangement','wide');await set('Map arrangement','dark');await set('Map arrangement','split')
      await press('save');assert.equal(await js('saved.revision'),2)
      await goto(editor(id),"!!"+frame+".querySelector('.ab-marketing video')")
      await js("select('home-hero')");assert.ok(await js("block().content.clip.startsWith('video-')"))
      await press('publish')
    }
    assert.equal(await js('saved.publishedRevision'),2)
    await writeFile(state+'/smoke/launch-owner.json',JSON.stringify({id,product,prompt,published:2,imageUpload:true,mp4Upload:true,libraryVideo:true,ratingPreviewRemoved:true,layoutUndo:true},null,2));return
  }
  const id=await project()
  const site=config.SiteOrigin+'/s/'+id+'/'
  if(phase==='native'){
    const {premiumSmoke}=await import('./premium-smoke.mjs')
    return premiumSmoke({state,config,origin,js,wait,goto,call,capture,product,studioNative:true,launchNative:true})
  }
  if(phase==='finish'){
    await goto(editor(id),"!!"+frame+".querySelector('.ab-marketing video')")
    if(await js('saved.revision')===2){
      await js("select('home-hero')")
      for(const [field,value] of Object.entries({
        'Heading (English)':'Your workshop in Lambrate',
        'Description (English)':'Due for a service, concerned about your brakes or checking a warning light? Choose a service and prepare your vehicle details before speaking with the workshop.',
        'Button text (English)':'Prepare a request','Second button text (English)':'Explore services',
        'Trust strip (English)':'Multi-brand servicing · Milano Lambrate',
        info:'Via Crescenzago 23, 20134 Milano · 02 215 8466'
      }))await set(field,value)
      await js("document.querySelector('#tree [data-type=footer]').click()")
      await set('address','Via Crescenzago 23, 20134')
      await set('specialties','Diagnosi elettronica · Pneumatici · Climatizzazione')
      await press('save')
      assert.equal(await js('saved.revision'),3,await js('status.textContent'))
    }
    await goto(editor(id),"!!"+frame+".querySelector('.ab-marketing video')")
    await js("select('home-hero')")
    assert.equal(await js('block().content.titleEn'),'Your workshop in Lambrate')
    if(await js('saved.publishedRevision')!==3)await press('publish')
    assert.equal(await js('saved.publishedRevision'),3)
    await writeFile(state+'/smoke/launch-finish.json',JSON.stringify({id,product,revision:3,published:3,authoredEnglish:true,saveReload:true},null,2));return
  }
  if(phase==='builder'){
    await js("document.querySelector('#findProject').value='Autojolly';document.querySelector('#findProject').dispatchEvent(new Event('input'))")
    assert.equal(await js("document.querySelectorAll('#projects li:not([hidden])').length"),1)
    for(const [value,count] of [['false',0],['true',1],['',1]]){
      await js("document.querySelector('#projectState').value="+JSON.stringify(value)+";document.querySelector('#projectState').dispatchEvent(new Event('change'))")
      assert.equal(await js("document.querySelectorAll('#projects li:not([hidden])').length"),count)
    }
    for(const mode of ['light','dark']){
      if(await js('document.documentElement.dataset.appearance')!==mode)await js("document.querySelector('.night').click()")
      await capture('launch-after-dashboard-'+mode)
      await goto(editor(id),"!!"+frame+".querySelector('.ab-marketing video')")
      assert.equal(await js('document.documentElement.dataset.appearance'),mode)
      await js("select('home-hero');document.querySelectorAll('#inspector>.property-group').forEach(d=>d.open=['Layout','Marketing details'].includes(d.firstChild.textContent))")
      await capture('launch-after-editor-'+mode)
      await goto(origin,"!!document.querySelector('#projects li')")
    }
    await goto(editor(id),"!!"+frame+".querySelector('.ab-marketing video')")
    for(const kind of ['header','footer']){
      await js("document.querySelector('#tree [data-type="+kind+"]').click()")
      if(kind==='header'){await set('Navigation layout','capsule');await set('Header position','overlay');await wait("!!"+frame+".querySelector('.design-menu-capsule')");await press('undo');await press('undo')}
      else{await set('Footer arrangement','columns');await wait("!!"+frame+".querySelector('.design-footerLayout-columns')");await press('undo')}
    }
    await js("select('home-hero')")
    for(const mode of ['original','split','centered','spotlight','immersive','cinema']){
      await js("document.querySelector('[data-layout="+mode+"]').click();queue.then(()=>true)")
      await wait("!!"+frame+".querySelector('#home-hero[data-layout="+(mode==='cinema'?'immersive':mode)+"]"+(mode==='cinema'?' video':'')+"')")
      await press('undo')
    }
    await js("select('home-services')")
    const grids={}
    for(const mode of ['gallery-grid','four-up','night-grid']){
      await js("document.querySelector('[data-layout="+mode+"]').click();queue.then(()=>true)")
      await wait("!!"+frame+".querySelector('[data-layout="+mode+"] [data-part=items] img')")
      const track=frame+".querySelector('[data-layout="+mode+"] [data-part=items]')"
      grids[mode]=await js("getComputedStyle("+track+").gridTemplateColumns.split(' ').length")
      assert.equal(grids[mode],mode==='four-up'?4:3)
      await js(track+".scrollIntoView({block:'center',behavior:'instant'})")
      await capture('launch-builder-'+mode)
      await press('undo')
    }
    await writeFile(state+'/smoke/launch-builder.json',JSON.stringify({product,grids,appearance:['light','dark'],projectFilters:true,heroLayouts:true},null,2))
    await press('expand');assert.ok(await js("document.body.classList.contains('full-preview')"));await js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");assert.equal(await js('dirty()'),false)
    return
  }
  if(phase==='responsive'){
    const widths=[]
    for(const width of [768,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
      await goto(origin,"!!document.querySelector('#projects li')")
      assert.ok(await js("document.documentElement.scrollWidth<=innerWidth"))
      await capture('launch-after-dashboard-'+width)
      await goto(editor(id),"!!"+frame+".querySelector('.ab-marketing video')")
      if(width===390){
        await js("document.querySelector('button[data-panel=outline]').click();document.querySelector('[data-section=home-hero]').click()")
        assert.equal(await js('document.body.dataset.panel'),'settings')
        await js("document.querySelector('button[data-panel=canvas]').click()")
      }
      assert.ok(await js("document.documentElement.scrollWidth<=innerWidth"))
      await capture('launch-after-editor-'+width)
      widths.push(width)
    }
    const languages={}
    for(const [locale,expected] of [['en-US','en'],['it-IT','it'],['en-IT','it']]){
      await call('Network.setUserAgentOverride',{userAgent:await js('navigator.userAgent'),acceptLanguage:locale})
      await goto(site,"!!document.querySelector('.ab-language select')")
      assert.equal(await js('navigator.language'),locale)
      const selected=await js("document.querySelector('.ab-language select').value")
      assert.equal(selected,expected);languages[locale]=selected
    }
    await writeFile(state+'/smoke/launch-responsive.json',JSON.stringify({product,widths,languages},null,2));return
  }
  if(phase==='outputs'){
    const report={}
    await call('Network.enable')
    for(const [name,url] of [['hosted',site],['html','http://127.0.0.1:9712/'],['wordpress','http://127.0.0.1:9714/']]){
      await call('Network.setBlockedURLs',{urls:name==='html'?['*alphabeta.localhost*']:[]})
      const dims=width=>call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
      await dims(1440)
      await goto(url,"!!document.querySelector('.ab-language select')&&!!document.querySelector('.ab-rail-controls')")
      const lang="document.querySelector('.ab-language select')"
      await js(lang+".value='en';"+lang+".dispatchEvent(new Event('change'))")
      await wait("[...document.querySelectorAll('header a')].some(a=>a.textContent.trim()==='Services')")
      await goto(url,"document.querySelector('.ab-language select')?.value==='en'")
      await wait("document.querySelector('#home-hero h1')?.textContent.trim()==='Your workshop in Lambrate'")
      await js(lang+".value='it';"+lang+".dispatchEvent(new Event('change'))")
      await wait("[...document.querySelectorAll('header a')].some(a=>a.textContent.trim()==='Servizi')")
      await wait("document.querySelector('[data-ab-location]')?.dataset.layer==='streets'&&[...document.querySelectorAll('.leaflet-tile')].some(i=>i.naturalWidth>0)")
      await js("document.querySelector('.ab-video-switch').focus()")
      for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:type==='keyDown'?'\r':''})
      await wait("document.querySelector('video').currentTime>.35")
      await capture('launch-after-playing-'+name)
      const clip=await js("({w:document.querySelector('video').videoWidth,h:document.querySelector('video').videoHeight})")
      assert.equal(clip.w,640)
      await js("document.querySelector('.ab-video-switch').click()")
      await goto(url,"document.querySelector('.ab-language select')?.value==='it'&&!!document.querySelector('.ab-rail-controls')")
      await wait("document.querySelector('#home-hero h1')?.textContent.trim()==='La tua officina a Lambrate'")
      await js("document.querySelector('.ab-preferences').click()")
      const consent="[...document.querySelectorAll('[role=dialog] button,.ab-consent button')].find(b=>b.textContent.trim()==='Rifiuta'&&b.offsetWidth)"
      await wait("!!("+consent+")");await js("("+consent+").click()")
      const widths=[]
      for(const w of [1440,768,390]){
        await dims(w)
        if(name==='wordpress'&&w===768){
          await wait("document.querySelector('.ab-header .wp-block-navigation__responsive-container-open')?.offsetWidth>0")
          await js("document.querySelector('.ab-header .wp-block-navigation__responsive-container-open').click()")
          await wait("!!document.querySelector('.ab-header .is-menu-open')")
          await js("document.querySelector('.ab-header .wp-block-navigation__responsive-container-close').click()")
        }
        const geometry=await js("(()=>{const m=document.querySelector('[data-ab-location]').getBoundingClientRect(),rail=document.querySelector('[data-layout=rail] [data-part=items],.ab-services.ab-rail .wp-block-post-template');return {width:innerWidth,overflow:document.documentElement.scrollWidth>innerWidth,mapInside:m.left>=-1&&m.right<=innerWidth+1,mapHeight:m.height,cards:rail.children.length,scroll:rail.scrollWidth>rail.clientWidth}})()")
        assert.ok(!geometry.overflow&&geometry.mapInside&&geometry.mapHeight>250&&geometry.scroll&&geometry.cards>=4,JSON.stringify({name,geometry}))
        widths.push(geometry)
        await js("window.scrollTo({top:0,behavior:'instant'})");await capture('launch-after-'+name+'-hero-'+w)
        for(const [part,sel] of [['services','#home-services'],['map','[data-ab-location]'],['footer','footer']])await screenshot(name+'-'+part+'-'+w,sel)
      }
      await js("document.querySelector('.ab-rail-controls button:last-child').click()")
      await wait("document.querySelector('[data-layout=rail] [data-part=items],.ab-services.ab-rail .wp-block-post-template').scrollLeft>10")
      const wp=name==='wordpress'
      const routes=['services','about','gallery','faq','estimate','accessibility',...(wp?[]:['privacy','cookies','service-freni'])]
      for(const slug of routes){
        await goto(url+slug+(wp?'/':'.html'),"!!document.querySelector('h1')")
        assert.equal(await js("performance.getEntriesByType('navigation')[0].responseStatus"),200,slug)
      }
      assert.equal(await js("fetch('"+url+"missing-test-page').then(r=>r.status)"),404)
      const sitemap=await js("fetch('"+url+(wp?'wp-sitemap.xml':'sitemap.xml')+"').then(async r=>r.ok&&(await r.text()).includes('<loc>'))")
      assert.ok(sitemap,name+' sitemap')
      report[name]={widths,clip,routes,sitemap,streetTiles:true,carousel:true,languageOverride:true,authoredEnglishHero:true,cookieReopen:true}
      await writeFile(state+'/smoke/launch-outputs.json',JSON.stringify({product,report},null,2))
    }
  }
}
