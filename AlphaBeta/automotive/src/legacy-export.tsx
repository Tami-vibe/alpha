// Private renderer entry. Only serialized HTML travels to the downloaded website.
import {readFileSync} from 'node:fs'
import {renderToStaticMarkup} from 'react-dom/server'
import App from './App'
import {applyDocument,site} from './lib/document'
import {SERVICES,COMUNI,refreshShop} from './data/shop'
import type {Page,NavParams} from './router'

applyDocument(JSON.parse(readFileSync(0,'utf8')))
refreshShop()
const pages:Record<string,string>={}
function render(file:string,page:string,params:NavParams={}){
  const renderPage=(extra:NavParams)=>renderToStaticMarkup(<App staticPage={page as Page} staticParams={{...params,...extra}}/>)
  pages[file]=renderPage({})
  if(page==='estimate')pages['estimate-saved.html']=renderPage({receipt:'yes'})
}
for(const page of site.pages){
  if(page.slug==='service-detail' && SERVICES.length){
    for(const service of SERVICES)render('service-'+service.id+'.html',page.slug,{id:service.id})
    pages['service-detail.html']=pages['service-'+SERVICES[0].id+'.html']
  }else{
    render((page.slug==='home'?'index':page.slug)+'.html',page.slug)
    if(page.slug==='legal')render('legal-en.html',page.slug,{language:'en'})
    if(page.slug==='comune-detail')COMUNI.forEach((comune,i)=>render('comune-'+(i+1)+'.html',page.slug,{comune}))
  }
}
if(!pages['sitemap.html'])render('sitemap.html','sitemap')
render('404.html','404')
process.stdout.write(JSON.stringify(pages))
