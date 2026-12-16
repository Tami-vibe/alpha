import { build, defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'
import {createHash} from 'node:crypto'
import library from '../platform/ui/sections.json' with {type:'json'}
import {transform, type Selector} from 'lightningcss'

import {readdirSync,readFileSync,writeFileSync} from 'node:fs'

function scopedCSS(filename:string,styles:string){
  return transform({filename,code:Buffer.from(styles),minify:true,visitor:{
      Selector(selector) {
        // A zero-specificity boundary also matches rules whose subject is the HTML root.
        const root: Selector=[{type:'class',name:'ab-website'}]
        const boundary: Selector=[{type:'pseudo-class',kind:'where',selectors:[root,[...root,{type:'combinator',value:'descendant'},{type:'universal'}]]}]
        const pseudo=selector.findIndex(component=>component.type==='pseudo-element')
        const i=pseudo===-1?selector.length:pseudo
        return [...selector.slice(0,i),...boundary,...selector.slice(i)]
      }
  }}).code.toString()
}

export default defineConfig(({isSsrBuild})=>({
  build: { emptyOutDir: true, license: { fileName: 'licenses/bundled-dependencies.md' } },
  plugins: [{
    name: 'trim-sections-json',
    load(id) {
      if (path.resolve(id.split('?')[0]) !== path.resolve(import.meta.dirname, '../platform/ui/sections.json')) return null
      const trimmed = {
        chiavariControls: library.chiavariControls,
        serviceCardCopy: library.serviceCardCopy,
        serviceIncludesPhotos: library.serviceIncludesPhotos,
        chiavariServiceLayouts: library.chiavariServiceLayouts,
        workshopLayouts: library.workshopLayouts,
        sections: Object.fromEntries(Object.entries(library.sections).map(([k, v]) => [k, { layouts: v.layouts }])),
        socialNetworks: Object.fromEntries(Object.entries(library.socialNetworks).map(([k, v]) => [k, { label: v.label, path: v.path, fill: v.fill, color: (v as { color?: string }).color }])),
        buttonIcons: Object.fromEntries(Object.entries(library.buttonIcons).map(([k, v]) => [k, { path: v.path }])),
        automotiveIcons: Object.fromEntries(Object.entries(library.automotiveIcons).map(([k, v]) => [k, { path: v.path }])),
      }
      return JSON.stringify(trimmed)
    },
  }, {
    name: 'trim-phosphor-weights',
    transform(code, id) {
      if (!id.includes('@phosphor-icons/react/dist/defs/') || !id.endsWith('.es.js')) return null
      return code.replace(/  \[\n    "(fill|light|thin)",[\s\S]*?\n  \],?/g, '')
    },
  }, isSsrBuild && {name:'static-map-import', enforce:'pre',resolveId(id){if(id==='leaflet')return '\0static-map'},load(id){if(id==='\0static-map')return 'export default {}'}},react(), tailwindcss(), {name:'portable-location-assets', async writeBundle(output,bundle){
    if(!isSsrBuild && output.dir){
      const sheet=Object.values(bundle).find(asset=>asset.type==='asset' && /^assets\/index-[^/]+\.css$/.test(asset.fileName))
      if(!sheet || sheet.type!=='asset')throw Error('Missing Automotive stylesheet')
      writeFileSync(path.join(output.dir,'assets/legacy-layout.css'),scopedCSS(sheet.fileName,Buffer.from(sheet.source).toString()))
    }
    if(!isSsrBuild && output.dir)await build({build:{ssr:'src/legacy-export.tsx',outDir:path.join(output.dir,'private'),copyPublicDir:false,rollupOptions:{output:{entryFileNames:'legacy-export.mjs'}}},ssr:{noExternal:true}})
  }, generateBundle(){
    if(isSsrBuild)return
    const sources=['../recipes/automotive-layout.css','../platform/ui/accent-scale.css','../platform/wp/recipe-icons.css','../platform/wp/native.css']
    const styles=sources.map(file=>readFileSync(path.resolve(import.meta.dirname,file),'utf8')).join('\n')
    this.emitFile({type:'asset',fileName:'assets/site-layout.css',source:scopedCSS('site-layout.css',styles)})
    // Package Pulse's verified municipal layers independently. A customer ZIP only needs its selected province.
    const pulse=path.resolve(import.meta.dirname,'data/pulse-italy')
    const manifest=JSON.parse(readFileSync(path.join(pulse,'boundary-manifest.json'),'utf8')) as {files:{name:string;hash:string}[]}
    for(const [province,[id]] of Object.entries(library.pulseProvinces)){
      const name='municipalities-'+id+'.json'
      const source=readFileSync(path.join(pulse,'boundaries',name))
      if(createHash('sha256').update(source).digest('hex')!==manifest.files.find(f=>f.name===name)?.hash)throw Error('Pulse boundary checksum mismatch: '+name)
      this.emitFile({type:'asset',fileName:'assets/pulse-it-'+province+'.json',source})
    }
    const files:Record<string,string>={'workshop-photography.txt':'public/licenses/workshop-photography.txt','map-leaflet.js':'node_modules/leaflet/dist/leaflet.js','map-leaflet.css':'node_modules/leaflet/dist/leaflet.css','map-location.mjs':'src/lib/location.js'}
    for(const name of readdirSync(path.resolve(import.meta.dirname,'src/assets')).filter(n=>n.startsWith('stock-')&&n.endsWith('.jpg')))files[name]='src/assets/'+name
    for(const [name,file] of Object.entries(files)){
      const filename=path.resolve(import.meta.dirname,file)
      const bytes=readFileSync(filename)
      const source=name==='map-leaflet.css'?bytes.toString().replace(/url\((["']?)(images\/[\w-]+\.png)\1\)/g,(_,quote,imagePath)=>
        'url(data:image/png;base64,'+readFileSync(path.join(path.dirname(filename),imagePath)).toString('base64')+')'
      ):bytes
      this.emitFile({type:'asset',fileName:'assets/'+name,source})
    }
  }}],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 8765,
    strictPort: true,
  },
}))
