const state=process.env.ALPHABETA_STATE || '.local'
// Run from the project root against the local stack initialized by dev.py.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {mkdir, mkdtemp, lstat, readFile, writeFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {createServer} from 'node:http'
import {createInterface} from 'node:readline'
import path from 'node:path'
import {setTimeout as delay} from 'node:timers/promises'

const config = JSON.parse(await readFile(state+'/config/gateway.json','utf8'))
const displayPath=path.join(state,'access.txt')
const privatePath=path.join(state,'config/access.txt')
const credentials=await readFile(privatePath,'utf8').catch(async error=>{
  if(error.code!=='ENOENT'||(await lstat(displayPath)).isSymbolicLink())throw error
  return readFile(displayPath,'utf8')
})
const password = credentials.match(/^Password: (.+)$/m)[1]
const output = state+'/smoke'
await mkdir(output,{recursive:true})
const profile = await mkdtemp(path.join(tmpdir(),'alphabeta-chrome-'))
const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new','--remote-debugging-pipe','--disable-background-networking','--no-first-run',
   '--no-default-browser-check','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe','pipe','pipe']})
const pending = new Map()
let sequence = 0, session, buffer = Buffer.alloc(0)
const exceptions = []
chrome.stdio[4].on('data',chunk => {
  buffer = Buffer.concat([buffer,chunk])
  for (let i; (i=buffer.indexOf(0))>=0;) {
    const msg=JSON.parse(buffer.subarray(0,i))
    buffer=buffer.subarray(i+1)
    if (msg.method==='Runtime.exceptionThrown') exceptions.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text)
    const done=pending.get(msg.id)
    if(done){pending.delete(msg.id);done(msg)}
  }
})
function call(method,params={},sessionId=session) {
  const id=++sequence
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{pending.delete(id);reject(Error(method+' timed out'))},15000)
    pending.set(id,msg=>{clearTimeout(timeout);msg.error?reject(Error(msg.error.message)):resolve(msg.result)})
    chrome.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0')
  })
}
async function js(expression) {
  const {result,exceptionDetails} = await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true})
  if(exceptionDetails) throw Error(exceptionDetails.exception?.description || exceptionDetails.text)
  return result.value
}
async function wait(expression) {
  for(let i=0;i<100;i++){if(await js(expression))return;await delay(100)}
  const state = await js('({path:location.pathname,text:document.body.innerText.slice(0,240)})')
  throw Error('Page condition failed: '+expression+' '+JSON.stringify({state, exceptions}))
}
async function goto(url,condition){
  const nav=await call('Page.navigate',{url})
  if(nav.errorText)throw Error(nav.errorText)
  if(nav.loaderId) {
    for(let i=0;i<120;i++){
      const {frameTree}=await call('Page.getFrameTree')
      if(frameTree.frame.loaderId===nav.loaderId && await js("document.readyState!=='loading'"))break
      await delay(50)
    }
  }
  await wait(condition)
}
const clickText = text => js(`[...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(text)} && b.getClientRects().length)?.click()`)
const capture = async name => writeFile(output+'/'+name+'.png',Buffer.from((await call('Page.captureScreenshot',{format:'png'})).data,'base64'))
const desktop={width:1440,height:900,deviceScaleFactor:1,mobile:false}
const mobile={width:390,height:844,deviceScaleFactor:1,mobile:true}
const designMetrics = () => js(`({
  heroHeight:document.querySelector('section[aria-label=Hero]').offsetHeight,
  headerHeight:document.querySelector('header').offsetHeight,
  headlineSize:getComputedStyle(document.querySelector('main h1')).fontSize,
  headlineColor:getComputedStyle(document.querySelector('main h1')).color,
  headline:document.querySelector('main h1').innerText,
  homeSections:[...document.querySelectorAll('main > section')].map(el=>el.getAttribute('aria-label') || el.getAttribute('aria-labelledby')),
  slides:[...document.querySelectorAll('section[aria-label=Hero] [style*=background-image]')].map(el=>el.style.backgroundImage.split('/').pop())
})`)
async function compareSource(directory,expected) {
  // Expose only the explicitly supplied, built reference assets on a temporary loopback port.
  const server=createServer(async(req,res)=>{
    const match=/^\/alpha\/(index\.html|assets\/[\w.-]+)$/.exec(req.url)
    if(!match){res.writeHead(404).end();return}
    const file=match[1]
    const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.jpg':'image/jpeg','.svg':'image/svg+xml'}
    try{const bytes=await readFile(path.join(directory,file));res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'}).end(bytes)}
    catch{res.writeHead(404).end()}
  })
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve))
  try {
    await goto('http://127.0.0.1:'+server.address().port+'/alpha/index.html',"!!document.querySelector('section[aria-label=Hero]')")
    assert.deepEqual(await designMetrics(),expected)
  } finally {server.closeAllConnections();server.close()}
}
async function smoke() {
  const {product}=await call('Browser.getVersion')
  const {targetId}=await call('Target.createTarget',{url:'about:blank'})
  session=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId
  await call('Runtime.enable');await call('Page.enable')
  await call('Emulation.setDeviceMetricsOverride',desktop)
  const origin=config.AppOrigin
  if(process.argv[2]==='--homepage-review'){
    const directory=path.resolve(process.argv[3])
    for(const width of [1440,768,390]){
      await call('Emulation.setDeviceMetricsOverride',{...desktop,width})
      await goto('file://'+directory+'/index.html',"!!document.querySelector('.ws-footer')")
      await wait("document.readyState==='complete'")
      await js("document.querySelector('[data-choice=rejected]')?.click();document.fonts.ready")
      await js("Promise.all([...document.images].filter(i=>i.closest('section,footer')).map(i=>{i.loading='eager';return i.decode()})).then(()=>true)")
      const dims=await js("({width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight})")
      assert.ok(dims.width<=width,'Horizontal overflow at '+width)
      const clip={x:0,y:0,...dims,scale:1}
      await writeFile(path.join(directory,'homepage-'+width+'.png'),Buffer.from((await call('Page.captureScreenshot',{clip,captureBeyondViewport:true})).data,'base64'))
      if(await js("!!document.querySelector('[data-editorial-home]')")){
        const bounds=await js(`(()=>{
          const hero=document.querySelector('[data-inspection-hero]'), slide=hero.querySelector('[data-part=slide]'),services=document.querySelector('#home-services>div')
          return {cover:slide.offsetHeight/hero.offsetHeight,content:services.getBoundingClientRect().width,
            images:[...document.querySelectorAll('main img,footer img')].map(img=>img.currentSrc).filter(Boolean)}
        })()`)
        assert.ok(bounds.cover>=.99,'Hero photo must fill its section')
        if(width===1440)assert.ok(Math.abs(bounds.content-1280)<1,'1280px content column')
        assert.equal(new Set(bounds.images).size,bounds.images.length,'Repeated homepage photograph')
        const measures=await js(`(()=>{
          const [first,second]=[...document.querySelectorAll('#home-services [data-item-id]')].map(el=>el.getBoundingClientRect())
          const section=document.querySelector('.ab-benefit-band'),art=section.querySelector('.ab-benefit-backdrop')
          const steps=document.querySelector('.ws-process li')
          return {tileGap:second.left-first.right,bleed:art.getBoundingClientRect().left-section.getBoundingClientRect().left,
            delay:parseFloat(getComputedStyle(steps.nextElementSibling,'::after').animationDelay),size:steps.querySelector('img').getBoundingClientRect().width,
            photos:getComputedStyle(section).backgroundColor,paper:getComputedStyle(document.querySelector('.ws-gallery')).backgroundColor}
        })()`)
        assert.ok(Math.abs(measures.tileGap)<=1&&Math.abs(measures.bleed)<=1)
        assert.ok(measures.size>=80&&measures.delay===.65)
        assert.notEqual(measures.photos,measures.paper)
        await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
        assert.equal(await js("getComputedStyle(document.querySelector('.ws-process li'),'::after').animationName"),'none')
        await call('Emulation.setEmulatedMedia',{features:[]})
        await js("document.querySelector('.ws-concerns summary').click(); document.querySelector('[data-section=faq] button').click(); document.querySelector('[data-expand-gallery]').click()")
        assert.ok(await js("document.querySelector('.ws-concerns details').open && document.querySelector('[data-section=faq] button').getAttribute('aria-expanded')==='true' && !document.querySelector('.ws-mosaic figure[hidden]')"))
        await js("document.querySelector('.ws-footer a[href^=\"#\"]').click()")
        assert.equal(await js("location.hash"),'#home-area')
        assert.ok(await js("!!document.querySelector('.ws-pulse-map .leaflet-container, .ws-pulse-map.leaflet-container')"))
      }
    }
    assert.deepEqual(exceptions,[])
    console.log(product+' full homepage at 1440, 768 and 390 pixels: '+directory);return
  }
  if(process.argv[2]==='--marketing'){
    const brief='Build a website for Garage Aurora in Torino offering brakes and diagnostics.'
    await goto(config.SiteOrigin,"!!document.querySelector('#brief')")
    await capture('marketing-home-desktop')
    await call('Emulation.setDeviceMetricsOverride',mobile)
    assert.equal(await js("document.documentElement.scrollWidth<=innerWidth"),true)
    await capture('marketing-home-mobile')
    for(const route of ['credits','terms','privacy','cookies','accessibility','sitemap']){
      await goto(config.SiteOrigin+'/'+route,"!!document.querySelector('article h1')")
      if(['terms','privacy','cookies','accessibility'].includes(route))assert.equal(await js("document.querySelector('article a[href^=mailto]').getAttribute('href')"),'mailto:tamar.esme@gmail.com')
      if(route==='credits')assert.match(await js("document.querySelector('pre').textContent"),/Copyright \(c\) 2020 Phosphor/)
    }
    assert.deepEqual(await js("Promise.all(['/missing-page','/sitemap.xml','/platform-sitemap.xml'].map(p=>fetch(p).then(r=>r.status)))"),[404,200,200])
    await goto(config.SiteOrigin,"!!document.querySelector('#brief')")
    await js("document.querySelector('#brief').value="+JSON.stringify(brief)+";document.forms[0].requestSubmit()")
    await wait("!!document.querySelector('form.login')")
    await js("document.querySelector('[name=user]').value='owner';document.querySelector('[name=password]').value="+JSON.stringify(password)+";document.forms[0].requestSubmit()")
    await wait("document.querySelector('#create textarea')?.value==="+JSON.stringify(brief))
    await js("document.querySelector('#create').requestSubmit()")
    await wait("location.pathname.startsWith('/editor/') && !!document.querySelector('#tree [data-section]')")
    assert.match(await js('saved.name'),/Garage Aurora/)
    console.log(product+' verified marketing, legal pages, sitemap, 404, login handoff and generation into an unpublished Builder.')
    return
  }
  if(process.argv[2]==='--dev-builder'){
    await goto(origin,"!!document.querySelector('form.login')")
    assert.equal(await js("fetch('/api/projects').then(r=>r.status)"),401)
    const py="import dev; dev.open_builder(lambda url: print(url,flush=True))"
    const launch=spawn('python3',['-B','-c',py],{cwd:'scripts',env:{...process.env,ALPHABETA_STATE:path.resolve(state)},stdio:['ignore','pipe','inherit']})
    const exitCode=new Promise(resolve=>launch.once('exit',resolve))
    try {
      const lines=createInterface({input:launch.stdout})
      const first=await lines[Symbol.asyncIterator]().next()
      assert.ok(!first.done && first.value.startsWith('http://app.alphabeta.localhost:'))
      const ready="!!document.querySelector('#canvas')?.contentDocument?.querySelector('[data-section=hero]')"
      await goto(first.value,ready)
      assert.equal(await exitCode,0)
      const editorPath=await js('location.pathname')
      assert.equal(editorPath,'/editor/'+(process.env.ALPHABETA_PROJECT||'0020ce03d72bcd7f244e22680d4722812a944c8f98c052de'))
      await goto(origin,ready)
      assert.equal(await js('location.pathname'),editorPath)
      const banner='[role=dialog][aria-label="Informativa cookie"]'
      await wait("!!frame.contentDocument.querySelector("+JSON.stringify(banner)+")")
      assert.equal(await js("frame.contentDocument.querySelector("+JSON.stringify(banner)+").getClientRects().length"),0)
      await js("select('home-hero',true);if(document.documentElement.dataset.appearance==='dark')document.querySelector('button.night').click();document.querySelector('.compare-looks').click()")
      await wait("Array.from(document.querySelectorAll('#lookCompare img')).every(i=>i.naturalWidth>0)")
      await capture('chiavari-approved-hero-compare')
      await js("document.querySelector('#lookCompare').close()")
      await js("document.querySelector('a.brand').click()")
      await wait("location.hash==='#workspace' && !!document.querySelector('#projects li[data-published]')")
      await goto(origin+editorPath.replace('/editor/','/preview/')+'/',"!!document.querySelector("+JSON.stringify(banner)+")?.getClientRects().length")
      console.log(product+' verified fresh Builder entry, populated Hero, home shortcut, dashboard link and anonymous rejection.')
    } finally { if(launch.exitCode===null)launch.kill() }
    return
  }
  await goto(origin,'!!document.querySelector("input[name=password]")')
  const verifyBrand=async()=>{
    for(const viewport of [mobile,desktop]){
      await call('Emulation.setDeviceMetricsOverride',viewport)
      const mark=await js("(()=>{const m=document.querySelector('header .brand .greek-mark');return m&&[m.textContent,getComputedStyle(m).backgroundImage.startsWith('linear-gradient'),m.getBoundingClientRect().width>0,m.closest('a').getAttribute('aria-label')]})()")
      assert.deepEqual(mark,['αβ',true,true,'AlphaBeta projects'])
    }
  }
  if(process.argv[2]==='--login')await verifyBrand()
  const milestone=process.argv[2]==='--quality'
  if(milestone){
    await goto(origin+'/login',"!!document.querySelector('form.login')")
    await js("document.querySelector('[name=user]').value='owner';document.querySelector('[name=password]').value='incorrect-test-password';document.forms[0].requestSubmit()")
    await wait("!!document.querySelector('#login-error:not([hidden])')")
  }
  const shellPhase=process.argv[2]==='--shell'?process.env.APP_PHASE:''
  if(shellPhase)await capture(shellPhase+'-login')
  assert.equal(await js("fetch('/api/projects').then(r=>r.status)"),401)
  await js(`document.querySelector('[name=user]').value='owner';document.querySelector('[name=password]').value=${JSON.stringify(password)};document.forms[0].requestSubmit()`)
  await wait('!!document.querySelector("#projects li")')
  if(process.argv[2]==='--login'){
    await verifyBrand()
    assert.equal(await js("fetch('/api/projects').then(r=>r.status)"),200)
    console.log(product+' signed in as owner at '+origin)
  }else if(['--workshop-sections','--contact-offer','--closing-layouts','--editorial-draft','--section-media','--brand-controls'].includes(process.argv[2])){
    const contactOffer=process.argv[2]==='--contact-offer'
    const active=process.env.CHIAVARI_PROJECT
    const mediaQA=process.argv[2]==='--section-media'
    const brandQA=process.argv[2]==='--brand-controls'
    if(mediaQA||brandQA)assert.ok(!active,'Use a dedicated settings test project')
    const key=brandQA?'brand-controls-qa-v1':mediaQA?'section-media-qa-v1':'workshop-layouts-qa-v1'
    const id=active||await js(`fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Chiavari workshop layouts QA',recipe:'auto/repair/chiavari-builder@1',requestId:${JSON.stringify(key)}})}).then(r=>r.json()).then(p=>p.projectId)`)
    assert.match(id,/^[a-f0-9]{48}$/)
    const url=origin+'/editor/'+id,ready="!!document.querySelector('#canvas')?.contentDocument?.querySelector('#home-services')"
    const defaults={gallery:'workshop-mosaic',process:'photo-steps',proof:'trust-facts',reviews:'review-cards',concerns:'concern-list',quote:'quote-photo'}
    await goto(url,ready)
    assert.equal(await js('saved.publishedRevision||0'),0)
    const setLayout=async(section,mode)=>{
      await js("select("+JSON.stringify(section==='footer'?'site-footer':'home-'+section)+",true)")
      if(await js('block().layout.mode')===mode)return
      await js("$('changeLayout').click();$('choices').querySelector('[data-choice="+mode+"]').click()")
      await wait("!$('applyChoice').disabled")
      await js("$('applyChoice').click();queue.then(()=>true)")
      assert.equal(await js('block().layout.mode'),mode)
    }

    const save=async()=>{
      if(await js('dirty()')){await js("$('save').click();queue.then(()=>true)");await wait('!dirty()')}
      await goto(url,ready)
    }
    const exportDraft=async(prefix)=>{
      const dir=await mkdtemp(path.join(path.resolve(output),prefix))
      const zip=await js("fetch(endpoint+'/export/html?source=saved-draft').then(async r=>{if(!r.ok)throw Error(await r.text());return new Promise(async done=>{const f=new FileReader();f.onload=()=>done(f.result.split(',')[1]);f.readAsDataURL(await r.blob())})})")
      await writeFile(dir+'/site.zip',Buffer.from(zip,'base64'))
      const unzip=spawn('unzip',['-q',dir+'/site.zip','-d',dir])
      assert.equal(await new Promise(r=>unzip.once('exit',r)),0)
      return dir
    }
    if(brandQA){
      if(await js('saved.revision>1'))await js('stage([],1).then(()=>true)')
      const choose=(key,value)=>js(`(()=>{const r=document.querySelector('input[name="${key}"][value="${value}"]');r.closest('details').open=true;r.click();return queue.then(()=>true)})()`)
      const colorAt=(root,selector)=>`getComputedStyle(${root}.querySelector('${selector}')).backgroundColor`
      const shapes={square:'0px',soft:'8px',round:'999px'}
      const controls='.ab-book-visit,.cd-primary,.ws-directions a,.ws-offer-actions a,.ws-booking-actions a,.ws-footer-facts li,.ws-social>*,button'
      const radii=root=>`[...${root}.querySelectorAll('${controls}')].map(el=>getComputedStyle(el).borderTopLeftRadius)`
      await js("$('designTab').click()")
      for(const [shape,radius] of Object.entries(shapes)){
        await choose('buttonShape',shape)
        await wait(`frame.contentDocument.querySelector('.cd-buttonShape-${shape}') && ${radii('frame.contentDocument')}.every(v=>v==='${radius}')`)
      }
      for(const [placement,selector] of [['partner-logos','.ab-partner-logos'],['footer','.ws-footer'],['final-cta','.ws-booking']]){
        await choose('brandBand',placement)
        await wait(`frame.contentDocument.querySelector('.cd-brand-band ${selector}') && ${colorAt('frame.contentDocument',selector)}==='rgb(47, 89, 237)'`)
      }
      await js("select('home-promotion',true)")
      const tones={red:'rgb(180, 35, 54)',orange:'rgb(255, 154, 64)',black:'rgb(21, 23, 27)',brand:'rgb(47, 89, 237)'}
      for(const [tone,rgb] of Object.entries(tones)){
        for(const [key,selector] of [['discountTone','.ws-discount'],['offerTone','.ws-offer']]){
          await choose(key,tone)
          await wait(colorAt('frame.contentDocument',selector)+"==="+JSON.stringify(rgb))
        }
      }
      await choose('saleGraphic','tag')
      await choose('discountTone','orange')
      await choose('offerTone','black')
      await js("$('designTab').click(); const accent=document.querySelector('#theme [data-field=color-accent]');accent.value='#f5df92';accent.dispatchEvent(new Event('change'));queue.then(()=>true)")
      await save()
      const dir=await exportDraft('button-shapes-')
      await goto('file://'+dir+'/index.html',"!!document.querySelector('.ws-discount')")
      assert.ok(await js(radii('document')+".every(v=>v==='999px')"))
      for(const selector of ['[data-choice=rejected]','[data-choice=accepted]','.ws-footer-facts li','.ws-social>span'])assert.ok(await js(`!!document.querySelector('${selector}')`))
      assert.equal(await js(colorAt('document','.ws-discount.with-tag')),tones.orange)
      assert.equal(await js(colorAt('document','.ws-offer')),tones.black)
      assert.equal(await js(colorAt('document','.ws-booking')),'rgb(245, 223, 146)')
      for(const selector of ['.ws-booking h2','.ws-booking-actions a','.ws-offer-actions a']){
        assert.ok(await js(`(()=>{const ctx=document.createElement('canvas').getContext('2d');ctx.fillStyle=getComputedStyle(document.querySelector('${selector}')).color;ctx.fillRect(0,0,1,1);return ctx.getImageData(0,0,1,1).data[0]<10})()`),selector+' must use dark lettering on a pale brand')
      }
      await goto('file://'+dir+'/estimate.html',"!!document.querySelector('main')")
      assert.ok(await js(radii('document')+".every(v=>v==='999px')"))
      assert.deepEqual(exceptions,[]);console.log(product+' verified global shapes, brand section placement, all four promotion colors and offline export: '+dir);return
    }
    if(mediaQA){
      if(await js('saved.revision>1'))await js('stage([],1).then(()=>true)')
      const pick=async(label,value)=>{
        await js(`(()=>{const s=document.querySelector('[data-field="${label}"]');s.value='${value}';s.dispatchEvent(new Event('change'));return queue.then(()=>true)})()`)
      }
      const selectSection=id=>js(`select('home-${id}',true)`)
      await selectSection('partner-logos')
      for(const format of ['svg','webp']){
        await clickText('Add partner logo')
        const count=await js('block().media.length')
        await js(`(async()=>{const c=document.createElement('canvas');c.width=80;c.height=40;const ctx=c.getContext('2d');ctx.fillStyle='#167';ctx.fillRect(5,5,50,25)
          const blob='${format}'==='svg'?new Blob(['<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><circle cx="35" cy="18" r="14" fill="#467"/></svg>'],{type:'image/svg+xml'}):await new Promise(done=>c.toBlob(done,'image/webp'))
          const dt=new DataTransfer();dt.items.add(new File([blob],'logo.${format}',{type:blob.type}));$('logoFile').files=dt.files;$('logoFile').dispatchEvent(new Event('change'))})()`)
        await wait("!$('logoUse').disabled||!$('logoMessage').textContent.includes('Preparing')")
        assert.equal(await js("$('logoUse').disabled"),false,await js("$('logoMessage').textContent"))
        await js("$('logoUse').click();queue.then(()=>true)")
        await wait('block().media.length==='+String(count+1))
      }
      for(const [id,shape] of [['benefit','soft'],['gallery','round']]){
        await selectSection(id)
        await pick('Media corners',shape)
        await wait(`block().content.mediaCorners==='${shape}'`)
        const expression="document.querySelector('#inspector input[accept=\"video/mp4,video/webm\"]')"
        const {result}=await call('Runtime.evaluate',{expression})
        await call('DOM.setFileInputFiles',{objectId:result.objectId,files:[path.resolve(state,'phase-one-video.mp4')]})
        await wait(id==='benefit'?'!!block().content.sectionVideo':"block().media.at(-1).kind==='video'")
      }
      await js("$('designTab').click()")
      await pick('Website appearance','dark');await wait("draft.theme['ab-website-theme']==='dark'")
      await save()
      await wait("!!frame.contentDocument.querySelector('.ab-benefit-band video')")
      const dir=await exportDraft('section-media-')
      await goto('file://'+dir+'/index.html',"!!document.querySelector('.ws-concerns')")
      assert.equal(await js("document.querySelectorAll('.ws-concerns summary:first-of-type svg').length"),await js("document.querySelectorAll('.ws-concerns summary').length"))
      assert.equal(await js("getComputedStyle(document.querySelector('.ab-benefit-backdrop')).borderRadius"),'12px')
      assert.ok(await js("parseFloat(getComputedStyle(document.querySelector('.ws-mosaic figure')).borderRadius)>=24"))
      assert.ok(await js("document.documentElement.classList.contains('ab-site-dark')"))
      await js("document.querySelector('[data-expand-gallery]').click()")
      await wait("[...document.querySelectorAll('.ab-benefit-band video,.ws-mosaic video')].length>=2")
      await js("Promise.all([...document.querySelectorAll('.ab-benefit-band video,.ws-mosaic video')].map(async v=>{v.muted=true;await v.play();v.pause()})).then(()=>true)")
      assert.ok(await js("document.querySelectorAll('.ab-logos img').length>=2"))
      assert.deepEqual(exceptions,[]);console.log(product+' verified local logo and video uploads, playback, corners, dark appearance and save/reload: '+dir);return
    }
    if(process.argv[2]==='--editorial-draft'){
      if(!await js('draft.data.editorialHomepage===1')){
        await js("change({operation:'apply-editorial-homepage'}).then(()=>true)")
        assert.ok(await js('draft.data.editorialHomepage===1'),await js('status.textContent'))
        await save()
      }
      await wait("!!frame.contentDocument.querySelector('[data-editorial-home] .ws-booking')")
      const sections=await js("draft.pages.find(p=>p.slug==='home').sections.filter(b=>!b.hidden).map(b=>b.id)")
      for(const id of sections){
        await js(`select(${JSON.stringify(id)},true)`)
        assert.equal(await js("frame.contentDocument.querySelector('[data-selected-section]')?.dataset.abSection"),id)
      }
      await setLayout('booking','booking-angle')
      await wait("!!frame.contentDocument.querySelector('.booking-angle')")
      await goto(url,ready)
      assert.equal(await js('dirty()'),false)
      const dir=await exportDraft('editorial-')
      assert.deepEqual(exceptions,[])
      console.log(product+' '+url+' revision '+await js('saved.revision')+' '+dir);return
    }
    if(process.argv[2]==='--closing-layouts'){
      const editorial=await js('draft.data.editorialHomepage===1')
      const inset=active&&!editorial?'booking-angle':'booking-inset',footer=active?'footer-midnight':'footer-white'
      if(!active){
        await setLayout('booking','booking-angle');await setLayout('footer','footer-midnight')
        await setLayout('booking',inset);await setLayout('footer',footer)
        await js("(()=>{const input=document.querySelector('#inspector [data-field=footerHighlights]');input.value='Diagnosi · Freni · Gomme';input.dispatchEvent(new Event('change'));return queue.then(()=>true)})()")
        await wait("frame.contentDocument.querySelector('.ws-footer-facts')?.textContent.includes('Freni')")
      }
      const networks=['facebook','instagram','youtube']
      const visibleIcons=root=>js(`[...${root}.querySelectorAll('.ws-social svg')].filter(svg=>svg.getBoundingClientRect().width>0).length`)
      const focusProfile=async key=>{
        await js(`frame.contentDocument.querySelector('[data-edit-profile=${key}]').click()`)
        await wait(`document.activeElement.dataset.field==='${key}'&&document.activeElement.checkVisibility()`)
      }
      const enterURL=async value=>{
        await js(`(()=>{const input=document.activeElement;input.value=${JSON.stringify(value)};input.dispatchEvent(new Event('change'));return queue.then(()=>true)})()`)
      }
      for(const key of networks){
        await focusProfile(key)
        if(!active){
          await enterURL('')
          await wait(`!!frame.contentDocument.querySelector('[data-edit-profile=${key}]')?.parentElement.querySelector('[role=img]')`)
          await focusProfile(key)
          await enterURL('https://www.'+key+'.com/alphabeta_layout_fixture')
          await wait(`!!frame.contentDocument.querySelector('.ws-social a[href="https://www.${key}.com/alphabeta_layout_fixture"]')`)
        }
      }
      if(active)assert.equal(await js('dirty()'),false)
      else await save()
      await wait("!!frame.contentDocument.querySelector('."+footer+"')&&!!frame.contentDocument.querySelector('."+inset+"')")
      assert.equal(await visibleIcons('frame.contentDocument'),3)
      await focusProfile('instagram')
      await capture('footer-social-editor-'+footer)
      await js("$('expand').click()")
      assert.equal(await visibleIcons('frame.contentDocument'),3)
      assert.equal(await js("[...frame.contentDocument.querySelectorAll('[data-edit-profile]')].some(b=>b.checkVisibility())"),false)
      const expectedLinks=active?[]:networks.map(key=>'https://www.'+key+'.com/alphabeta_layout_fixture')
      const profileLinks=root=>js(`[...${root}.querySelectorAll('.ws-social a')].map(a=>a.href)`)
      assert.deepEqual(await profileLinks('frame.contentDocument'),expectedLinks)
      const revision=await js('saved.revision'),dir=await exportDraft('closing-')
      await call('Network.enable');await call('Network.setBlockedURLs',{urls:['https://*','http://*']})
      const home='file://'+dir+'/index.html'
      await goto(home,"!!document.querySelector('."+footer+"')")
      await js("document.querySelector('[data-choice=rejected]')?.click();document.fonts.ready.then(()=>true)")
      assert.equal(await js("document.querySelectorAll('.ws-footer a[aria-label=Instagram]').length"),active?0:1)
      for(const w of [1440,768,390]){
        await call('Emulation.setDeviceMetricsOverride',{width:w,height:900,deviceScaleFactor:1,mobile:false})
        await js("new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")
        assert.equal(await visibleIcons('document'),3)
        assert.deepEqual(await profileLinks('document'),expectedLinks)
        assert.equal(await js("document.querySelectorAll('[data-edit-profile]').length"),0)
        for(const cls of [inset,footer]){
          await js("Promise.all([...document.querySelectorAll('."+cls+" img')].map(i=>{i.loading='eager';return i.decode()})).then(()=>true)")
          const clip=await js("(()=>{const s=document.querySelector('."+cls+"'),r=s.getBoundingClientRect();if(s.scrollWidth>s.clientWidth+1)throw Error('Section overflows');return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}})()")
          await writeFile(dir+'/'+cls+'-'+w+'.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true})).data,'base64'))
        }
      }
      const serviceSelector=editorial?'.ws-footer a[href$="services.html"]':'.ws-booking-actions a:last-child'
      for(const [selector,file] of [['.ws-booking-actions a:first-child','estimate.html'],[serviceSelector,'services.html'],['.ws-footer a[href$="#privacy"]','legal.html#privacy'],['.ws-footer a[href$="#cookies"]','legal.html#cookies']]){
        await goto(home,"!!document.querySelector('.ws-booking-actions')")
        await js("document.querySelector("+JSON.stringify(selector)+").click()")
        await wait("location.href.endsWith("+JSON.stringify(file)+")&&!!document.querySelector('."+footer+"')")
        assert.equal(await visibleIcons('document'),3)
        assert.deepEqual(await profileLinks('document'),expectedLinks)
        if(file.includes('#'))assert.ok(await js("!!document.querySelector(location.hash)"))
      }
      assert.deepEqual(exceptions,[]);console.log(product+' '+url+' revision '+revision+' '+dir);return
    }
    if(contactOffer){
      await setLayout('area','pulse-contact')
      await setLayout('promotion','offer-dark')
      await wait("frame.contentDocument.querySelector('.ws-pulse-map')?.dataset.layer==='pulse'")
      const editField=async(key,value)=>{
        await js("(()=>{const i=document.querySelector('#inspector [data-field="+JSON.stringify(key)+"]');i.value="+JSON.stringify(value)+";i.dispatchEvent(new Event('change'));return queue.then(()=>true)})()")
      }
      if(!active){
        await setLayout('promotion','offer-light')
        for(const variant of ['percent','hidden','tag']){
          await js("document.querySelector('[name=saleGraphic][value="+variant+"]').click();queue.then(()=>true)")
          await wait(variant==='hidden'?"!frame.contentDocument.querySelector('.ws-discount')":"!!frame.contentDocument.querySelector('.ws-discount."+(variant==='tag'?'with-tag':'plain-percent')+"')")
        }
        await editField('discount','35')
        await wait("frame.contentDocument.querySelector('.ws-discount strong')?.textContent==='−35%'")
      }
      await save()
      await wait("frame.contentDocument.querySelector('.ws-pulse-map')?.dataset.layer==='pulse'")
      const revision=await js('saved.revision'),expected=active?'−20%':'−35%'
      assert.equal(await js("frame.contentDocument.querySelector('.ws-discount strong').textContent"),expected)
      const zip=await js("fetch(endpoint+'/export/html?source=saved-draft').then(async r=>{if(!r.ok)throw Error(await r.text());return new Promise(async done=>{const f=new FileReader();f.onload=()=>done(f.result.split(',')[1]);f.readAsDataURL(await r.blob())})})")
      const dir=await mkdtemp(path.join(path.resolve(output),'contact-offer-'))
      await writeFile(dir+'/site.zip',Buffer.from(zip,'base64'))
      const unzip=spawn('unzip',['-q',dir+'/site.zip','-d',dir]);assert.equal(await new Promise(r=>unzip.once('exit',r)),0)
      await call('Network.enable');await call('Network.setBlockedURLs',{urls:['http://*','https://*']})
      await goto('file://'+dir+'/index.html',"document.querySelector('.ws-pulse-map')?.dataset.layer==='pulse'")
      await js("document.querySelector('[data-choice=rejected]')?.click();document.fonts.ready.then(()=>true)")
      assert.ok(await js("document.querySelectorAll('.ws-pulse-map .leaflet-overlay-pane path').length>60"))
      assert.deepEqual(await js("[...document.querySelectorAll('.ws-town-label')].map(x=>x.textContent).sort()"),['Chiavari','Lavagna','Sestri Levante'])
      assert.equal(await js("document.querySelector('.ws-discount strong').textContent"),expected)
      const pins=await js("[...document.querySelectorAll('.ws-directions a')].map(a=>a.href)")
      assert.ok(pins.every(url=>url.includes('44.3174')&&url.includes('9.3236')))
      for(const w of [1440,768,390]){
        await call('Emulation.setDeviceMetricsOverride',{width:w,height:900,mobile:false,deviceScaleFactor:1})
        await js("new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))")
        assert.ok(await js("document.querySelector('.ws-pulse-map').clientHeight>=240"))
        assert.ok(await js("(()=>{const m=document.querySelector('.ws-pulse-map').getBoundingClientRect(),p=document.querySelector('.ws-pulse-map .leaflet-marker-icon').getBoundingClientRect();return p.x>=m.x&&p.right<=m.right&&p.y>=m.y&&p.bottom<=m.bottom})()"))
        for(const cls of ['ws-contact','ws-offer']){
          const clip=await js("(()=>{const s=document.querySelector('."+cls+"'),r=s.getBoundingClientRect();return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1}})()")
          assert.equal(Math.round(clip.width),await js("document.documentElement.clientWidth"));assert.equal(Math.round(clip.x),0)
          if(w===1440){console.log(cls,clip.height);assert.ok(cls==='ws-contact'?clip.height>=500&&clip.height<=550:clip.height>=390&&clip.height<=410)}
          await js("Promise.all([...document.querySelectorAll('."+cls+" img')].map(i=>{i.loading='eager';return i.decode()})).then(()=>true)")
          await writeFile(dir+'/'+cls+'-'+w+'.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true})).data,'base64'))
        }
      }
      const pane=".ws-pulse-map .leaflet-overlay-pane svg"
      const before=await js("document.querySelector('"+pane+"').getAttribute('viewBox')")
      await js("document.querySelector('.ws-pulse-map .leaflet-control-zoom-in').click()")
      await wait("document.querySelector('"+pane+"').getAttribute('viewBox')!=="+JSON.stringify(before))
      assert.deepEqual(await js("[...document.querySelectorAll('.ws-offer-actions a')].map(a=>a.getAttribute('href'))"),['./estimate.html','./services.html'])
      assert.deepEqual(exceptions,[]);console.log(product+' '+url+' revision '+revision+' '+dir);return
    }
    for(const [section,mode] of Object.entries(defaults))await setLayout(section,mode)
    if(!active){
      await setLayout('gallery','two-column');await setLayout('gallery','workshop-mosaic')
      await setLayout('proof','trust-photo')
      await js("document.querySelector('#inspector .photo-choices button:not([aria-pressed=true])').click();queue.then(()=>true)")
      await wait("frame.contentDocument.querySelector('#home-proof img')?.src===new URL(photos[block().media[0].asset],frame.contentDocument.baseURI).href")
      await setLayout('reviews','review-quotes')
      await js("select('home-process',true)")
      if(await js('block().items.length')===3)await js("[...document.querySelectorAll('#inspector button')].find(b=>b.textContent==='Add step').click();queue.then(()=>true)")
      await wait("frame.contentDocument.querySelectorAll('.ws-process li').length===4")
      assert.ok(await js("[...document.querySelectorAll('#inspector button')].find(b=>b.textContent==='Add step').disabled"))
      for(const shape of ['square','rounded','soft','circle']){
        await js("document.querySelector('input[name=stepShape][value="+shape+"]').click();queue.then(()=>true)")
        await wait("!!frame.contentDocument.querySelector('.ws-process [data-shape="+shape+"]')")
      }
      await js("select('home-concerns',true);document.querySelector('input[name=concernIcon][value=hidden]').click();queue.then(()=>true)")
      await wait("frame.contentDocument.querySelectorAll('.ws-concerns summary svg:not(.ws-toggle)').length===0")
      await js("document.querySelector('input[name=concernIcon][value=visible]').click();queue.then(()=>true)")
      if(await js('block().items.length')===3)await js("[...document.querySelectorAll('#inspector button')].find(b=>b.textContent==='Add question').click();queue.then(()=>true)")
      await wait("frame.contentDocument.querySelectorAll('.ws-concerns details').length===4")
    }
    await save()
    if(!active)await wait("!!frame.contentDocument.querySelector('.ws-trust-photo img')&&!!frame.contentDocument.querySelector('.ws-quotes')")
    const rev=await js('saved.revision')
    const bytes=await js("fetch(endpoint+'/export/html?source=saved-draft').then(async r=>{if(!r.ok)throw Error(await r.text());const blob=await r.blob();return new Promise(done=>{const f=new FileReader();f.onload=()=>done(f.result.split(',')[1]);f.readAsDataURL(blob)})})")
    const dest=await mkdtemp(path.join(path.resolve(output),'workshop-')),zip=dest+'/website.zip'
    await writeFile(zip,Buffer.from(bytes,'base64'))
    const extract=spawn('unzip',['-q',zip,'-d',dest]);assert.equal(await new Promise(r=>extract.once('exit',r)),0)
    await goto('file://'+dest+'/index.html',"!!document.querySelector('.ws-process')")
    await js("document.querySelector('[data-choice=rejected]')?.click();document.fonts.ready.then(()=>true)")
    for(const width of [1440,768,390]){
      await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false})
      for(const section of Object.keys(defaults)){
        const sel='#home-'+section
        const info=await js("(()=>{const s=document.querySelector("+JSON.stringify(sel)+"),r=s.getBoundingClientRect();return {x:scrollX+r.x,y:scrollY+r.y,width:r.width,height:r.height,scale:1,overflow:s.scrollWidth-s.clientWidth}})()")
        const {overflow,...clip}=info;assert.ok(overflow<2,section+' overflows at '+width+' by '+overflow)
        if(width===1440&&['process','reviews','concerns'].includes(section)){console.log(section+' '+clip.height+'px');assert.ok(clip.height>=295&&clip.height<=350,section)}
        await js("Promise.all([...document.querySelectorAll('"+sel+" img')].map(i=>{i.loading='eager';return i.decode()})).then(()=>true)")
        await writeFile(dest+'/'+section+'-'+width+'.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true})).data,'base64'))
      }
    }
    await js("document.querySelector('.ws-reviews .ab-rail-controls button:last-child').click()")
    await wait("document.querySelector('.ws-review-track').scrollLeft>10")
    await js("document.querySelector('.ws-concerns summary').click();document.querySelector('.ws-gallery [data-expand-gallery]').click()")
    assert.ok(await js("document.querySelector('.ws-concerns details').open&&!document.querySelector('.ws-gallery figure[hidden]')"))
    assert.equal(await js("getComputedStyle(document.querySelector('.ws-process li'),'::after').animationName"),'ws-advance-down')
    await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
    assert.equal(await js("getComputedStyle(document.querySelector('.ws-process li'),'::after').animationName"),'none')
    for(const destPage of ['estimate','services']){
      await js("document.querySelector('.ws-actions a[href*=\""+destPage+"\"]').click()")
      await wait("location.pathname.endsWith('/"+destPage+".html')&&!!document.querySelector('main')")
      await goto('file://'+dest+'/index.html',"!!document.querySelector('.ws-actions')")
    }
    assert.deepEqual(exceptions,[])
    console.log(product+' verified '+url+' revision '+rev+'; evidence '+dest)
  }else if(['--service-cards','--angled-services'].includes(process.argv[2])){
    const angled=process.argv[2]==='--angled-services',mode=angled?'angled-photo':'service-cards'
    const request={name:angled?'Angled Services preview':'Chiavari service cards preview',recipe:'auto/repair/chiavari-builder@1',requestId:angled?'angled-services-qa-v1':'chiavari-service-cards-qa-v1'}
    const id=await js("fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify("+JSON.stringify(request)+")}).then(r=>r.json()).then(p=>p.projectId)")
    assert.match(id,/^[a-f0-9]{48}$/)
    const url=origin+'/editor/'+id, ready="!!document.querySelector('#canvas')?.contentDocument?.querySelector('#home-services')"
    const service="frame.contentDocument.querySelector('#home-services')"
    await goto(url,ready)
    await js("select('home-services',true)")
    const layout=async mode=>{
      if(await js(service+'.dataset.layout')===mode)return
      await js("$('changeLayout').click();$('choices').querySelector('[data-choice="+mode+"]').click()")
      await wait("!$('applyChoice').disabled && !!$('sampleFrame').contentDocument?.querySelector('[data-layout="+mode+"]')")
      await js("$('applyChoice').click();queue.then(()=>true)")
      await wait(service+".dataset.layout==="+JSON.stringify(mode))
    }
    if(angled){
      if(await js(service+'.dataset.layout')===mode)await layout('original')
      assert.equal(await js("layoutOptions(block()).some(c=>['two-column','three-column'].includes(c.id))"),false)
      await layout(mode)
      const row=id=>"#inspector .repeat-item[data-item-key="+id+"]"
      await js("document.querySelector("+JSON.stringify(row('freni')+'>summary')+").click();document.querySelector("+JSON.stringify(row('olio')+'>summary')+").focus()")
      assert.deepEqual(await js("(()=>{const el=document.querySelector('#inspector .repeat-item[data-item-key=olio]>summary');return [el.parentElement.name,document.activeElement.tagName,el.checkVisibility(),el.closest('[hidden]')?.firstChild?.textContent||'',el.parentElement.parentElement.open]})()"),['home/home-services/content','SUMMARY',true,'',true])
      await call('Input.dispatchKeyEvent',{type:'rawKeyDown',key:' ',code:'Space',windowsVirtualKeyCode:32})
      await call('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32})
      await wait("!!document.querySelector("+JSON.stringify(row('olio')+'[open]')+")")
      assert.equal(await js("document.querySelectorAll('#inspector .repeat-item[open]').length"),1)
      await js("(()=>{const f=document.querySelector('#inspector .repeat-item[open] [data-field=\"Card description\"]');f.focus();f.value='Olio motore e filtro';f.dispatchEvent(new Event('change'));return queue.then(()=>true)})()")
      await wait(service+".querySelector('[data-item-id=olio] p').textContent==='Olio motore e filtro'")
      for(const theme of ['light','dark']){
        await js("if(document.documentElement.dataset.appearance!=="+JSON.stringify(theme)+")document.querySelector('button.night').click();document.querySelector('#inspector .repeat-item[open]').scrollIntoView({block:'center',behavior:'instant'})")
        assert.equal(await js("(()=>{const a=document.querySelector('#inspector .repeat-item[open]'),b=document.querySelector('#inspector .repeat-item:not([open])');return a.dataset.itemKey==='olio'&&getComputedStyle(a).backgroundColor!==getComputedStyle(b).backgroundColor&&getComputedStyle(a).borderColor!==getComputedStyle(b).borderColor})()"),true)
        await capture('repeat-inspector-'+theme)
      }
      for(const id of ['home-concerns','home-benefit','home-gallery']){
        assert.equal(await js("(()=>{select("+JSON.stringify(id)+",true);const rows=[...document.querySelectorAll('#inspector .repeat-item')];if(rows.length<2)return false;rows[0].open=true;rows[1].open=true;return !rows[0].open&&rows[1].open})()"),true,id)
      }
      await js("select('home-services',true)")
      for(const value of ['2','4','3']){
        await js("document.querySelector('input[name=columns][value=\""+value+"\"]').click();queue.then(()=>true)")
        await wait("getComputedStyle("+service+".querySelector('[data-part=items]')).gridTemplateColumns.split(' ').length==="+value)
      }
    }else{
      await layout('service-cards')
      async function setLabel(value){
        await js("(()=>{const f=document.querySelector('[data-field=\"Parts label\"]');f.closest('details').open=true;f.value="+JSON.stringify(value)+";f.dispatchEvent(new Event('change'));return queue.then(()=>true)})()")
      }
      await setLabel('Ricambi verificati')
      await wait(service+".querySelector('.ab-service-highlights').textContent.includes('Ricambi verificati')")
      await layout('original');assert.equal(await js("!!"+service+".querySelector('.ab-service-highlights')"),false)
      await layout('service-cards');await wait(service+".querySelector('.ab-service-highlights').textContent.includes('Ricambi verificati')")
      await setLabel('Ricambi di qualità')
    }
    await js("$('save').click();queue.then(()=>true)");await wait('!dirty()')
    await goto(url,ready)
    const count=await js(service+".querySelectorAll('[data-item-id]').length")
    assert.equal(count,angled?8:9)
    const extracted=await mkdtemp(path.join(path.resolve(output),mode+'-')),zip=path.join(extracted,'site.zip')
    const bytes=await js("fetch(endpoint+'/export/html?source=saved-draft').then(async r=>{if(!r.ok)throw Error(await r.text());const blob=await r.blob();return new Promise(done=>{const f=new FileReader();f.onload=()=>done(f.result.split(',')[1]);f.readAsDataURL(blob)})})")
    await writeFile(zip,Buffer.from(bytes,'base64'))
    const unzip=spawn('unzip',['-q',zip,'-d',extracted]);assert.equal(await new Promise(done=>unzip.once('exit',done)),0)
    const home=new URL('file://'+path.join(extracted,'index.html')).href
    await goto(home,"!!document.querySelector('#home-services[data-layout="+mode+"]')")
    await js("document.querySelector('[data-choice=rejected]')?.click();document.fonts.ready.then(()=>true)")
    for(const [w,columns] of [[1440,3],[886,angled?2:3],[768,2],[390,1]]){
      await call('Emulation.setDeviceMetricsOverride',{width:w,height:900,deviceScaleFactor:1,mobile:false})
      const result=await js("(()=>{const s=document.querySelector('#home-services'),cards=[...s.querySelectorAll('[data-item-id]')];return {columns:cards.filter(c=>Math.abs(c.offsetTop-cards[0].offsetTop)<1).length,fit:s.scrollWidth<=innerWidth,links:cards.filter(c=>c.tagName==='A'&&c.getAttribute('href')).length}})()")
      assert.deepEqual(result,{columns,fit:true,links:count},'layout at '+w)
      const gap=await js("parseFloat(getComputedStyle(document.querySelector('#home-services [data-part=items]')).gap)")
      assert.ok(gap>=10,'card spacing at '+w)
      assert.equal(await js("getComputedStyle(document.querySelector('#home-services h2')).fontWeight"),'700')
      if(angled)await js("Promise.all([...document.querySelectorAll('.ab-service-slice')].map(img=>{img.loading='eager';return img.decode()})).then(()=>true)")
      if(angled&&w===1440){
        const card="document.querySelector('#home-services [data-item-id=freni]')"
        const point=await js("(()=>{const c="+card+";c.scrollIntoView({block:'center',behavior:'instant'});const r=c.getBoundingClientRect();return {x:r.left+r.width*.85,y:r.top+r.height/2}})()")
        await call('Input.dispatchMouseEvent',{type:'mouseMoved',...point})
        await wait(card+".matches(':hover')")
        const bounds=await js("(()=>{const r="+card+".getBoundingClientRect();return {x:Math.floor(scrollX+r.left),y:Math.floor(scrollY+r.top),width:Math.ceil(r.width),height:Math.ceil(r.height),scale:1}})()")
        const {data}=await call('Page.captureScreenshot',{format:'png',clip:bounds})
        await writeFile(output+'/angled-photo-hover.png',Buffer.from(data,'base64'))
        const complete=await js(`(async()=>{const img=new Image();img.src='data:image/png;base64,${data}';await img.decode();
          const canvas=document.createElement('canvas'),w=canvas.width=img.width,h=canvas.height=img.height,ctx=canvas.getContext('2d');
          ctx.fillStyle=getComputedStyle(${card},'::after').borderTopColor;ctx.fillRect(0,0,1,1);
          const ink=ctx.getImageData(0,0,1,1).data;ctx.drawImage(img,0,0);
          const match=(x,y)=>ctx.getImageData(x,y,1,1).data.every((v,i)=>Math.abs(v-ink[i])<=2);
          return [.2,.5,.85].every(t=>[0,1,2].some(i=>match(w*t,i))&&[0,1,2].some(i=>match(w*t,h-1-i))&&
            [0,1,2].some(i=>match(i,h*t))&&[0,1,2].some(i=>match(w-1-i,h*t)))})()`)
        assert.ok(complete,'hover outline covers the text and photo on all four edges')
        await call('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0})
      }
      const clip=await js("(()=>{const s=document.querySelector('#home-services'),r=s.getBoundingClientRect();return {x:scrollX+r.x,y:scrollY+r.y,width:r.width,height:r.height,scale:1}})()")
      await writeFile(output+'/'+mode+'-'+w+'.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true})).data,'base64'))
    }
    const links=await js("Array.from(document.querySelectorAll('#home-services [data-item-id]'),a=>a.getAttribute('href'))")
    for(const href of links)assert.ok((await lstat(path.join(extracted,href))).isFile(),href)
    await js("document.querySelector('#home-services [data-item-id=tagliando]').focus()")
    await call('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})
    await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})
    await wait("location.pathname.endsWith('service-tagliando.html')")
    for(const [card,dest] of [['tagliando','service-tagliando.html'],angled?['freni','service-freni.html']:['courtesy','estimate.html']]){
      await goto(home,"!!document.querySelector('#home-services')")
      await js("document.querySelector('#home-services [data-item-id="+card+"]').click()")
      await wait("location.pathname.endsWith("+JSON.stringify(dest)+")")
    }
    assert.deepEqual(exceptions,[])
    console.log(product+' verified layout selection, editing, restore, save/reload, standalone HTML, responsive columns and navigation for '+url)
  }else if(['--inspection','--benefit-band'].includes(process.argv[2])){
    const benefit=process.argv[2]==='--benefit-band'
    const id=process.env.CHIAVARI_PROJECT||await js("fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Chiavari inspection design QA',recipe:'auto/repair/chiavari-builder@1',requestId:'inspection-design-qa-v1'})}).then(r=>r.json()).then(p=>p.projectId)")
    assert.match(id,/^[a-f0-9]{48}$/)
    const ready="!!document.querySelector('#canvas')?.contentDocument?.querySelector('#home-hero')"
    const editor=origin+'/editor/'+id
    await goto(editor,ready)
    if(!await js('draft.data.chiavariInspection')){
      assert.equal(await js('saved.publishedRevision||0'),0)
      await js("select('home-hero',true)")
      await clickText('Use Chiavari reference header and Hero')
      await wait("!!frame.contentDocument.querySelector('[data-inspection-menu]') && dirty()")
      await js("$('save').click();queue.then(()=>true)");await wait('!dirty()')
      await goto(editor,ready)
    }
    if(benefit){
      await js("select('home-benefit',true)")
      if(!await js("block().content.benefitDesign==='band'")){
        assert.equal(await js('saved.publishedRevision||0'),0)
        await js("[...document.querySelectorAll('#inspector button')].find(b=>b.textContent==='Use compact Why Choose Us design').click();queue.then(()=>true)")
        await wait("!!frame.contentDocument.querySelector('.ab-benefit-band')&&dirty()")
        await js("$('save').click();queue.then(()=>true)");await wait('!dirty()')
        await goto(editor,ready);await js("select('home-benefit',true)")
      }
      if(!process.env.CHIAVARI_PROJECT){
        await js("(()=>{const input=document.querySelector('#inspector [data-field=\"Supporting text\"]');input.closest('.repeat-item').open=true;input.value='Verifica modifica in diretta';input.dispatchEvent(new Event('change'));return queue.then(()=>true)})()")
        await wait("frame.contentDocument.querySelector('.ab-benefit-band li p').textContent==='Verifica modifica in diretta'")
        await goto(editor,ready)
      }
      await wait("!!frame.contentDocument.querySelector('.ab-benefit-band')")
      assert.equal(await js("frame.contentDocument.querySelector('.ab-benefit-band h2').textContent"),'Affidabilità, competenza, trasparenza.')
    }
    const elements="['header nav[aria-label=\"Navigazione principale\"]','h1 em','.cd-hero-actions a','.ab-chiavari-facts']"
    const snapshot=doc=>js("(()=>{const d="+doc+";return "+elements+".map(s=>d.querySelector(s).textContent)})()")
    const canvas=await snapshot('frame.contentDocument')
    assert.deepEqual(canvas.slice(0,3),['ServiziOfficinaUsatoPreventivo','sicure.','Scopri i servizi'])
    assert.equal(await js("frame.contentDocument.querySelectorAll('.ab-chiavari-facts>div').length"),3)
    const zip=path.resolve(output,'inspection.zip'),dest=await mkdtemp(path.join(path.resolve(output),'inspection-'))
    const bytes=await js("fetch(endpoint+'/export/html?source=saved-draft').then(async r=>{if(!r.ok)throw Error(await r.text());const blob=await r.blob();return new Promise(done=>{const f=new FileReader();f.onload=()=>done(f.result.split(',')[1]);f.readAsDataURL(blob)})})")
    await writeFile(zip,Buffer.from(bytes,'base64'));const extract=spawn('unzip',['-q',zip,'-d',dest])
    assert.equal(await new Promise(resolve=>extract.once('exit',resolve)),0)
    const home=new URL('file://'+path.join(dest,'index.html')).href
    await goto(home,"!!document.querySelector('[data-inspection-hero]')")
    assert.deepEqual(await snapshot('document'),canvas)
    await js("document.querySelector('[data-choice=rejected]')?.click();document.fonts.ready.then(()=>true)")
    if(benefit){
      await js("document.querySelector('.ab-benefit-backdrop').decode().then(()=>true)")
      for(const w of [1710,1440,1024,768,390]){
        await call('Emulation.setDeviceMetricsOverride',{width:w,height:900,deviceScaleFactor:1,mobile:false})
        const box=await js("(()=>{const s=document.querySelector('.ab-benefit-band'),r=s.getBoundingClientRect(),e=s.querySelector('.ab-kicker');return {x:r.x+scrollX,y:r.y+scrollY,width:r.width,height:r.height,scale:1,lines:[getComputedStyle(e,'::before').content,getComputedStyle(e,'::after').content],fit:s.scrollWidth<=innerWidth&&[...s.querySelectorAll('h2,h3,li p')].every(t=>t.getBoundingClientRect().bottom<=r.bottom)}})()")
        const {lines,fit,...clip}=box
        assert.deepEqual(lines,['none','none']);assert.ok(fit)
        assert.ok(clip.height>=300&&clip.height<=350,w+'px viewport, section height '+clip.height)
        assert.equal(await js("document.querySelectorAll('.ab-benefit-band li svg').length"),3)
        await writeFile(output+'/why-choose-us-'+w+'.png',Buffer.from((await call('Page.captureScreenshot',{format:'png',clip,captureBeyondViewport:true})).data,'base64'))
        console.log(w+'px viewport: '+clip.height+'px section')
      }
      assert.deepEqual(exceptions,[])
      console.log(product+' verified the Why Choose Us section in '+editor+' and standalone HTML.')
      return
    }
    const bg=await js("getComputedStyle(document.querySelector('[data-part=slide]>div')).backgroundImage")
    assert.match(bg,/chiavari-inspection/)
    await js("new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(true);i.onerror=reject;i.src="+JSON.stringify(bg.slice(5,-2))+"})")
    for(const [w,h] of [[1440,820],[1180,666],[768,900],[390,844]]){
      await call('Emulation.setDeviceMetricsOverride',{width:w,height:h,deviceScaleFactor:1,mobile:false})
      assert.equal(await js("document.documentElement.scrollWidth<=innerWidth"),true,'overflow at '+w)
      const positions=await js("(()=>{const box=s=>document.querySelector(s).getBoundingClientRect(),head=box('header'),hero=box('#home-hero'),strip=box('dl'),cta=box('.cd-hero-actions'),book=box('.ab-book-visit');return [head.bottom<=hero.top+1,strip.top>=cta.bottom,strip.bottom<=hero.bottom,book.right<=innerWidth]})()")
      assert.ok(positions.every(Boolean),w+' '+positions)
      await capture('chiavari-inspection-'+w)
    }
    await js("document.querySelector('header button[aria-expanded]').click()")
    await wait("document.querySelector('.ab-mobile-links a').getClientRects().length>0")
    await js("document.querySelector('.ab-mobile-links a[href*=about]').click()")
    await wait("location.pathname.endsWith('about.html')&&!!document.querySelector('[data-inspection-menu]')")
    await js("document.querySelector('.ab-book-visit').click()")
    await wait("location.pathname.endsWith('estimate.html')&&!!document.querySelector('form')")
    await goto(home,"!!document.querySelector('.cd-hero-actions')")
    await js("document.querySelector('.cd-hero-actions a').click()")
    await wait("location.pathname.endsWith('services.html')")
    assert.deepEqual(exceptions,[])
    console.log(product+' verified '+editor+' with reference menu, Hero copy, contact details, cover photo, responsive views and offline navigation.')
  }else if(process.argv[2]==='--hero-data'){
    const id=await js("fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Hero data layout QA',recipe:'auto/repair/chiavari-builder@1',requestId:'hero-data-layouts-qa-v1'})}).then(r=>r.json()).then(p=>p.projectId)")
    assert.match(id,/^[a-f0-9]+$/)
    const url=origin+'/editor/'+id, ready="!!document.querySelector('#canvas')?.contentDocument?.querySelector('#home-hero dl')"
    await goto(url,ready)
    if(await js('saved.revision>1'))await js("stage([],1).then(()=>true)")
    await js("select('home-hero',true)")
    const choose=(key,value)=>js(`(()=>{const i=document.querySelector('input[name="${key}"][value="${value}"]');i.closest('details').open=true;i.click();return queue.then(()=>i.value)})()`)
    const facts="frame.contentDocument.querySelector('#home-hero dl')"
    const width=async w=>{
      await js(`document.querySelector('[data-width="${w===1440?'100%':w+'px'}"]').click()`)
      await wait('frame.contentWindow.innerWidth==='+w)
    }
    for(const source of ['company','reasons']){
      await choose('factSource',source)
      await wait(facts+"?.dataset.factSource==="+JSON.stringify(source))
      if(source==='reasons')assert.deepEqual(await js("Array.from("+facts+".querySelectorAll('dt'),t=>t.textContent)"),await js("currentPage().sections.find(b=>b.purpose==='benefit').items.slice(0,4).map(i=>i.title)"))
      for(const layout of ['classic','editorial','spotlight','tiles','cards']){
        await choose('factLayout',layout)
        for(const placement of ['bottom','left','right']){
          await choose('companyPosition',placement)
          await wait(facts+"?.dataset.factLayout==="+JSON.stringify(layout)+"&&"+facts+"?.closest('section').dataset.companyPosition==="+JSON.stringify(placement))
          for(const w of [1440,768,390]){
            await width(w)
            const geometry=await js(`(()=>{const list=${facts},box=list.getBoundingClientRect(),copy=list.closest('section').querySelector('[data-part=hero-copy]').getBoundingClientRect(),cells=[...list.children].map(el=>el.getBoundingClientRect());return {bottom:box.top>=copy.bottom-1,left:box.right<=copy.left+1,right:box.left>=copy.right-1,fit:box.left>=-1&&box.right<=frame.contentWindow.innerWidth+1&&[...list.children].every(el=>el.scrollWidth<=el.clientWidth+1),vertical:cells.slice(1).every((c,i)=>c.top>=cells[i].bottom-1)}})()`)
            const context=JSON.stringify({source,layout,placement,w,geometry})
            assert.ok(geometry[w<768?'bottom':placement]&&geometry.fit,context)
            if(placement!=='bottom')assert.ok(geometry.vertical,context)
          }
          await width(1440)
          if(source==='company'&&placement==='bottom'){
            await js("document.querySelector('#inspector [data-field=factLayout]').scrollIntoView({block:'center',behavior:'instant'});"+facts+".scrollIntoView({block:'center',behavior:'instant'})")
            if(layout!=='classic'){
              const surface=await js("getComputedStyle("+facts+").backgroundColor")
              if(['editorial','cards'].includes(layout))assert.equal(surface,await js("getComputedStyle(frame.contentDocument.querySelector('.bg-surface')).backgroundColor"))
              else assert.equal(surface,'rgb(25, 33, 44)')
            }
            await capture('hero-data-'+layout)
          }
        }
      }
    }
    const input=async(label,value)=>{
      await js(`(()=>{const f=document.querySelector('#inspector [data-field="${label}"]');f.value=${JSON.stringify(value)};f.dispatchEvent(new Event('change'));return queue.then(()=>true)})()`)
    }
    await input('Headline','Assistenza dedicata')
    await input('Supporting text','Parla con il tuo tecnico.')
    const icon=async key=>{
      await js(`document.querySelector('[data-icon-for=reason-icon-0]').click();document.querySelector('[data-icon-key=${key}]').click();queue.then(()=>true)`)
    }
    await icon('none');await wait("!"+facts+"?.querySelector('dt svg')||!"+facts+".querySelector('dt').querySelector('svg')")
    await icon('wrench')
    await js("[...document.querySelectorAll('#inspector button')].find(b=>b.textContent==='Add reason').click();$('answer').value='Contatto diretto';$('dialog').close('ok')")
    await wait(facts+"?.children.length===4")
    await js("[...document.querySelectorAll('#inspector button')].filter(b=>b.textContent==='Remove reason').at(-1).click();queue.then(()=>true)")
    await wait(facts+"?.children.length===3")
    await choose('factSource','company');await wait(facts+"?.querySelector('dt').textContent==='Azienda'")
    await choose('factSource','reasons');await wait(facts+"?.querySelector('dt').textContent==='Assistenza dedicata'")
    await input('Show company details','hidden');await wait("!"+facts)
    await input('Show company details','visible');await wait("!!"+facts)
    await js("$('save').click();queue.then(()=>true)");await wait('!dirty()')
    await goto(url,ready)
    const zip=path.resolve(output,'hero-data-layouts.zip'),extracted=await mkdtemp(path.join(path.resolve(output),'hero-data-'))
    const bytes=await js("fetch(endpoint+'/export/html?source=saved-draft').then(async r=>{if(!r.ok)throw Error(await r.text());const b=await r.blob();return new Promise(done=>{const f=new FileReader();f.onload=()=>done(f.result.split(',')[1]);f.readAsDataURL(b)})})")
    await writeFile(zip,Buffer.from(bytes,'base64'))
    const unpack=spawn('unzip',['-q',zip,'-d',extracted]);assert.equal(await new Promise(resolve=>unpack.once('exit',resolve)),0)
    await goto(new URL('file://'+path.join(extracted,'index.html')).href,"!!document.querySelector('#home-hero dl[data-fact-layout=cards] [data-fact-icon=wrench]')")
    assert.deepEqual(await js("[...document.querySelector('#home-hero dl>div').children].map(el=>el.textContent)"),['Assistenza dedicata','Parla con il tuo tecnico.'])
    assert.equal(await js("document.querySelector('#home-hero').dataset.companyPosition"),'right')
    assert.deepEqual(exceptions,[])
    console.log(product+' verified 5 layouts × 3 placements × 2 data sources at 3 widths, icon editing, reason editing, visibility, persistence and standalone HTML.')
  }else if(process.argv[2]==='--global-design'||process.argv[2]==='--enable-chiavari-design'){
    const enable=process.argv[2]==='--enable-chiavari-design'
    const id=enable?process.env.CHIAVARI_PROJECT:await js("fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Chiavari global design QA',recipe:'auto/repair/chiavari-builder@1',requestId:'chiavari-global-design-qa-v1'})}).then(r=>r.json()).then(p=>p.projectId)")
    assert.match(id,/^[a-f0-9]+$/)
    const editorURL=origin+'/editor/'+id
    const ready="!!document.querySelector('#canvas')?.contentDocument?.querySelector('[data-section=hero]')"
    const doc="document.getElementById('canvas').contentDocument"
    const get=expr=>js("(()=>{const d="+doc+";return "+expr+"})()")
    const choose=async(key,value)=>{
      const selector='input[name="'+key+'"][value="'+value+'"]'
      await js("(()=>{const el=document.querySelector("+JSON.stringify(selector)+");el.closest('details').open=true;el.click();return queue.then(()=>true)})()")
      assert.equal(await js('document.querySelector('+JSON.stringify(selector)+').checked'),true,key+' '+value)
    }
    const page=async slug=>{
      await js("const p=$('page');p.value="+JSON.stringify(slug)+";p.dispatchEvent(new Event('change'))")
      await wait(doc+".querySelector('meta[name=canvas-page]')?.content==="+JSON.stringify(slug)+"&&!!"+doc+".querySelector('.cd-site')")
    }
    await goto(editorURL,ready)
    if(enable){
      assert.match(await js('saved.name'),/Chiavari/)
      const previous=await js('saved.revision')
      if(!await js('draft.data.chiavariDesign===1')){
        await js("$('designTab').click()")
        await clickText('Enable Global Settings in this draft')
        await wait('draft.data.chiavariDesign===1&&dirty()')
        await js("$('save').click();queue.then(()=>true)")
        await wait('!dirty()&&saved.revision==='+String(previous+1))
      }
      await goto(editorURL,ready)
      assert.equal(await get("d.querySelectorAll('.ab-chiavari-facts svg').length"),4)
      await capture('approved-chiavari-builder')
      console.log(editorURL+' · saved revision '+await js('saved.revision'))
    }else{
      if(await js('saved.revision>1'))await js("stage([],1).then(()=>true)")
      await js("$('designTab').click()")
      for(const [key,values] of Object.entries({
        eyebrowCase:['caps','sentence'],eyebrowFill:['plain','solid','outline'],eyebrowSpacing:['tight','normal','wide'],
        buttonShape:['square','round','soft'],secondaryButton:['black','white','outline'],lineStyle:['none','solid','dotted'],
        lineColor:['muted','ink','border','accent'],sectionBackground:['solid','gradient'],companySurface:['light','dark','photo']
      })){
        for(const value of values){
          await choose(key,value)
          await wait(doc+".querySelector('.cd-site')?.classList.contains("+JSON.stringify('cd-'+key+'-'+value)+")")
        }
      }
      await js("const size=document.querySelector('#theme [data-field=Size]');size.value='L';size.dispatchEvent(new Event('change'));queue.then(()=>true)")
      await choose('font-body','Georgia, serif')
      await js("const col=document.querySelector('#theme [data-field=color-accent]');col.value='#326948';col.dispatchEvent(new Event('change'));queue.then(()=>true)")
      await choose('companySurface','light')
      await choose('companyShade','500')
      await wait("getComputedStyle("+doc+".querySelector('.ab-chiavari-facts svg')).color==='rgb(40, 88, 59)'")
      await get("d.querySelector('.ab-chiavari-facts').scrollIntoView({block:'center'})")
      await capture('company-data-two-row-icons')
      await choose('companySurface','photo')
      await choose('companyTone','light')
      const gradient=()=>get("getComputedStyle(d.querySelector('.ab-chiavari-facts')).backgroundImage")
      const levels=[]
      for(const value of ['soft','balanced','strong']){
        await choose('companyOpacity',value);levels.push(await gradient())
      }
      assert.equal(new Set(levels).size,3)
      await choose('companyTone','brand')
      await choose('companyOpacity','soft')
      await choose('companyHover','fill')
      const paletteInk=()=>get("(()=>{const el=d.querySelector('.ab-chiavari-facts'),ctx=d.createElement('canvas').getContext('2d');ctx.fillStyle=getComputedStyle(el).color;ctx.fillRect(0,0,1,1);return ctx.getImageData(0,0,1,1).data[0]})()")
      for(const shade of ['0','100','200','300','400','500','600','700','800','900']){
        await choose('companyShade',shade)
        if(shade==='0'||shade==='900')assert.equal(await paletteInk(),shade==='0'?0:255)
      }
      await choose('companyShade','700')
      await capture('approved-global-settings')
      await js("select('home-hero',true);Array.from(document.querySelectorAll('#inspector button')).find(b=>b.textContent==='Style Company Data').click()")
      assert.equal(await js("document.querySelector('#company-data-design').open && !document.querySelector('#theme').hidden"),true)
      const point=await js("(()=>{const el=frame.contentDocument.querySelector('.ab-chiavari-facts>div:nth-child(2)');el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect(),f=frame.getBoundingClientRect();return {x:f.left+(r.x+r.width/2)*f.width/frame.offsetWidth,y:f.top+(r.y+r.height/2)*f.height/frame.offsetHeight}})()")
      await call('Input.dispatchMouseEvent',{type:'mouseMoved',...point})
      await wait(doc+".querySelector('.ab-chiavari-facts>div:nth-child(2)').matches(':hover')")
      const fill="getComputedStyle("+doc+".querySelector('.ab-chiavari-facts>div:nth-child(2)')).backgroundColor"
      await wait(fill+"!=='rgba(0, 0, 0, 0)'")
      await delay(200);await capture('company-data-builder-hover')
      await choose('companyHover','none');await wait(fill+"==='rgba(0, 0, 0, 0)'")
      await choose('companyHover','fill')
      await js("select('home-hero',true)")
      await choose('alignment','center')
      assert.equal(await get("getComputedStyle(d.querySelector('.ab-chiavari-facts dt')).justifyContent"),'center')
      await choose('alignment','right')
      assert.equal(await get("(()=>{const t=d.querySelector('.ab-chiavari-facts dt'),r=d.createRange();r.selectNodeContents(t);return Math.abs(t.getBoundingClientRect().right-r.getBoundingClientRect().right)<2})()"),true)
      await js("document.querySelector('.compare-looks').click()")
      assert.equal(await js("Array.from(document.querySelectorAll('#lookCompare img')).every(i=>i.naturalWidth>0)"),true)
      await capture('builder-hero-looks')
      await js("document.querySelector('#lookCompare input[value=hidden]').click();queue.then(()=>true)")
      await wait("!document.querySelector('#lookCompare').open")
      for(const lead of ['hidden','reviews','eyebrow','reviews']){
        await choose('heroLead',lead)
        assert.deepEqual(await get("[!!d.querySelector('#home-hero .cd-hero-eyebrow'),!!d.querySelector('#home-hero .cd-review')]"),[lead==='eyebrow',lead==='reviews'])
      }
      await choose('heroButtons','two')
      await choose('companyPosition','left')
      await js("document.querySelector('[data-icon-for=companyIcon]').click();document.querySelector('[data-icon-key=wrench]').click();queue.then(()=>true)")
      await wait("!!"+doc+".querySelector('[data-fact-icon=wrench]')")
      await choose('companyPosition','right')
      const geometry=()=>get("(()=>{const a=d.querySelector('[data-part=hero-copy]').getBoundingClientRect(),b=d.querySelector('.ab-chiavari-facts').getBoundingClientRect();return {right:b.left>=a.right,mobile:b.top>=a.bottom}})()")
      for(const width of [1440,768,390]){
        await js("document.querySelector('[data-width="+JSON.stringify(width===1440?'100%':width+'px')+"]')?.click()")
        await wait("document.getElementById('canvas').contentWindow.innerWidth==="+width)
        assert.equal((await geometry())[width===390?'mobile':'right'],true,'company data at '+width)
      }
      await js("select('home-services',true)")
      await choose('columns','2');await choose('alignment','center')
      await choose('iconBackdrop','plain');await choose('iconAlign','right');await choose('iconSize','large')
      assert.equal(await get("getComputedStyle(d.querySelector('#home-services [data-card-art] svg')).width"),'36px')
      await wait("getComputedStyle("+doc+".querySelector('#home-services [data-card-art]')).backgroundColor==='rgba(0, 0, 0, 0)'")
      await js("document.querySelector('[data-icon-for=tagliando]').click();document.querySelector('[data-icon-key=engine]').click();queue.then(()=>true)")
      await wait("!!"+doc+".querySelector('#home-services [data-service-icon=engine]')")
      await js("const link=document.querySelector('#inspector [data-field=\"Link destination\"]');link.value='estimate';link.dispatchEvent(new Event('change'));queue.then(()=>true)")
      await choose('linkArrow','diagonal')
      await choose('cardMedia','photo')
      await wait("!!"+doc+".querySelector('#home-services [data-card-art=photo] img')")
      await js(`(async()=>{const f=document.querySelector('#inspector input[type=file][accept="image/jpeg,image/png"]'),c=document.createElement('canvas');const photo=frame.contentDocument.querySelector('#home-services [data-card-art=photo] img');await photo.decode();c.width=300;c.height=200;c.getContext('2d').drawImage(photo,0,0,300,200);const b=await new Promise(done=>c.toBlob(done));const dt=new DataTransfer();dt.items.add(new File([b],'qa-service.png',{type:'image/png'}));f.files=dt.files;f.dispatchEvent(new Event('change'))})()`)
      await wait(doc+".querySelector('#home-services [data-card-art=photo] img')?.naturalWidth===300")
      await js("const f=document.querySelector('#inspector [data-field=\"Service link text\"]');f.value='Dettagli';f.dispatchEvent(new Event('change'));queue.then(()=>true)")
      await wait(doc+".querySelector('#home-services .ab-service-action span')?.textContent==='Dettagli'")
      await js("if(document.documentElement.dataset.appearance!=='dark')document.querySelector('button.night').click()")
      assert.equal(await js("getComputedStyle(document.querySelector('#settings')).backgroundColor"),'rgb(21, 22, 25)')
      await js("document.querySelector('[data-width=\"100%\"]').click()")
      await wait("frame.contentWindow.innerWidth===1440")
      await js("frame.contentDocument.querySelector('#home-services').scrollIntoView()")
      await capture('builder-services-night')
      await js("const e=document.querySelector('#inspector [data-field=eyebrow]');e.value='Il nostro lavoro';e.dispatchEvent(new Event('change'));queue.then(()=>true)")
      await wait(doc+".querySelector('#home-services .cd-eyebrow')?.textContent==='Il nostro lavoro'")
      await page('about')
      assert.equal(await get("getComputedStyle(d.querySelector('.cd-eyebrow')).textTransform"),'lowercase')
      await js("$('save').click();queue.then(()=>true)")
      await wait('!dirty()')
      await goto(editorURL,ready)
      assert.equal(await get("d.querySelectorAll('.cd-hero-actions a').length"),2)
      const fitIcons=documentRef=>js("(()=>{const d="+documentRef+",cells=Array.from(d.querySelectorAll('.ab-chiavari-facts>div'));return cells.length===4 && cells.every(el=>{const icon=el.querySelector('svg').getBoundingClientRect(),label=el.querySelector('dt').getBoundingClientRect(),detail=el.querySelector('dd').getBoundingClientRect();return Math.abs(icon.width-44)<1 && icon.width===icon.height && icon.right<=Math.min(label.left,detail.left)-5 && Math.abs(icon.top-label.top)<1 && detail.top>=label.bottom-1})})()")
      assert.ok(await fitIcons(doc),'canvas two-row icon geometry')
      const zip=path.resolve(output,'approved-global-design.zip')
      const bytes=await js("fetch(endpoint+'/export/html?source=saved-draft').then(async r=>{if(!r.ok)throw Error(await r.text());const b=await r.blob();return new Promise(done=>{const f=new FileReader();f.onload=()=>done(f.result.split(',')[1]);f.readAsDataURL(b)})})")
      await writeFile(zip,Buffer.from(bytes,'base64'))
      const extracted=await mkdtemp(path.join(path.resolve(output),'approved-global-'))
      const unzip=spawn('unzip',['-q',zip,'-d',extracted])
      assert.equal(await new Promise(resolve=>unzip.once('exit',resolve)),0)
      await goto(new URL('file://'+path.join(extracted,'index.html')).href,"!!document.querySelector('[data-fact-icon=wrench]')")
      assert.equal(await js("document.querySelectorAll('.cd-hero-actions a').length"),2)
      assert.match(await js("getComputedStyle(document.querySelector('.ab-chiavari-facts dt')).justifyContent"),/end$/)
      assert.equal(await js("document.querySelector('#home-services [data-card-art=photo] img').naturalWidth>0"),true)
      assert.equal(await js("document.querySelector('#home-services .ab-service-action span').textContent"),'Dettagli')
      assert.match(await js("document.querySelector('#home-services a[data-item-id=tagliando]').getAttribute('href')"),/estimate\.html$/)
      assert.equal(await js("document.querySelector('.cd-review').textContent.includes('12 recensioni')"),true)
      assert.equal(await js("getComputedStyle(document.querySelector('#home-services .cd-eyebrow')).letterSpacing!=='normal'"),true)
      assert.equal(await js("getComputedStyle(document.querySelector('#home-services [data-part=items]')).gridTemplateColumns.split(' ').length"),2)
      assert.equal(await js("getComputedStyle(document.querySelector('.cd-secondary')).borderRadius"),'8px')
      assert.equal(await js("getComputedStyle(document.querySelector('.ab-chiavari-facts>div')).borderBottomStyle"),'dotted')
      await js("document.querySelector('[aria-label=\"Informativa cookie\"] button')?.click()")
      assert.equal(await js("document.querySelector('.cd-site').classList.contains('cd-companyOpacity-soft')"),true)
      assert.ok(await fitIcons('document'),'standalone icon geometry')
      const cell=".ab-chiavari-facts>div:first-child"
      const hoverPoint=await js("(()=>{const el=document.querySelector("+JSON.stringify(cell)+");el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()")
      await call('Input.dispatchMouseEvent',{type:'mouseMoved',...hoverPoint})
      await wait("document.querySelector("+JSON.stringify(cell)+").matches(':hover') && getComputedStyle(document.querySelector("+JSON.stringify(cell)+")).backgroundColor!=='rgba(0, 0, 0, 0)'")
      await delay(200)
      assert.equal(await js("(()=>{const cells=document.querySelectorAll('.ab-chiavari-facts>div'),ctx=document.createElement('canvas').getContext('2d');ctx.fillStyle=getComputedStyle(cells[0]).backgroundColor;ctx.fillRect(0,0,1,1);const p=ctx.getImageData(0,0,1,1).data;return p[0]===31&&p[1]===71&&p[2]===47&&p[3]===255&&getComputedStyle(cells[1]).backgroundColor==='rgba(0, 0, 0, 0)'})()"),true)
      await capture('company-data-hover')
      await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
      assert.equal(await js("getComputedStyle(document.querySelector('.ab-chiavari-facts>div')).transitionDuration"),'0s')
      await capture('approved-chiavari-export-desktop')
      await call('Emulation.setDeviceMetricsOverride',mobile)
      await capture('approved-chiavari-export-mobile')
      assert.deepEqual(exceptions,[])
      console.log(product+' verified global settings, Hero controls, icon replacement, save/reload, and standalone HTML.')
    }
  }else if(process.argv[2]==='--chiavari-media'){
    // Keep the customer's draft at its existing revision.
    const id=await js("fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Chiavari media verification',recipe:'auto/repair/chiavari-builder@1',requestId:crypto.randomUUID()})}).then(r=>r.json()).then(p=>p.projectId)")
    const editorURL=origin+'/editor/'+id
    await goto(editorURL,"!!document.querySelector('#canvas')?.contentDocument?.querySelector('.ab-chiavari-facts')")
    const canvas="document.getElementById('canvas').contentDocument"
    assert.deepEqual(await js("[..."+canvas+".querySelectorAll('.ab-chiavari-facts dt')].map(n=>n.textContent)"),['Azienda','Dove','Telefono','Orari'])
    await js("document.querySelector('#exports summary').click()")
    await js("document.querySelector('#exports summary').click()")
    assert.ok(await js("!$('exports').open&&!$('downloads').getClientRects().length"))
    await js("document.querySelector('#exports summary').click();$('canvas').contentDocument.body.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))")
    assert.ok(await js("!$('exports').open"))
    await js("document.querySelector('#exports summary').click()")
    await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27})
    assert.ok(await js("!$('exports').open"))
    const bounds=await js("(()=>{const b=document.querySelector('#exports summary').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()")
    await call('Input.dispatchMouseEvent',{type:'mouseMoved',...bounds})
    assert.equal(await js("getComputedStyle(document.querySelector('#exports summary')).backgroundColor"),'rgb(51, 54, 59)')
    const upload=async(section,condition)=>{
      await js("select("+JSON.stringify(section)+",true)")
      const {root}=await call('DOM.getDocument')
      const {nodeId}=await call('DOM.querySelector',{nodeId:root.nodeId,selector:'#inspector input[accept="video/mp4,video/webm"]'})
      assert.ok(nodeId,'Video file input for '+section)
      await call('DOM.setFileInputFiles',{nodeId,files:[path.resolve('automotive/src/assets/brake-disc.mp4')]})
      await wait(condition)
    }
    await upload('home-hero',canvas+".querySelector('#home-hero video')?.src.startsWith('data:video/mp4')")
    await js("const toggle=document.querySelector('[data-field=\"Show company details\"]');toggle.value='hidden';toggle.dispatchEvent(new Event('change'))")
    await wait("!"+canvas+".querySelector('.ab-chiavari-facts')")
    await js("$('undo').click()")
    await wait("!!"+canvas+".querySelector('.ab-chiavari-facts')")
    await upload('home-gallery',"draft.pages[0].sections.find(s=>s.id==='home-gallery').media.some(m=>m.kind==='video')")
    await upload('home-proof',"!!"+canvas+".querySelector('[data-ab-section=home-proof] video')")
    const tabs=new Set((await call('Target.getTargets')).targetInfos.map(t=>t.targetId))
    const button=await js("(()=>{const b=$('draftPreview').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()")
    for(const type of ['mousePressed','mouseReleased'])await call('Input.dispatchMouseEvent',{type,...button,button:'left',clickCount:1})
    let target
    for(let i=0;i<100&&!target;i++){target=(await call('Target.getTargets')).targetInfos.find(t=>!tabs.has(t.targetId)&&t.url.includes('/draft/tmp-'));if(!target)await delay(100)}
    assert.ok(target,'private preview URL with unsaved edits')
    await call('Target.closeTarget',{targetId:target.targetId})
    await call('Page.bringToFront')
    assert.equal(await js("fetch("+JSON.stringify(target.url)+",{credentials:'omit',redirect:'manual'}).then(r=>r.ok)"),false)
    await js("$('save').click()")
    await wait("saved.revision===2&&!dirty()")
    const rows=await js("draft.pages.map(p=>p.slug)")
    await goto(target.url,"!!document.querySelector('#home-hero video') && document.querySelector('.ab-chiavari-facts')!==null")
    assert.equal(await js("document.querySelectorAll('iframe').length"),0)
    await js("document.querySelector('[aria-label=\"Informativa cookie\"] button')?.click()")
    const {cssContentSize}=await call('Page.getLayoutMetrics')
    assert.ok(cssContentSize.height>1800)
    const full=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:cssContentSize.width,height:cssContentSize.height,scale:0.45}})
    await writeFile(output+'/chiavari-full-page.png',Buffer.from(full.data,'base64'))
    for(const slug of rows){
      const file=slug==='home'?'index':slug
      await goto(new URL(file+'.html',target.url).href,"!!document.querySelector('#root footer')")
      assert.deepEqual(await js("[document.querySelectorAll('#root header').length,document.querySelectorAll('#root footer').length]"),[1,1],slug)
    }
    await goto(editorURL,"!!document.querySelector('#canvas')?.contentDocument?.querySelector('#home-hero video')")
    const zip=path.resolve(output,'chiavari-upload-check.zip')
    const bytes=await js("fetch(endpoint+'/export/html?source=saved-draft').then(async r=>{if(!r.ok)throw Error(await r.text());const b=await r.blob();return new Promise(done=>{const f=new FileReader();f.onload=()=>done(f.result.split(',')[1]);f.readAsDataURL(b)})})")
    await writeFile(zip,Buffer.from(bytes,'base64'))
    const extracted=await mkdtemp(path.join(path.resolve(output),'chiavari-media-'))
    const unzip=spawn('unzip',['-q',zip,'-d',extracted])
    assert.equal(await new Promise(resolve=>unzip.once('exit',resolve)),0)
    await goto(new URL('file://'+path.join(extracted,'index.html')).href,"document.querySelectorAll('video').length===3")
    await js("document.querySelector('[data-expand-gallery]')?.click()")
    for(let i=0;i<3;i++){
      const played=await js("(async()=>{const v=document.querySelectorAll('video')["+i+"];v.scrollIntoView();v.muted=true;await v.play();const ok=v.videoWidth>0;v.pause();return ok})()")
      assert.ok(played,'Playback of exported clip '+(i+1))
    }
    assert.deepEqual(exceptions,[])
    console.log(product+' verified media upload, save/reload, HTML playback metadata, Export dismissal and hover, full-page preview capture, and shared header/footer across '+rows.length+' pages.')
  }else if(process.argv[2]==='--chiavari'){
    if(process.env.CHIAVARI_PROJECT){
      assert.match(process.env.CHIAVARI_PROJECT,/^[a-f0-9]+$/)
      await goto(origin+'/editor/'+process.env.CHIAVARI_PROJECT,"!!document.getElementById('tree')")
    }else{
      await goto(origin+'/#generate',"!!document.getElementById('startChiavari')")
      await js("document.getElementById('startChiavari').click()")
    }
    await wait("location.pathname.startsWith('/editor/') && !!document.querySelector('#tree [data-section]')")
    const url=await js("location.href")
    console.log(url)
    const expected=['Header','Hero','Partner Logos','Services','Why Choose Us','About Gallery','Customer Concerns','Process','Trust Signals','Reviews','Quote Request','FAQ','Contact','Promotion','Final CTA','Footer']
    const frame="document.getElementById('canvas').contentDocument"
    const check=async()=>{
      await wait("!!"+frame+"?.querySelector('[data-ab-section=home-hero] h1')")
      assert.deepEqual(await js("[...document.querySelectorAll('#tree [data-section]')].map(b=>b.textContent)"),expected)
      assert.equal(await js("document.getElementById('blockCount').textContent"),'16 blocks')
      const sections=await js("[...document.querySelectorAll('#tree [data-section]')].map(b=>b.dataset.section)")
      assert.deepEqual(await js("[..."+frame+".querySelectorAll('[data-ab-section]')].map(b=>b.dataset.abSection).filter(id=>id!=='cookie-consent')"),sections)
      assert.equal(await js(frame+".querySelectorAll('[data-section=hero] [data-part=slide]').length"),3)
    }
    await check()
    await js("document.querySelector('#tree [data-section=home-hero]').click()")
    await capture('chiavari-builder-desktop')
    await js("const chooser=document.getElementById('addSectionChoice');chooser.value='chiavari-home-concerns';chooser.dispatchEvent(new Event('change'))")
    await wait("document.querySelector('#catalog[open]') && !document.querySelector('#applyChoice').disabled")
    assert.equal(await js("document.querySelector('#sampleName').textContent"),'Customer Concerns')
    await js("document.querySelector('#applyChoice').click()")
    await wait("document.querySelector('#blockCount').textContent==='17 blocks'")
    await js("document.querySelector('#undo').click()")
    await wait("document.querySelector('#blockCount').textContent==='16 blocks'")
    await goto(url,"document.querySelectorAll('#tree [data-section]').length===16")
    for(const width of [768,390]){
      await call('Emulation.setDeviceMetricsOverride',{...mobile,width})
      await js("document.querySelector('[data-width=\""+width+"px\"]').click()")
      await wait("document.getElementById('canvas').contentWindow.innerWidth==="+width)
      await check()
      await js("document.querySelector('button[data-panel=outline]').click()")
      assert.equal(await js("document.querySelector('#outline').getBoundingClientRect().width>0"),true)
      await capture('chiavari-builder-outline-'+width)
      await js("document.querySelector('button[data-panel=canvas]').click()")
      await capture('chiavari-builder-canvas-'+width)
    }
    const project=url.split('/').pop()
    const bytes=await js("fetch('/api/projects/"+project+"/export/html?source=saved-draft').then(async r=>{if(!r.ok)throw Error(await r.text());return new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result.split(',')[1]);r.blob().then(blob=>reader.readAsDataURL(blob))})})")
    const zip=path.resolve(output,'chiavari-builder.zip')
    await writeFile(zip,Buffer.from(bytes,'base64'))
    const extracted=await mkdtemp(path.join(path.resolve(output),'chiavari-html-'))
    const unzip=spawn('unzip',['-q',zip,'-d',extracted])
    assert.equal(await new Promise(resolve=>unzip.once('exit',resolve)),0)
    await goto(new URL('file://'+path.join(extracted,'index.html')).href,"!!document.querySelector('[data-section=hero]')")
    assert.equal(await js("document.querySelectorAll('[data-section=hero] [data-part=slide]').length"),3)
    for(const title of ['Marchi nel nostro parco auto','Contatti e orari','L’officina in foto','Prima di decidere']){
      assert.equal(await js('document.body.innerText.includes('+JSON.stringify(title)+')'),true)
    }
    await capture('chiavari-html-mobile')
    assert.deepEqual(exceptions,[])
    console.log(product+' verified Chiavari outline, insertion, undo, reload and local HTML.')
  }else if(process.argv[2]==='--commercial'){
    const {commercialSmoke}=await import('./commercial-smoke.mjs')
    await commercialSmoke({state,origin,config,js,wait,goto,call,capture,product})
    if(process.env.COMMERCIAL_PHASE?.startsWith('v1-html'))assert.deepEqual(exceptions,[])
  }else if(process.argv[2]==='--launch'){
    const {launchSmoke}=await import('./launch-smoke.mjs')
    await launchSmoke({state,origin,config,js,wait,goto,call,capture,product})
  }else if(process.argv[2]==='--studio'){
    const {studioSmoke}=await import('./studio-smoke.mjs')
    await studioSmoke({state,config,origin,js,wait,goto,call,capture,product})
  }else if(process.argv[2]==='--premium'){
    const {premiumSmoke}=await import('./premium-smoke.mjs')
    await premiumSmoke({state,config,origin,js,wait,goto,call,capture,product})
  }else if(milestone){
    const {qualitySmoke}=await import('./quality-smoke.mjs')
    await qualitySmoke({state,origin,config,js,wait,goto,call,capture,product})
  }else if(process.argv[2]==='--workspace'){
    const {workspaceSmoke}=await import('./workspace-smoke.mjs')
    await workspaceSmoke({state,config,origin,js,wait,goto,capture,call,product})
  } else if(shellPhase){
    assert.ok(['before','after'].includes(shellPhase));await capture(shellPhase+'-dashboard')
    const url=shellPhase==='after'&&state.endsWith('/unified-qa')?origin+'/editor/'+(await readFile(state+'/catalog-project','utf8')).trim():await js("document.querySelector('a[href^=\"/editor/\"]').href")
    await goto(url,"!!document.getElementById('canvas')?.contentDocument?.querySelector('main h1')")
    await capture(shellPhase+'-editor')
  } else if(process.argv[2]==='--fidelity'){
    const {fidelity}=await import('./fidelity-smoke.mjs');await fidelity({state,config,js,wait,goto,call,product})
  } else if(process.argv[2]==='--parts'){
    const {partsSmoke}=await import('./portability-smoke.mjs');await partsSmoke({state,js,wait,goto,capture,product})
  } else if(process.argv[2]==='--appearance'){
    const {appearanceSmoke}=await import('./portability-smoke.mjs');await appearanceSmoke({state,config,js,wait,goto,call,product})
  } else if(process.argv[2]==='--exchange'){
    const {exchangeSmoke}=await import('./portability-smoke.mjs');await exchangeSmoke({state,origin,config,js,wait,goto,call,product})
  } else if(process.argv[2]==='--native' || process.argv[2]==='--portable'){
    const {nativeSmoke,portableSmoke}=await import('./portability-smoke.mjs')
    await (process.argv[2]==='--native'?nativeSmoke:portableSmoke)({state,config,origin,call,js,wait,goto,capture,product,exceptions})
  } else if(process.argv[2]==='--review'){
    const id=await readFile(state+'/rossi-project','utf8')
    await goto(config.SiteOrigin+'/s/'+id+'/',"!!document.querySelector('#home-hero')")
    await wait("!!document.querySelector('[aria-label=\"Informativa cookie\"]')")
    await clickText('Rifiuta')
    await js("Promise.all([...document.images].map(i=>{i.loading='eager';return i.decode()})).then(()=>document.fonts.ready).then(()=>true)")
    const {cssContentSize}=await call('Page.getLayoutMetrics')
    const {data}=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:true,clip:{x:0,y:0,width:cssContentSize.width,height:cssContentSize.height,scale:.65}})
    await writeFile(output+'/rossi-full.png',Buffer.from(data,'base64'))
    const frame="document.querySelector('#canvas')?.contentDocument"
    await goto(origin+'/editor/'+id,'!!'+frame+"?.querySelector('#home-hero')")
    const use=expr=>js(expr+';queue.then(()=>true)')
    const sections=await js("currentPage().sections.filter(b=>library[b.type].layouts.length>1).map(b=>[b.id,library[b.type].layouts])")
    for(const [id,modes] of sections){
      await use(`document.querySelector('[data-section=${id}]').click()`)
      for(const mode of modes){
        await use(`document.querySelector('#inspector [data-layout=${mode}]').click()`)
        await wait(frame+`?.querySelector('#${id}')?.dataset.layout===' ${mode}'.trim()`)
        const ok=await js(frame+`?.querySelector('#${id}').innerText.trim().length>35`)
        assert.ok(ok,id+' '+mode)
      }
    }
    await use("document.querySelector('[data-section=home-services]').click()")
    const tree=await call('DOM.getDocument')
    const {nodeId}=await call('DOM.querySelector',{nodeId:tree.root.nodeId,selector:'#inspector details input[type=file]'})
    await call('DOM.setFileInputFiles',{nodeId,files:[path.resolve('automotive/src/assets/photos/cambio-gomme.jpg')]})
    await wait("draft.uploads?.[draft.data.services[0].img]?.startsWith('data:image/jpeg;')")
    assert.deepEqual(exceptions,[])
    console.log('Captured published page, verified 13 editor arrangements and uploaded a service photo into an unsaved draft.')
  } else if(process.argv[2]==='--outage'){
    const id=await readFile(state+'/rossi-project','utf8')
    assert.ok(await js(`!!document.querySelector('a[href="/editor/${id}"]')`))
    assert.equal(await js(`fetch('/editor/${id}').then(r=>r.status)`),503)
    assert.equal(await js("fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prompt:'Create an Automotive website for Garage Outage',recipe:'auto/repair/alpha@1',requestId:crypto.randomUUID()})}).then(r=>r.status)"),503)
    await goto(config.SiteOrigin+'/s/'+id+'/',"document.querySelector('main h1')?.textContent==='Rossi Autocarrozzeria'")
    console.log('Dashboard and published Rossi site loaded with generator and editor offline.')
  } else if(process.argv[2]==='--composition'){
    const {compositionSmoke}=await import('./builder-smoke.mjs');await compositionSmoke({origin,config,js,wait,goto,capture,call,exceptions,product})
  } else if(process.argv[2]==='--structure'){
    const {editorRoundtrip}=await import('./editor-roundtrip.mjs');await editorRoundtrip({js,wait,goto,call,origin})
  } else if(process.argv[2]==='--wordpress'){
    const {wordpressSmoke}=await import('./wordpress-smoke.mjs');await wordpressSmoke({js,wait,goto,capture,product})
  } else if(process.argv[2]==='--packages') {
    const {packageSmoke}=await import('./package-smoke.mjs');await packageSmoke({origin,config,js,wait,goto,capture,call})
  } else if(process.argv[2]==='--builder') {
    const {builderSmoke}=await import('./builder-smoke.mjs')
    await builderSmoke({origin,config,js,wait,goto,capture,call,exceptions,product})
  } else {
  const list = ()=>js("fetch('/api/projects').then(r=>r.json())")
  const name='Automotive reference'
  let project=(await list()).find(p=>p.name===name)
  if(!project){
    await js(`fetch('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:${JSON.stringify(name)},recipe:'auto/repair/alpha@1',requestId:crypto.randomUUID()})}).then(r=>r.json())`)
    await goto(origin,'!!document.querySelector("#projects li a")')
    project=(await list()).find(p=>p.name===name)
  }
  assert.ok(project)
  if(!project.publishedRevision) {
    await js(`[...document.querySelectorAll('#projects li')].find(el=>el.querySelector('strong')?.textContent===${JSON.stringify(name)}).querySelector('button').click()`)
    await wait("!!document.querySelector('a[href^=\"/site-link/\"]')")
  }
  await capture('dashboard')
  const preview=origin+'/preview/'+project.projectId+'/'
  await goto(preview,"!!document.querySelector('#home-hero [role=tab]')")
  await clickText('Rifiuta')
  await js("document.fonts.ready.then(()=>true)")
  const appearance = await js(`(async()=>{
    const hero=document.querySelector('#home-hero'), h=hero.querySelector('h1')
    const photos=await Promise.all([...hero.querySelectorAll('[data-part=slide]')].map(async el=>{
      const src=el.querySelector('[style*=background-image]').style.backgroundImage.slice(5,-2)
      const img=new Image();img.src=src;await img.decode();return [new URL(img.src).pathname,img.naturalWidth]
    }))
    return {slides:photos,heading:h.innerText,height:hero.offsetHeight,font:getComputedStyle(h).fontFamily,
      accent:getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim(),
      sections:document.querySelectorAll('main > section').length, tiles:document.querySelectorAll('.leaflet-tile-loaded').length}
  })()`)
  assert.equal(appearance.height,712);assert.match(appearance.heading,/La tua auto\s+in mani sicure\./)
  assert.equal(appearance.slides.length,3);assert.equal(new Set(appearance.slides.map(row=>row[0])).size,3)
  assert.ok(appearance.slides.every(([,width])=>width>640));assert.match(appearance.font,/Outfit/)
  assert.equal(appearance.accent,'#2F59ED');assert.equal(appearance.sections,10)
  const metrics=await designMetrics()
  await capture('automotive-desktop')
  await js("document.querySelector('.leaflet-container').scrollIntoView()")
  for (let i=0;i<30;i++){
    appearance.tiles=await js("document.querySelectorAll('.leaflet-tile-loaded').length")
    if (appearance.tiles) break
    await delay(200)
  }
  await js("scrollTo(0,0)")

  await js("document.querySelector('[aria-label=\"Slide 2\"]').click()")
  await wait("document.querySelector('[aria-label=\"Slide 2\"]').getAttribute('aria-selected')==='true'")
  await js("document.querySelector('section[aria-labelledby=faq-heading] button[aria-expanded=false]').click()")
  await wait("!!document.querySelector('section[aria-labelledby=faq-heading] dd')")
  await js("document.querySelector('section[aria-labelledby=gallery-heading] button').click()")
  await wait("document.querySelectorAll('section[aria-labelledby=gallery-heading] figure').length===12")
  assert.ok(await js("!!document.querySelector('.leaflet-marker-icon') && !!document.querySelector('#reviews-heading')"))
  await js("document.querySelector('#home-services [data-item-id=tagliando]').click()")
  await wait("document.querySelector('main h1')?.textContent==='Tagliando'")
  await clickText('Richiedi Preventivo')
  await wait("document.querySelector('#service')?.value==='tagliando'")
  await js("document.querySelector('main form').requestSubmit()")
  await wait("document.querySelector('main').textContent.includes('Campo obbligatorio')")
  for (const [id,value] of Object.entries({name:'Chrome smoke',phone:'0000000000',brand:'Test',model:'Test',description:'Local form check'})) {
    await js(`document.getElementById(${JSON.stringify(id)}).focus()`)
    for (const char of value) await call('Input.insertText',{text:char})
    assert.equal(await js(`document.getElementById(${JSON.stringify(id)}).value`), value)
  }
  await js("document.querySelector('main form').requestSubmit()")
  await wait("document.querySelector('main h1')?.textContent==='Richiesta salvata'")
  assert.equal(await js("JSON.parse(sessionStorage.getItem('alphabeta.lead.last.'+location.pathname)).service"),'tagliando')
  await call('Emulation.setDeviceMetricsOverride',mobile)
  const live=config.SiteOrigin+'/s/'+project.projectId+'/'
  await goto(live,"!!document.querySelector('#home-hero')")
  await clickText('Rifiuta')
  assert.ok(await js("document.documentElement.scrollWidth<=innerWidth"))
  await capture('automotive-mobile')
  await js("document.querySelector('[aria-label=\"Apri menu\"]').click()")
  await wait("!!document.querySelector('nav[aria-label=\"Menu mobile\"]')")
  await clickText('Servizi');await wait("!!document.querySelector('main h1') && !document.querySelector('#home-hero')")
  assert.deepEqual(exceptions,[])
  if(process.argv[2]) {
    await call('Emulation.setDeviceMetricsOverride',desktop)
    await compareSource(process.argv[2],metrics)
    console.log('Desktop hero, typography, header, ordered section anchors and all three image filenames match the Pandino reference artifact.')
  }
  console.log(JSON.stringify({browser:product,projectId:project.projectId,preview,live,appearance,
    checked:['anonymous rejection','dashboard','creation or reload','publication','hero images and carousel','FAQ','gallery','map marker','reviews','service detail','estimate handoff, validation and local lead event storage','mobile navigation']},null,2))
  }
}
try { await smoke() } finally {
  const exited=new Promise(resolve=>chrome.once('exit',resolve))
  if(chrome.exitCode===null && chrome.signalCode===null){chrome.kill('SIGTERM');await Promise.race([exited,delay(1500)]);if(chrome.exitCode===null && chrome.signalCode===null)chrome.kill('SIGKILL')}
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:150})
}
