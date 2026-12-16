const state=process.env.ALPHABETA_STATE || '.local'
import assert from 'node:assert/strict'
import {existsSync} from 'node:fs'
import {readFile,writeFile,mkdir,mkdtemp} from 'node:fs/promises'
import {createServer,request} from 'node:http'
import {execFileSync} from 'node:child_process'
import path from 'node:path'
export async function packageSmoke({origin,config,js,wait,goto,call,capture}){
 const dir=await mkdtemp(path.resolve(state+'/smoke/packages-'))
 const project=await readFile(state+'/mission2-project','utf8')
 const summary=await js(`fetch('/api/projects/${project}').then(r=>r.json())`)
 const published=await js(`fetch('/api/projects/${project}/revisions/${summary.publishedRevision}').then(r=>r.json())`)
 const title=published.pages.find(p=>p.slug==='home').sections.find(s=>s.type==='hero').content.title
 const brakeTitle=published.data.services.find(c=>c.id==='freni').name
 if(await js("!!document.getElementById('exchange')"))await goto(origin+'/#exchange',"!document.getElementById('exchange').hidden")
 const archive=path.resolve(state+'/smoke/import-fixture.zip')
 if(!existsSync(archive))execFileSync('python3',['-c',`import base64,sys,zipfile
with zipfile.ZipFile(sys.argv[1],'w') as z:
 z.writestr('index.html','<!doctype html><html><head><title>Workshop notes</title><link rel="stylesheet" href="media/site.css"></head><body><main><section><h1>Workshop notes</h1><p>Inspection checklist</p></section><article><a href="contact.html">Contact workshop</a><img src="media/photo.png" alt="Test image"></article></main></body></html>')
 z.writestr('contact.html','<!doctype html><html><head><title>Contact</title></head><body><section><h2>Contact workshop</h2><p>Contact information</p></section><a href="index.html">Home</a></body></html>')
 z.writestr('media/site.css','h1{color:#135724}')
 z.writestr('media/photo.png',base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ZEkAAAAASUVORK5CYII='))`,archive])
 const tree=await call('DOM.getDocument'),input=await call('DOM.querySelector',{nodeId:tree.root.nodeId,selector:'#import input[type=file]'})
 await call('DOM.setFileInputFiles',{nodeId:input.nodeId,files:[archive]})
 await js("document.querySelector('#packages').open=true;document.querySelector('#import [name=name]').value='Workshop notes import';document.querySelector('#import').requestSubmit()")
 await wait("document.querySelector('#status').textContent==='HTML project imported.'")
 const imported=await js("fetch('/api/projects').then(r=>r.json()).then(rows=>rows.find(p=>p.name==='Workshop notes import').projectId)")
 const getDoc=()=>js(`fetch('/api/projects/${imported}').then(r=>r.json())`)
 const d=await getDoc();const home=d.pages.find(p=>p.slug==='home')
 assert.deepEqual(home.sections.map(b=>b.type),['text','html'])
 await goto(origin+'/preview/'+imported+'/',"document.querySelector('img')?.naturalWidth===1")
 assert.equal(await js("getComputedStyle(document.querySelector('h1')).color"),'rgb(19, 87, 36)')
 await js("document.querySelector('a[href=\"contact.html\"]').click()");await wait("document.querySelector('h2')?.textContent==='Contact workshop'")
 await goto(origin+'/editor/'+imported,"!!document.querySelector('#canvas')?.contentDocument?.querySelector('h1')")
 await js("document.querySelector('[data-section=home-1]').click();let f=[...document.querySelectorAll('#inspector label')].find(l=>l.firstChild.textContent==='Heading').querySelector('textarea');f.value='Workshop notes edited';f.dispatchEvent(new Event('change'));queue.then(()=>true)")
 await js("document.getElementById('save').click();queue.then(()=>true)")
 assert.equal((await getDoc()).pages.find(p=>p.slug==='home').sections[0].content.title,'Workshop notes edited')
 await capture('builder-import-editor')
 const cookie=(await call('Network.getCookies',{urls:[origin]})).cookies.find(c=>c.name==='alphabeta_session')
 const download=async(id,format)=>{
  const bytes=await new Promise((resolve,reject)=>{const u=new URL(origin);const req=request({host:'127.0.0.1',port:u.port,path:'/api/projects/'+id+'/export/'+format,headers:{Host:u.host,Cookie:cookie.name+'='+cookie.value}},res=>{
    if(res.statusCode!==200){res.resume();return reject(Error('export HTTP '+res.statusCode))}
    const chunks=[];res.on('data',b=>chunks.push(b));res.on('end',()=>resolve(Buffer.concat(chunks)))
  });req.on('error',reject);req.end()})
  const dest=path.join(dir,id+'-'+format+'.zip');await writeFile(dest,bytes);return dest
 }
 const bundle=await download(project,'html');const extracted=path.join(dir,'site')
 await mkdir(extracted);execFileSync('python3',['-m','zipfile','-e',bundle,extracted])
 const server=createServer(async(req,res)=>{
   const rel=req.url.split('?')[0].slice(1)||'index.html'
   if(rel.includes('..')){res.writeHead(404).end();return}
   try{const b=await readFile(path.join(extracted,rel));const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.jpg':'image/jpeg','.woff2':'font/woff2','.svg':'image/svg+xml'}
    res.writeHead(200,{'Content-Type':types[path.extname(rel)]||'application/octet-stream'}).end(b)}catch{res.writeHead(404).end()}
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 try{
  await goto('http://127.0.0.1:'+server.address().port+'/',`document.querySelector('h1')?.textContent===${JSON.stringify(title)}`)
  await wait("document.querySelectorAll('#home-hero [style*=background-image]').length===3")
  assert.ok(await js("Promise.all([...document.querySelectorAll('#home-hero [style*=background-image]')].map(async el=>{const img=new Image();img.src=el.style.backgroundImage.slice(5,-2);await img.decode();return img.naturalWidth>0})).then(r=>r.length===3&&r.every(Boolean))"))
  assert.ok(await js("performance.getEntriesByType('resource').filter(r=>r.name.includes('alphabeta.localhost')).length===0"))
  await js("document.querySelector('#home-services [data-item-id=freni]').click()");await wait(`document.querySelector('h1')?.textContent===${JSON.stringify(brakeTitle)}`)
 }finally{server.closeAllConnections();server.close()}
 console.log(JSON.stringify({imported,bundle,verified:['ZIP import','recognized text edit + save','preserved region','local CSS and image','relative navigation','extracted independent HTML','exported photos and service detail']}))
}
