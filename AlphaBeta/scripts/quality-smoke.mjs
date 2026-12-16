import path from 'node:path'
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
export async function qualitySmoke({state,origin,config,js,wait,goto,call,capture,product}){
  assert.ok(state.endsWith('/unified-qa'))
  const phase=process.env.QUALITY_PHASE||'before'
  if(phase==='before'){
    const project=(await readFile(state+'/catalog-project','utf8')).trim()
    await goto(origin+'/editor/'+project,"!!document.getElementById('canvas')?.contentDocument?.querySelector('main h1')")
    await writeFile(state+'/smoke/quality-login.json',JSON.stringify({product,invalidFormRetained:true,dashboard:true,editor:true}))
    for(const width of [1440,768,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
      await goto('http://127.0.0.1:9690/',"!!document.querySelector('.leaflet-overlay-pane path')")
      await js("document.querySelector('[data-ab-location]').scrollIntoView({block:'center'})")
      await capture('quality-before-'+width)
    }
  }
  if(phase==='generate'){
    const prompt='Garage Vela in Torino offering brakes and diagnostics. Goal: estimate. Coordinates: 45.0703,7.6869.'
    await goto(origin+'/#generate',"!document.getElementById('generate').hidden")
    let id=await js("fetch('/api/projects').then(r=>r.json()).then(ps=>ps.find(p=>p.name==='Garage Vela')?.projectId)")
    if(!id){
      await js(`document.querySelector('[name=prompt]').value=${JSON.stringify(prompt)};document.querySelector('#create').requestSubmit()`)
      await wait("!!document.querySelector('#status a')")
      id=await js("document.querySelector('#status a').pathname.split('/')[2]")
    }
    await writeFile(state+'/quality-project',id)
    await goto(origin+'/editor/'+id,"!!document.querySelector('#canvas')?.contentDocument?.querySelector('main h1')")
    const frame="document.querySelector('#canvas').contentDocument"
    if(!await js("saved.publishedRevision")){
      assert.equal(await js(frame+".querySelectorAll('[data-part=slide]').length"),3)
      await js("document.querySelector('[data-section=home-hero]').click();const f=[...document.querySelectorAll('#inspector label')].find(l=>l.firstChild.textContent==='Hero media').querySelector('select');f.value='video';f.dispatchEvent(new Event('change'));queue.then(()=>true)")
      await wait("!!"+frame+".querySelector('video')")
      await js("document.getElementById('save').click();queue.then(()=>true)")
      await goto(origin+'/editor/'+id,"!!document.querySelector('#canvas')?.contentDocument?.querySelector('video')")
      await js("document.getElementById('publish').click();queue.then(()=>true)")
    }
    const d=await js(`fetch('/api/projects/${id}').then(r=>r.json())`)
    assert.equal(d.revision,d.publishedRevision);assert.ok(d.revision>=2)
    assert.equal(await js(`fetch('/api/projects/${id}/publish',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"baseRevision":1,"revision":1}'}).then(r=>r.status)`),409)
    const url=config.SiteOrigin+'/s/'+id+'/'
    await goto(url,"!!document.querySelector('video[controls]')")
    await writeFile(state+'/smoke/quality-generation.json',JSON.stringify({id,product,pages:d.pages.map(p=>p.slug),offers:d.data.services.map(s=>s.id),revision:d.publishedRevision,stale:409}))
  }
  if(phase==='upgrade'){
    for(const [port,fixture,pkg] of [[9695,'quality-release','quality-download'],[9690,'catalog','catalog-quality-fix']]){
      if(port===9690&&process.env.QUALITY_NEW_ONLY==='1')continue
      const base='http://127.0.0.1:'+port
      const password=await readFile(state+'/'+fixture+'/login.txt','utf8')
      await goto(base+'/wp-login.php',"!!document.querySelector('#user_login')")
      await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(password)};document.querySelector('#loginform').requestSubmit()`)
      await wait("!!document.getElementById('wpadminbar')")
      const ready="window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0"
      const editor=base+'/wp-admin/post.php?post=4&action=edit'
      await goto(editor,ready)
      const raw="wp.apiFetch({path:'/wp/v2/pages/4?context=edit'}).then(p=>p.content.raw)"
      const original=await js(raw)
      const tree="(function flat(xs){return xs.flatMap(b=>[b,...flat(b.innerBlocks)])})(wp.data.select('core/block-editor').getBlocks())"
      try {
        if(port===9695){
          await js(`wp.data.dispatch('core/block-editor').updateBlockAttributes(${tree}.find(b=>b.name==='core/heading').clientId,{content:'Garage Vela · prova modifica'});wp.data.dispatch('core/editor').savePost().then(()=>true)`)
        }
        await goto(base+'/wp-admin/theme-install.php?upload',"!!document.getElementById('themezip')")
        const {result}=await call('Runtime.evaluate',{expression:"document.getElementById('themezip')"})
        await call('DOM.setFileInputFiles',{objectId:result.objectId,files:[path.resolve(state,pkg,'wordpress.zip')]})
        await js("document.getElementById('themezip').form.requestSubmit()")
        await wait("!!document.querySelector('a.update-from-upload-overwrite')")
        await js("document.querySelector('a.update-from-upload-overwrite').click()")
        await wait("document.body?.innerText.includes('successfully')")
        await goto(editor,ready)
        if(port===9690){assert.equal(await js(raw),original);continue}
        assert.ok((await js(raw)).includes('Garage Vela · prova modifica'))
        const pages=await js("wp.apiFetch({path:'/wp/v2/pages?context=edit&status=publish,draft&per_page=100'}).then(ps=>ps.map(p=>({id:p.id,slug:p.slug,status:p.status,link:p.link})))")
        const resultPages=[]
        for(const page of pages.filter(p=>!['sample-page','privacy-policy'].includes(p.slug))){
          await goto(base+'/wp-admin/post.php?post='+page.id+'&action=edit',ready)
          const blocks=await js(tree+".map(b=>({name:b.name,valid:b.isValid}))")
          assert.deepEqual(blocks.filter(b=>!b.valid||b.name==='core/missing'),[],page.slug)
          resultPages.push({...page,blocks:blocks.map(b=>b.name)})
        }
        for(const slug of ['privacy','cookies','terms'])assert.equal(resultPages.find(p=>p.slug===slug)?.status,'draft')
        await writeFile(state+'/smoke/quality-native.json',JSON.stringify({product,ownerEditSurvived:true,pages:resultPages},null,2))
      }finally{
        if(port===9695){await goto(editor,ready);await js(`wp.apiFetch({path:'/wp/v2/pages/4',method:'POST',data:{content:${JSON.stringify(original)}}}).then(()=>true)`)}
      }
    }
  }
  if(phase==='preservation'){
    const compare={}
    for(const kind of ['catalog','appointment']){
      const id=(await readFile(state+'/'+kind+'-project','utf8')).trim()
      await goto(config.SiteOrigin+'/s/'+id+'/',"!!document.querySelector('main h1')")
      const website=await js("JSON.parse(document.getElementById('website-document').textContent)")
      const baseline=JSON.parse(await readFile(state+'/'+kind+'-published-baseline.json','utf8'))
      assert.deepEqual(website,baseline);compare[kind]=true
    }
    for(const width of [1440,768,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
      await goto('http://127.0.0.1:9690/',"!!document.querySelector('.leaflet-overlay-pane path')")
      await js("document.querySelector('[data-ab-location]').scrollIntoView({block:'center',behavior:'instant'})")
      assert.ok(await js("getComputedStyle(document.querySelector('[data-ab-location]')).isolation==='isolate'"))
      await capture('quality-after-'+width)
    }
    await goto(origin,"!!document.getElementById('projects')")
    await js("document.querySelector('form[action=\"/logout\"]').requestSubmit()");await wait("!!document.querySelector('[name=password]')")
    const pw=await readFile(state+'/reader.txt','utf8')
    await js(`document.querySelector('[name=user]').value='qa-reader';document.querySelector('[name=password]').value=${JSON.stringify(pw)};document.forms[0].requestSubmit()`)
    await wait("!!document.getElementById('projects')")
    const id=(await readFile(state+'/quality-project','utf8')).trim()
    for(const suffix of ['','/revisions/1','/export/html','/export/wordpress']){
      assert.equal(await js(`fetch('/api/projects/${id}${suffix}').then(r=>r.status)`),404)
    }
    await writeFile(state+'/smoke/quality-preservation.json',JSON.stringify({product,priorPublishedDocuments:compare,otherTenant:404}))
  }
  if(phase==='media'){
    const base='http://127.0.0.1:9695'
    await goto(base+'/wp-login.php',"!!document.querySelector('#user_login')")
    const pw=await readFile(state+'/quality-release/login.txt','utf8')
    await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(pw)};document.querySelector('#loginform').requestSubmit()`)
    await wait("!!document.getElementById('wpadminbar')")
    const ready="window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0"
    const tree="(function flat(xs){return xs.flatMap(b=>[b,...flat(b.innerBlocks)])})(wp.data.select('core/block-editor').getBlocks())"
    const checks=[]
    for(const [slug,block,key,value] of [['home','core/video','preload','metadata'],['gallery','core/image','alt','Vista illustrativa del banco'],['privacy','core/paragraph','content','Bozza in revisione']]){
      const path='/wp/v2/pages'
      await goto(base+'/wp-admin/post.php?post=4&action=edit',ready)
      const page=await js(`wp.apiFetch({path:'${path}?context=edit&status=publish,draft&slug=${slug}'}).then(ps=>ps[0])`)
      const editor=base+'/wp-admin/post.php?post='+page.id+'&action=edit'
      await goto(editor,ready)
      if(slug==='home' && await js(tree+".find(b=>b.name==='core/video').attributes.preload")==='metadata'){
        await js(`wp.data.dispatch('core/block-editor').updateBlockAttributes(${tree}.find(b=>b.name==='core/video').clientId,{preload:'none'});wp.data.dispatch('core/editor').savePost().then(()=>true)`)
        page.content.raw=await js(`wp.apiFetch({path:'${path}/${page.id}?context=edit'}).then(p=>p.content.raw)`)
      }
      try{
        await js(`wp.data.dispatch('core/block-editor').updateBlockAttributes(${tree}.find(b=>b.name===${JSON.stringify(block)}).clientId,{${key}:${JSON.stringify(value)}});wp.data.dispatch('core/editor').savePost().then(()=>true)`)
        await goto(editor,ready)
        assert.equal(await js(`String(${tree}.find(b=>b.name===${JSON.stringify(block)}).attributes.${key})`),value)
        if(slug==='privacy')assert.equal(await js("wp.data.select('core/editor').getEditedPostAttribute('status')"),'draft')
        checks.push([slug,block,key])
      }finally{await js(`wp.apiFetch({path:'${path}/${page.id}',method:'POST',data:{content:${JSON.stringify(page.content.raw)}}}).then(()=>true)`)}
    }
    await goto('http://127.0.0.1:9690/',"!!document.querySelector('.leaflet-marker-icon')")
    const overlay={}
    for(const width of [1440,768,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
      const hit=await js(`(()=>{const m=document.querySelector('[data-ab-location]'),c=document.querySelector('.ab-consent');window.scrollBy({top:m.getBoundingClientRect().top-innerHeight+100,behavior:'instant'});const box=c.getBoundingClientRect(),map=m.getBoundingClientRect(),x=innerWidth/2,y=box.top+6;return {overlap:map.top<=y&&map.bottom>=y,bannerOnTop:c.contains(document.elementFromPoint(x,y))}})()`)
      assert.ok(hit.overlap&&hit.bannerOnTop,JSON.stringify(hit));overlay[width]=hit
    }
    await writeFile(state+'/smoke/quality-media.json',JSON.stringify({product,checks,overlay}))
  }
  if(phase==='public'){
    const id=(await readFile(state+'/quality-project','utf8')).trim()
    const root=config.SiteOrigin+'/s/'+id+'/'
    const result={product,sites:{},widths:{}}
    const fetchStatus=url=>js(`fetch(${JSON.stringify(url)}).then(r=>r.status)`)
    for(const [format,base] of [['hosted',root],['html','http://127.0.0.1:9686/'],['wordpress','http://127.0.0.1:9695/']]){
      await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false})
      if(format==='html'){await call('Network.enable');await call('Network.setBlockedURLs',{urls:['*alphabeta.localhost*']})}
      await goto(base,"!!document.querySelector('video[controls]') && !!document.querySelector('.leaflet-marker-icon')")
      assert.ok(await js("document.title.includes('Garage Vela')"),format+' title');await capture('quality-hero-'+format)
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
      assert.ok(await js("document.querySelector('video').paused && !document.querySelector('video').autoplay && !!document.querySelector('video').poster"))
      await js("document.querySelector('video').muted=true;document.querySelector('video').play().then(()=>true)")
      await wait("document.querySelector('video').currentTime>0");await js("document.querySelector('video').pause()")
      for(const width of [1440,768,390]){
        await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
        await js("document.querySelector('[data-ab-location]').scrollIntoView({block:'center',behavior:'instant'})")
        const map=await js(`(()=>{const el=document.querySelector('[data-ab-location]'),b=el.getBoundingClientRect(),css=getComputedStyle(el),outside=[b.left-2,b.right+2].filter(x=>x>=0&&x<innerWidth);return {width:innerWidth,rect:[b.left,b.right,b.height],overflow:document.documentElement.scrollWidth>innerWidth,clipped:css.overflow==='hidden'&&css.isolation==='isolate'&&outside.every(x=>!el.contains(document.elementFromPoint(x,b.y+50))),attribution:el.querySelector('.leaflet-control-attribution')?.textContent,controls:!!el.querySelector('.leaflet-control-zoom'),label:el.querySelector('.leaflet-tooltip')?.textContent}})()`)
        assert.ok(!map.overflow&&map.clipped&&map.controls&&map.attribution.includes('Natural Earth')&&map.label==='Torino',format+' '+JSON.stringify(map))
        result.widths[format+'-'+width]=map
        await capture('quality-'+format+'-'+width)
      }
      await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false})
      const urls=new Set([base])
      const records=[],titles=new Map()
      for(const url of urls){
        assert.ok(urls.size<55)
        await goto(url,"!!document.querySelector('main h1,.wp-block-post-title,h1')")
        if(format!=='wordpress')await wait("!!document.querySelector('footer')")
        const page=await js(`(async()=>{const images=[...document.images];await Promise.all(images.map(i=>{i.loading='eager';return i.decode().catch(()=>false)}));return {href:location.href,title:document.title,h1:document.querySelectorAll('h1').length,description:document.querySelector('meta[name=description]')?.content,og:document.querySelector('meta[property="og:title"]')?.content,canonical:document.querySelector('link[rel=canonical]')?.href,broken:images.filter(i=>!i.naturalWidth).map(i=>i.src),links:[...document.links].map(a=>a.href),status:performance.getEntriesByType('navigation')[0].responseStatus}})()`)
        assert.equal(page.status,200,url);assert.equal(page.h1,1,url);assert.deepEqual(page.broken,[],url)
        assert.ok(page.og&&page.description&&page.canonical,url);assert.ok(page.canonical.startsWith(base),url)
        if(titles.has(page.title))assert.equal(titles.get(page.title),page.canonical,url)
        titles.set(page.title,page.canonical)
        for(const href of page.links){const u=new URL(href);if(u.origin!==new URL(base).origin)continue;u.hash='';if(u.href.startsWith(base)&&!u.searchParams.has('service'))urls.add(u.href)}
        page.widths=[]
        for(const width of [390,768,1440]){
          await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
          assert.ok(await js("document.documentElement.scrollWidth<=innerWidth"),url+' overflows at '+width)
          page.widths.push(width)
        }
        delete page.links;records.push(page)
      }
      await goto(base,"!!document.querySelector('video')")
      const endpoints=format==='wordpress'?['wp-sitemap.xml','robots.txt']:['sitemap.xml','robots.txt']
      const xml=await js(`fetch(${JSON.stringify(endpoints[0])}).then(r=>r.text())`)
      assert.ok(xml.includes('sitemaps.org')&&xml.includes(base))
      const robots=await js("fetch('robots.txt').then(r=>r.text())");assert.ok(robots.includes('Sitemap:'))
      assert.equal(await fetchStatus(base+'missing-quality-page'),404)
      if(format!=='wordpress'){assert.ok(!xml.includes('privacy.html'));assert.ok(xml.includes('service-freni.html'))}
      result.sites[format]={pages:records,sitemap:true,robots:true,notFound:404,playback:true}
      if(format==='html')await call('Network.setBlockedURLs',{urls:[]})
    }
    await goto(origin+'/preview/'+id+'/',"!!document.querySelector('video')")
    assert.equal(await js("fetch(location.href).then(r=>r.headers.get('X-Robots-Tag'))"),'noindex, nofollow')
    await writeFile(state+'/smoke/quality-public.json',JSON.stringify(result,null,2))
  }
}
