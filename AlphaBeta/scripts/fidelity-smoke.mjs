// Measure the published Rossi fixture, its independent HTML, the native site and its real editor.
import {mkdir,readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

function measure(){
  const box=el=>{const r=el.getBoundingClientRect();return [r.x,r.y+scrollY,r.width,r.height].map(v=>Math.round(v*10)/10)}
  const sample=el=>{if(!el)return null;const s=getComputedStyle(el);return {box:box(el),font:[s.fontFamily,s.fontSize,s.fontWeight,s.lineHeight],color:s.color,bg:s.backgroundColor}}
  const rows={}
  for(const section of document.querySelectorAll('[id^=home-]')){
    const title=section.querySelector('h1,h2');if(!title || !/^home-[a-z]+$/.test(section.id))continue
    rows[section.id]={background:getComputedStyle(section).backgroundColor,box:box(section),title:sample(title),heading:title.textContent,body:sample(section.querySelector('p')),text:section.innerText.trim()}
  }
  const grid=selector=>{const items=[...document.querySelectorAll(selector)].filter(e=>e.getClientRects().length);const boxes=items.map(box);return {first:boxes[0],count:boxes.length,columns:boxes.filter(b=>Math.abs(b[1]-boxes[0][1])<2).length}}
  return {headings:[...document.querySelectorAll('main :is(h1,h2,h3)')].map(h=>[h.tagName,h.textContent]),images:[...document.images].map(i=>({file:new URL(i.src).pathname.split('/').pop(),w:i.getAttribute('width'),h:i.getAttribute('height'),srcset:!!i.srcset,sizes:i.sizes,crop:getComputedStyle(i).objectFit})),resourceErrors:performance.getEntriesByType('resource').filter(r=>r.responseStatus>=400).map(r=>r.name),width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,rows,header:sample(document.querySelector('header')),footer:sample(document.querySelector('footer')),services:grid('#home-services article,#home-services .wp-block-post-template>li'),gallery:grid('#home-gallery figure'),process:grid('#home-process .ab-step,#home-process .grid>div'),buttons:[...document.querySelectorAll('#home-booking button,#home-booking a')].map(sample),badImages:[...document.images].filter(i=>!i.naturalWidth).map(i=>i.currentSrc||i.src),cls:window.layoutShifts??null}
}
export async function fidelity({state,config,js,wait,goto,call,product}){
  const phase=process.env.FIDELITY_PHASE || 'before'
  assert.ok(['before','after'].includes(phase))
  const dir='evidence/wordpress-fidelity/'+phase;await mkdir(dir,{recursive:true})
  const id=(await readFile(state+'/rossi-project','utf8')).trim()
  const root='http://127.0.0.1:'+(process.env.WP_QA_PORT||'9587')
  const qa=state+'/'+(process.env.WP_QA_DIR||'wp-qa')
  const proof={product,id,outputs:{}}
  await call('Page.addScriptToEvaluateOnNewDocument',{source:"window.layoutShifts=0;new PerformanceObserver(list=>{for(const entry of list.getEntries())if(!entry.hadRecentInput)window.layoutShifts+=entry.value}).observe({type:'layout-shift',buffered:true})"})
  await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  const resize=width=>call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
  const shot=async(name,clip)=>{const {data}=await call('Page.captureScreenshot',{format:'jpeg',quality:84,captureBeyondViewport:Boolean(clip),...(clip?{clip}:{})});await writeFile(dir+'/'+name+'.jpg',Buffer.from(data,'base64'))}
  for(const [name,url] of Object.entries({hosted:config.SiteOrigin+'/s/'+id+'/',html:'http://127.0.0.1:9585/'+(phase==='after'?'fidelity':'on')+'/index.html',wordpress:root})){
    proof.outputs[name]={}
    for(const width of [1440,768,390]){
      await resize(width);await goto(url,"document.querySelector('#home-hero h1')?.textContent==='Rossi Autocarrozzeria'")
      await js("Promise.all([...document.images].map(i=>{i.loading='eager';return i.decode().catch(()=>false)})).then(()=>document.fonts.ready).then(()=>true)")
      await js("new Promise(r=>setTimeout(r,950))")
      await js("[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Rifiuta'&&b.getClientRects().length)?.click();(document.querySelector('.ab-controls button')||document.querySelector('[aria-label=\"Slide 1\"]'))?.click();scrollTo(0,0)")
      await js("new Promise(r=>setTimeout(r,750))")
      // Paint lazy/offscreen content before asking Chrome for a full-page capture.
      await js("new Promise(async done=>{for(let y=0;y<document.documentElement.scrollHeight;y+=750){scrollTo(0,y);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))}scrollTo(0,0);requestAnimationFrame(()=>requestAnimationFrame(done))})")
      proof.outputs[name][width]=await js('('+measure.toString()+')()')
      const {cssContentSize:s}=await call('Page.getLayoutMetrics')
      // Chrome may cull offscreen image tiles even in a captureBeyondViewport screenshot.
      await call('Emulation.setDeviceMetricsOverride',{width,height:Math.ceil(s.height),deviceScaleFactor:1,mobile:false})
      await js("new Promise(r=>setTimeout(r,350))")
      await shot(name+'-'+width,{x:0,y:0,width,height:Math.ceil(s.height),scale:1})
    }
  }
  if(phase==='after'){
    await resize(390)
    const key=async(key,code,virtual)=>{
      for(const type of ['keyDown','keyUp'])await call('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:virtual,text:type==='keyDown'&&key==='Enter'?'\r':''})
    }
    const enter=()=>key('Enter','Enter',13)
    const focus=sel=>js(`document.querySelector(${JSON.stringify(sel)}).focus()`)
    await focus('.wp-block-navigation__responsive-container-open');await enter()
    await wait("!!document.querySelector('.wp-block-navigation__responsive-container.is-menu-open')")
    await key('Escape','Escape',27)
    await wait("document.activeElement.matches('.wp-block-navigation__responsive-container-open')")
    await focus('.ab-controls button:nth-child(2)');await enter()
    await wait("document.querySelector('.ab-controls button:nth-child(2)').getAttribute('aria-pressed')==='true'")
    await focus('.ab-pause');await enter();await wait("document.querySelector('.ab-pause').getAttribute('aria-label').startsWith('Pausa')")
    await enter()
    await focus('.ab-faq summary');await enter();await wait("document.querySelector('.ab-faq details').open")
    await focus('.ab-more');await enter();await wait("document.activeElement===document.querySelector('.ab-photos figure:nth-child(7)') && !document.querySelector('.ab-photos [hidden]')")
    await resize(1440);await focus('.ab-service-query .ab-card-link');await enter()
    await wait("!!document.querySelector('#service-detail,main .wp-block-post-featured-image,.wp-block-post-featured-image img')")
    proof.keyboard={mobileMenuEscapeFocus:true,heroSwitchAndPause:true,details:true,galleryFocus:true,serviceLink:true}
  }
  await resize(1440);await goto(root+'/wp-login.php',"!!document.querySelector('#user_login')")
  const password=await readFile(qa+'/login.txt','utf8')
  await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(password)};document.querySelector('#loginform').requestSubmit()`)
  await wait("!!document.querySelector('#wpadminbar')")
  const fixture=JSON.parse(await readFile(qa+'/result.json'));proof.wordpress=fixture.version
  await goto(root+'/wp-admin/post.php?post='+fixture.id+'&action=edit',"window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0")
  await wait("!!document.querySelector('iframe[name=editor-canvas]')?.contentDocument?.querySelector('.ab-hero')")
  await js("document.querySelector('.components-modal__header button[aria-label=Close],.components-modal__header button[aria-label=Dismiss]')?.click()")
  proof.editor={}
  for(const width of [1440,768,390]){
    await resize(width);await js("new Promise(r=>setTimeout(r,350))")
    proof.editor[width]=await js("(()=>{const f=document.querySelector('iframe[name=editor-canvas]'),d=f.contentDocument,h=d.querySelector('.ab-hero');return {canvasWidth:f.clientWidth,heroWidth:h.offsetWidth,heroHeight:h.offsetHeight,sections:wp.data.select('core/block-editor').getBlocks().map(b=>[b.attributes.anchor,b.isValid])}})()")
    await shot('gutenberg-'+width)
  }
  if(phase==='after'){
    for(const [output,views] of Object.entries(proof.outputs)){
      for(const [width,view] of Object.entries(views)){
        assert.equal(Object.keys(view.rows).length,9)
        assert.ok(view.overflow<=0,output+' overflow at '+width)
        assert.deepEqual(view.badImages,[]);assert.deepEqual(view.resourceErrors.filter(url=>new URL(url).pathname!=='/favicon.ico'),[])
        assert.equal(view.headings.filter(([h])=>h==='H1').length,1)
        assert.equal(view.gallery.count,6)
        const ref=proof.outputs.hosted[width]
        for(const [id,row] of Object.entries(view.rows)){
          assert.deepEqual(row.box,ref.rows[id].box,output+' section '+id+' at '+width)
          assert.deepEqual(row.title.box,ref.rows[id].title.box,output+' heading '+id+' at '+width)
          assert.deepEqual(row.title.font,ref.rows[id].title.font)
          assert.equal(row.title.color,ref.rows[id].title.color)
        }
        for(const component of ['services','gallery','process'])assert.deepEqual(view[component],ref[component])
        if(output==='wordpress')assert.ok(view.images.every(i=>i.srcset&&i.w&&i.h))
      }
    }
  }
  await writeFile(dir+'/metrics.json',JSON.stringify(proof,null,2))
  console.log(phase+': captured twelve views and recorded measurements')
}
