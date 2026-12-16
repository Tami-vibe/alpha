// Disposable acceptance fixtures created by dev.py and wordpress-qa.py.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'

export async function nativeSmoke({state,call,js,wait,goto,capture,product}){
  assert.ok(state.endsWith('/portability-qa'))
  const root='http://127.0.0.1:'+(process.env.WP_QA_PORT||'9587')
  const qaDir=state+'/'+(process.env.WP_QA_DIR||'wp-qa')
  const prefix=process.env.WP_QA_DIR==='wp66'?'wp66-':'wp-'
  const qa=JSON.parse(await readFile(qaDir+'/result.json'))
  const password=await readFile(qaDir+'/login.txt','utf8')
  const hasHero="!!document.querySelector('.ab-hero h1')"
  await goto(root,hasHero)
  await wait("document.querySelector('.ab-hero img')?.naturalWidth>0")
  assert.equal(await js("document.querySelectorAll('.ab-service-query li').length"),4)
  await js("document.querySelector('.ab-consent:not([hidden]) button')?.click();document.querySelector('.ab-controls button:nth-child(2)').click();document.querySelector('.ab-faq summary').click()")
  assert.ok(await js("document.querySelector('.ab-faq details').open"))
  await js("document.querySelector('.ab-controls button').click()");await capture(prefix+'front')
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
  assert.ok(await js("document.documentElement.scrollWidth<=innerWidth"))
  await capture(prefix+'mobile')
  await call('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false})
  await goto(root+'/wp-login.php',"!!document.querySelector('#user_login')")
  await js(`document.getElementById('user_login').value='admin';document.getElementById('user_pass').value=${JSON.stringify(password)};document.getElementById('loginform').requestSubmit()`)
  await wait("!!document.querySelector('#wpadminbar')")
  const editor=id=>root+'/wp-admin/post.php?post='+id+'&action=edit'
  const ready="window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0"
  const flat="(function flatten(bs){return bs.flatMap(b=>[b,...flatten(b.innerBlocks)])})"
  const roots="wp.data.select('core/block-editor').getBlocks()"
  await goto(editor(qa.id),ready)
  const invalid=await js(flat+"("+roots+").filter(b=>!b.isValid).map(b=>({name:b.name,issues:b.validationIssues.map(i=>String(i.args))}))")
  assert.deepEqual(invalid,[])
  assert.ok(await js(flat+'('+roots+").filter(b=>b.name==='core/image').every(b=>Number.isInteger(b.attributes.id)&&b.attributes.id>0)"))
  const changed=await js(`(async()=>{
    const groups=${roots}
    for(const group of groups){
      const field=${flat}(group.innerBlocks).find(b=>b.name==='core/heading'||b.name==='core/paragraph')
      wp.data.dispatch('core/block-editor').updateBlockAttributes(field.clientId,{content:'QA '+group.attributes.anchor})
      if(group.attributes.anchor==='home-faq'){
        const details=${flat}(group.innerBlocks).find(b=>b.name==='core/details')
        wp.data.dispatch('core/block-editor').updateBlockAttributes(details.clientId,{summary:'Domanda QA'})
      }
    }
    await wp.data.dispatch('core/editor').savePost()
    return groups.map(b=>b.attributes.anchor)
  })()`)
  assert.equal(changed.length,9)
  await goto(editor(qa.id),ready)
  await wait(`${flat}(${roots}).filter(b=>String(b.attributes.content).startsWith('QA home-')).length===9`)
  const nonceRejection=await js(`fetch('/wp-admin/tools.php?page=alphabeta-pages',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'_wpnonce=invalid'}).then(async r=>({status:r.status,url:r.url,text:new DOMParser().parseFromString(await r.text(),'text/html').body.innerText.slice(-500)}))`)
  assert.ok(nonceRejection.status===403 || /link you followed has expired/i.test(nonceRejection.text),JSON.stringify(nonceRejection))
  await capture(prefix+'gutenberg')
  // Return the homepage copy to its initial state via the saved revision after testing.
  const latest=await js(`wp.apiFetch({path:'/wp/v2/pages/'+${qa.id}+'/revisions?per_page=10&context=edit'}).then(rows=>rows.find(r=>r.content.raw.includes('Rossi Autocarrozzeria')&&!r.content.raw.includes('QA home-'))?.content.raw)`)
  assert.ok(latest)
  await js(`wp.apiFetch({path:'/wp/v2/pages/'+${qa.id},method:'POST',data:{content:${JSON.stringify(latest)}}}).then(()=>true)`)
  await goto(editor(qa.service),ready)
  const newTitle='Lamiera QA verificata'
  await js(`wp.data.dispatch('core/editor').editPost({title:${JSON.stringify(newTitle)}});wp.data.dispatch('core/editor').savePost().then(()=>true)`)
  for(const url of [root,root+'/?page_id='+qa.directory,root+'/?page_id='+qa.service]){
    await goto(url,"document.body?.innerText.includes('Lamiera QA verificata')")
    assert.ok(await js("!document.body?.innerText.includes('Riparazione lamiera')"))
  }
  await goto(editor(qa.id),ready)
  for(const part of ['header','footer']){
    const id=qa.theme+'//'+part
    await js(`(async()=>{const path='/wp/v2/template-parts/'+${JSON.stringify(id)};const p=await wp.apiFetch({path:path+'?context=edit'});const marker='QA '+${JSON.stringify(part)};if(!p.content.raw.includes(marker))await wp.apiFetch({path,method:'POST',data:{content:p.content.raw+'<!-- wp:paragraph --><p>'+marker+'</p><!-- /wp:paragraph -->'}})})()`)
  }
  await goto(root,"document.body?.innerText.includes('QA footer') && document.body?.innerText.includes('QA header')")
  await goto(root+'/?page_id='+qa.estimate,"!!document.querySelector('.ab-request')")
  await js("const f=document.querySelector('.ab-request');f.elements.name.value='WP QA';f.elements.phone.value='00000000';f.elements.description.value='WordPress disposable acceptance';f.elements.consent.checked=true;f.requestSubmit()")
  await wait("document.querySelector('.ab-request [role=status]')?.textContent.includes('Ricevuta nel registro di prova')")
  await capture(prefix+'delivery')
  await goto('http://127.0.0.1:9588/?page_id='+qa.estimate,"document.body?.innerText.includes('Invio non disponibile')")
  assert.equal(await js("document.querySelector('.ab-request')===null"),true)
  // The WordPress updater replaces theme files. Exercise its real upload and overwrite flow.
  await goto(root+'/wp-admin/theme-install.php?upload',"!!document.querySelector('#themezip')")
  const {result:upload}=await call('Runtime.evaluate',{expression:"document.querySelector('#themezip')"})
  assert.ok(upload.objectId,'WordPress theme upload control')
  await call('DOM.setFileInputFiles',{objectId:upload.objectId,files:[path.resolve(qaDir,'theme.zip')]})
  await js("document.querySelector('#themezip').form.requestSubmit()")
  await wait("!!document.querySelector('a.update-from-upload-overwrite')")
  await js("document.querySelector('a.update-from-upload-overwrite').click()")
  await wait("document.body?.innerText.includes('successfully')")
  await goto(root,"document.body?.innerText.includes('Lamiera QA verificata') && document.body?.innerText.includes('QA footer') && document.body?.innerText.includes('QA header')")
  const installedVersion=await js("new URL(document.querySelector('#alphabeta-recipe-css').href).searchParams.get('ver')")
  await goto(root+'/?page_id='+qa.estimate+'#service=lamiera',"document.querySelector('.ab-request [name=service]')?.value==='lamiera'")
  // Check the newly installed release's admin rejection before removing acceptance-only labels.
  await goto(editor(qa.id),ready)
  const newNonceStatus=await js("fetch('/wp-admin/tools.php?page=alphabeta-pages',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'_wpnonce=invalid'}).then(r=>r.status)")
  assert.equal(newNonceStatus,403)
  for(const part of ['header','footer']){
    await js(`(async()=>{const path='/wp/v2/template-parts/'+${JSON.stringify(qa.theme+'//'+part)};const p=await wp.apiFetch({path:path+'?context=edit'});const marker='<!-- wp:paragraph --><p>QA '+${JSON.stringify(part)}+'</p><!-- /wp:paragraph -->';await wp.apiFetch({path,method:'POST',data:{content:p.content.raw.replace(marker,'')}})})()`)
  }
  await js(`wp.apiFetch({path:'/wp/v2/pages/'+${qa.service},method:'POST',data:{title:'Riparazione lamiera'}}).then(()=>true)`)
  await goto(root,"!!document.querySelector('.ab-hero h1') && !document.body.innerText.includes('QA header')")
  await js("document.querySelector('.ab-controls button').click()")
  await capture(prefix+'final-desktop')
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
  await capture(prefix+'final-mobile')
  const result={product,...qa,installedVersion,nonceStatus:newNonceStatus,validGroups:changed,serviceRename:true,sharedParts:true,upgrade:true,sinkReceived:true,unconfigured:true}
  await writeFile(state+'/smoke/'+prefix+'results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result))
}

export async function portableSmoke({state,config,js,wait,goto,call,capture,product}){
  assert.ok(state.endsWith('/portability-qa'))
  const id=(await readFile(state+'/rossi-project','utf8')).trim()
  const live=config.SiteOrigin+'/s/'+id+'/'
  const local='http://127.0.0.1:9585'
  for(const [label,url] of [['Hosted',live+'#estimate'],['HTML',local+'/'+(process.env.QA_HTML_DIR||'on')+'/estimate.html']]){
    await goto(url,"!!document.querySelector('#description') && document.body?.innerText.includes('Modulo di prova')")
    for(const [key,value] of Object.entries({name:label+' QA',phone:'00000000',brand:'QA',model:'QA',description:label+' disposable acceptance'})){
      await js(`document.getElementById('${key}').focus()`);await call('Input.insertText',{text:value})
    }
    await js("const sel=document.getElementById('service');sel.value='altro';sel.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('main input[type=checkbox]').click();document.querySelector('main form').requestSubmit()")
    await wait("document.querySelector('h1')?.textContent==='Ricevuta nel registro di prova'")
    await capture(label.toLowerCase()+'-delivery')
  }
  await call('Network.enable')
  await call('Network.setBlockedURLs',{urls:['*alphabeta.localhost*']})
  await goto(local+'/off/estimate.html',"document.body?.innerText.includes('Invio non disponibile')")
  await goto(local+'/off/index.html',"!!document.querySelector('#home-hero')")
  await js("document.querySelector('#home-services [data-item-id=lamiera]').click()")
  await wait("document.querySelector('main h1')?.textContent==='Riparazione lamiera'")
  await js('history.back()');await wait("!!document.querySelector('#home-hero')")
  await js('history.forward()');await wait("document.querySelector('main h1')?.textContent==='Riparazione lamiera'")
  await goto(local+'/off/services.html',"document.querySelectorAll('main [data-item-id]').length>0 || !!document.querySelector('main h1')")
  assert.ok(await js("!performance.getEntriesByType('resource').some(r=>r.name.includes('alphabeta.localhost'))"))
  for(const service of ['lamiera','verniciatura','pdr','cristalli']){
    await goto(local+'/off/service-'+service+'.html',"!!document.querySelector('main figure img') && document.querySelector('main figure img').naturalWidth>0")
    assert.ok(await js("document.title.includes(document.querySelector('main h1').textContent)"))
  }
  await goto(local+'/off/index.html',"!!document.querySelector('#home-services')")
  await js("document.querySelector('#home-faq button').click();document.querySelector('#home-gallery button').click();document.querySelector('[aria-label=\"Slide 2\"]').click()")
  await wait("!!document.querySelector('#home-faq dd')&&document.querySelectorAll('#home-gallery figure').length===12 && document.querySelector('[aria-label=\"Slide 2\"]').getAttribute('aria-selected')==='true'")
  await call('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true})
  assert.ok(await js("document.documentElement.scrollWidth<=innerWidth"))
  await js("document.querySelector('[aria-label=\"Apri menu\"]').click()")
  await wait("!!document.querySelector('[aria-label=\"Menu mobile\"]')")
  await capture('static-mobile')
  const result={product,fourStaticServicePages:true,staticInteractions:true,hosted:true,html:true,standaloneUnconfigured:true,backForward:true}
  await writeFile(state+'/smoke/form-results.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result))
}

export async function exchangeSmoke({state,origin,config,js,wait,goto,call,product}){
  assert.ok(state.endsWith('/portability-qa'))
  const source=(await readFile(state+'/rossi-project','utf8')).trim()
  const base='/api/projects/'
  const backup=await js(`fetch('${base+source}/export/project').then(r=>r.json())`)
  await goto(origin,"!!document.getElementById('restore')")
  const {result}=await call('Runtime.evaluate',{expression:"document.querySelector('#restore [type=file]')"})
  await call('DOM.setFileInputFiles',{objectId:result.objectId,files:[path.resolve(state,'wp-qa/project.json')]})
  await js("document.getElementById('restore').requestSubmit()")
  await wait("location.hash.startsWith('#project-')")
  const id=await js("location.hash.slice(9)")
  assert.ok(id!==source && id.length===48)
  const snapshot=await js(`fetch('${base+id}/export/project').then(r=>r.json())`)
  const doc=await js(`fetch('${base+id}').then(r=>r.json())`)
  if(doc.revision===1)assert.deepEqual(snapshot.snapshot.website,backup.snapshot.website)
  const post=(path,data)=>js(`fetch(${JSON.stringify(base+id+path)},{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(${JSON.stringify(data)})}).then(async r=>[r.status,await r.json()])`)
  const hide='QA_HIDDEN_COPY_CANARY',draft='QA_DRAFT_COPY_CANARY'
  if(doc.revision===1){
    assert.equal((await post('/editor/save',{baseRevision:1,edits:[{page:'home',section:'home-hours',operation:'text',key:'title',value:hide},{page:'home',section:'home-hours',operation:'visibility'}]}))[0],200)
    assert.equal((await post('/publish',{baseRevision:2}))[0],200)
    assert.equal((await post('/editor/save',{baseRevision:2,edits:[{page:'home',section:'home-hero',operation:'text',key:'title',value:draft}]}))[0],200)
  }
  await goto(config.SiteOrigin+'/s/'+id+'/',"document.querySelector('main h1')?.textContent==='Rossi Autocarrozzeria'")
  assert.ok(await js(`!document.documentElement.outerHTML.includes('${hide}')&&!document.documentElement.outerHTML.includes('${draft}')`))
  await goto(origin,"!!document.getElementById('projects')")
  const cookie=(await call('Network.getCookies',{urls:[origin]})).cookies.find(c=>c.name==='alphabeta_session')
  const {request}=await import('node:http')
  const {execFileSync}=await import('node:child_process')
  for(const format of ['html','wordpress']){
    const u=new URL(origin)
    const archive=await new Promise((resolve,reject)=>request({host:'127.0.0.1',port:u.port,path:base+id+'/export/'+format,headers:{Host:u.host,Cookie:cookie.name+'='+cookie.value}},r=>{
      if(r.statusCode!==200){r.resume();reject(Error(String(r.statusCode)));return}
      const chunks=[];r.on('data',b=>chunks.push(b));r.on('end',()=>resolve(Buffer.concat(chunks)))
    }).on('error',reject).end())
    const filename=path.resolve(state,'smoke/privacy-'+format+'.zip')
    await writeFile(filename,archive)
    execFileSync('python3',['-c',`import sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
 data=[z.read(n) for n in z.namelist()]
 assert all(b'QA_HIDDEN_COPY_CANARY' not in b and b'QA_DRAFT_COPY_CANARY' not in b for b in data)
 assert any(b'Rossi Autocarrozzeria' in b for b in data)`,filename])
  }
  const secret=await readFile(state+'/reader.txt','utf8')
  await js("document.querySelector('form[action=\"/logout\"]').requestSubmit()")
  await wait("!!document.querySelector('input[name=password]')")
  await js(`document.querySelector('[name=user]').value='qa-reader';document.querySelector('[name=password]').value=${JSON.stringify(secret)};document.forms[0].requestSubmit()`)
  await wait("!!document.getElementById('projects')")
  for(const suffix of ['','/export/project','/export/html','/export/wordpress','/revisions/1']){
    assert.equal(await js(`fetch('${base+id+suffix}').then(r=>r.status)`),404)
  }
  assert.equal(await js(`fetch('/api/projects/restore',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(${JSON.stringify(backup)})}).then(r=>r.status)`),422)
  const proof={product,source,restored:id,roundTrip:true,publishedRevision:2,head:3,hiddenAndDraftAbsent:true,crossTenantDenied:true}
  await writeFile(state+'/smoke/exchange-results.json',JSON.stringify(proof,null,2));console.log(JSON.stringify(proof))
}

export async function appearanceSmoke({state,config,js,wait,goto,call,product}){
  const id=(await readFile(state+'/rossi-project','utf8')).trim()
  const urls={hosted:config.SiteOrigin+'/s/'+id+'/',html:'http://127.0.0.1:9585/off/index.html',wp:'http://127.0.0.1:9587/',wp66:'http://127.0.0.1:9589/'}
  const metrics={}
  for(const width of [390,768,1440]){
    await call('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width===390})
    metrics[width]={}
    for(const [name,url] of Object.entries(urls)){
      await goto(url,"document.querySelector('#home-hero h1')?.textContent==='Rossi Autocarrozzeria'")
      await js("document.fonts.ready.then(()=>true)")
      const result=await js(`(async()=>{
        const hero=document.getElementById('home-hero'), title=hero.querySelector('h1')
        const images=[...hero.querySelectorAll('.ab-slides img,[data-part=slide] [style*=background-image]')].map(el=>el.src || el.style.backgroundImage.slice(5,-2))
        await Promise.all(images.map(src=>{const image=new Image();image.src=src;return image.decode()}))
        return {height:hero.offsetHeight,headlinePx:getComputedStyle(title).fontSize,font:getComputedStyle(title).fontFamily,overflow:document.documentElement.scrollWidth>innerWidth,photos:images.map(src=>new URL(src).pathname.split('/').pop())}
      })()`)
      assert.equal(result.height,712,name+' Hero height');assert.ok(!result.overflow,name+' horizontal overflow')
      assert.match(result.font,/Outfit/);assert.equal(result.photos.length,3)
      for(const [i,stem] of ['lobby-officina','in-officina-rossi','revisione-auto-01'].entries())assert.ok(result.photos[i].startsWith(stem),result.photos[i])
      metrics[width][name]=result
    }
    assert.equal(metrics[width].wp.headlinePx,metrics[width].hosted.headlinePx)
    assert.equal(metrics[width].wp66.headlinePx,metrics[width].hosted.headlinePx)
    assert.equal(metrics[width].html.headlinePx,metrics[width].hosted.headlinePx)
  }
  await writeFile(state+'/smoke/appearance-results.json',JSON.stringify({product,metrics},null,2))
  console.log('Matched Hero height, responsive headline size, font and all three source photos across four outputs at 390, 768 and 1440 pixels.')
}

export async function partsSmoke({state,js,wait,goto,capture,product}){
  const dir=process.env.WP_QA_DIR || 'wp-qa',root='http://127.0.0.1:'+(process.env.WP_QA_PORT || '9587')
  assert.ok(state.endsWith('/portability-qa') || state.endsWith('/unified-qa') && ({'quality-release':'9695','commercial-release':'9721','commercial-wp66':'9723'}[dir]===root.split(':').pop()))
  const qa=JSON.parse(await readFile(state+'/'+dir+'/result.json'))
  const pw=await readFile(state+'/'+dir+'/login.txt','utf8')
  await goto(root+'/wp-login.php',"!!document.querySelector('#user_login')")
  await js(`document.querySelector('#user_login').value='admin';document.querySelector('#user_pass').value=${JSON.stringify(pw)};document.querySelector('#loginform').requestSubmit()`)
  await wait("!!document.querySelector('#wpadminbar')")
  for(const part of ['header','footer']){
    const id=qa.theme+'//'+part
    const url=root+'/wp-admin/site-editor.php?postType=wp_template_part&postId='+encodeURIComponent(id)+'&canvas=edit'
    const ready="window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0"
    await goto(url,ready)
    const source=await js("wp.data.select('core/editor').getCurrentPostType()")
    assert.equal(source,'wp_template_part')
    const marker='Verifica parte '+part
    // Append and save with the Site Editor's block and entity stores.
    await js(`(async()=>{const d=wp.data.dispatch('core/block-editor');d.insertBlocks(wp.blocks.createBlock('core/paragraph',{content:${JSON.stringify(marker)}}));await wp.data.dispatch('core/editor').savePost()})()`)
    await goto(root,`document.body?.innerText.includes(${JSON.stringify(marker)})`)
    await goto(url,ready)
    const found=await js(`wp.data.select('core/block-editor').getBlocks().find(b=>String(b.attributes.content)===${JSON.stringify(marker)})?.clientId`)
    assert.ok(found)
    if(part==='footer')await capture(dir+'-site-editor')
    await js(`wp.data.dispatch('core/block-editor').removeBlock(${JSON.stringify(found)});wp.data.dispatch('core/editor').savePost().then(()=>true)`)
    await goto(root,`!!document.querySelector('.ab-hero')&&!document.body.innerText.includes(${JSON.stringify(marker)})`)
  }
  let layoutEditSaveReload, ownerStyleMediaAndLink
  if(dir.startsWith('fidelity')){
    const editor=root+'/wp-admin/post.php?post='+qa.id+'&action=edit'
    const ready="window.wp?.data?.select?.('core/block-editor')?.getBlocks?.()?.length>0"
    await goto(editor,ready)
    const page='/wp/v2/pages/'+qa.id
    const saved=await js(`wp.apiFetch({path:'${page}?context=edit'}).then(p=>p.content.raw)`)
    try {
      await js("document.querySelector('.components-modal__header button[aria-label=Close]')?.click();wp.data.dispatch('core/edit-post').openGeneralSidebar('edit-post/block');wp.data.dispatch('core/block-editor').selectBlock(wp.data.select('core/block-editor').getBlocks().find(b=>b.attributes.anchor==='home-services').clientId);true")
      const control="[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='two-column'))"
      await wait('!!('+control+')')
      await js(`const select=${control};select.value='two-column';select.dispatchEvent(new Event('change',{bubbles:true}))`)
      await wait("wp.data.select('core/block-editor').getSelectedBlock()?.attributes.className.includes('ab-two-column')")
      const mediaURL=await js(`(()=>{
        const store=wp.data.select('core/block-editor'),dispatch=wp.data.dispatch('core/block-editor')
        const flatten=blocks=>blocks.flatMap(b=>[b,...flatten(b.innerBlocks)])
        const blocks=flatten(store.getBlocks())
        const heading=blocks.find(b=>b.name==='core/heading'&&b.attributes.level===2)
        dispatch.updateBlockAttributes(heading.clientId,{style:{color:{text:'#164566'},typography:{fontSize:'31px'}}})
        const images=blocks.filter(b=>b.name==='core/image'),{id,url,alt}=images[1].attributes
        dispatch.updateBlockAttributes(images[0].clientId,{id,url,alt})
        dispatch.updateBlockAttributes(blocks.find(b=>b.name==='core/button').clientId,{url:'#home-services'})
        return url
      })()`)
      await js("wp.data.dispatch('core/editor').savePost().then(()=>true)")
      await goto(root,"!!document.querySelector('#home-services.ab-two-column')")
      assert.equal(await js("getComputedStyle(document.querySelector('#home-services .wp-block-post-template')).gridTemplateColumns.split(' ').length"),2)
      assert.ok(await js("(()=>{const s=getComputedStyle(document.querySelector('#home-hours h2'));return s.color==='rgb(22, 69, 102)'&&s.fontSize==='31px'})()"))
      assert.equal(await js("document.querySelector('.ab-slides img').src"),mediaURL)
      assert.equal(await js("document.querySelector('.ab-booking .wp-block-button a').hash"),'#home-services')
      ownerStyleMediaAndLink=true
      await goto(editor,ready)
      assert.ok(await js("wp.data.select('core/block-editor').getBlocks().some(b=>b.attributes.className.includes('ab-two-column'))"))
      layoutEditSaveReload=true
    } finally {
      await goto(editor,ready)
      await js(`wp.apiFetch({path:'${page}',method:'POST',data:{content:${JSON.stringify(saved)}}}).then(()=>true)`)
    }
  }
  const result={product,version:qa.version,headerEditSaveReload:true,footerEditSaveReload:true,layoutEditSaveReload,ownerStyleMediaAndLink}
  await writeFile(state+'/smoke/'+dir+'-parts.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result))
}
