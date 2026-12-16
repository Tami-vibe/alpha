import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
await build({entryPoints:['src/motion/ColophonSignal.ts'],outfile:'assets/motion/colophon-signal.js',bundle:true,format:'esm',target:'es2020',sourcemap:true,minify:true});
const signalHash=createHash('sha256').update(await readFile(new URL('../assets/motion/colophon-signal.js',import.meta.url))).digest('hex').slice(0,12);
await build({entryPoints:['src/experiments/particle-morph/index.ts'],outfile:'assets/motion/particle-morph.js',bundle:true,format:'esm',target:'es2020',sourcemap:true,minify:true});
const morphHash=createHash('sha256').update(await readFile(new URL('../assets/motion/particle-morph.js',import.meta.url))).digest('hex').slice(0,12);
await build({entryPoints:['src/motion/preview.ts'],outfile:'assets/motion/alpha-motion.js',define:{__PARTICLE_MORPH_URL__:JSON.stringify('/assets/motion/particle-morph.js?v='+morphHash),__COLOPHON_SIGNAL_URL__:JSON.stringify('/assets/motion/colophon-signal.js?v='+signalHash)},bundle:true,format:'iife',target:'es2020',sourcemap:true,minify:true});
await build({entryPoints:['src/motion/verification.ts'],outfile:'assets/motion/verification.js',bundle:true,format:'iife',target:'es2020',sourcemap:true,minify:true});

// Source-owned adapter for the legacy prebuilt React page. Keep insertion reproducible.
const pagePath=new URL('../index.html',import.meta.url);
let page=await readFile(pagePath,'utf8');
const bundlePath=new URL('../assets/app/legacy-app.js',import.meta.url);
let bundle=await readFile(bundlePath,'utf8');
bundle=bundle.replace(/\/\* alpha-particle-morph:start \*\/[\s\S]*?\/\* alpha-particle-morph:end \*\//,'');
bundle=bundle.replace('(0,Bu.jsx)(AlphaParticleMorphStudy,{})','');
// Clean up the separator left by the previous generated child.
bundle=bundle.replace('(0,Bu.jsx)(a4,{}),,(0,Bu.jsx)(u4,{})','(0,Bu.jsx)(a4,{}),(0,Bu.jsx)(u4,{})');
const insertion='(0,Bu.jsx)(a4,{}),(0,Bu.jsx)(u4,{})';
if(!bundle.includes(insertion)||!bundle.includes('function f4(){'))throw Error('Colophon adapter anchors changed; update bridge.js before building.');
const adapter=await readFile(new URL('../src/experiments/particle-morph/bridge.js',import.meta.url),'utf8');
const { transform }=await import('esbuild');
const compiled=await transform(adapter,{minify:true,target:'es2020'});
bundle=bundle.replace('function f4(){',`/* alpha-particle-morph:start */${compiled.code}/* alpha-particle-morph:end */function f4(){`);
bundle=bundle.replace(insertion,'(0,Bu.jsx)(a4,{}),(0,Bu.jsx)(AlphaParticleMorphStudy,{}),(0,Bu.jsx)(u4,{})');
const motionHash=createHash('sha256').update(await readFile(new URL('../assets/motion/alpha-motion.js',import.meta.url))).digest('hex').slice(0,12);
page=page.replace(/src="\/assets\/motion\/alpha-motion\.js(?:\?v=[^"]*)?"/,`src="/assets/motion/alpha-motion.js?v=${motionHash}"`);
if(bundle!==await readFile(bundlePath,'utf8')) await writeFile(bundlePath,bundle);
await writeFile(pagePath,page);
