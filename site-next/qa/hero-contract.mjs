/** Browser-adapter regression suite. No runtime dependency added.
 * Run with a Playwright-compatible page and browser context; screenshot callback
 * can persist browser-native bytes. The connected-browser adapter uses the same
 * evaluate function and assertions. Run against a Vite dev or preview server.
 */
export const routes = ['capabilities','technology','approach','company','products','institutions','data-security','accessibility','investors','contact','privacy','cookies','colophon','brand-identity'];
export const viewports = [{width:1440,height:900},{width:768,height:1024},{width:390,height:844}];
export function measureHero() {
 const e=document.querySelector('.hero-eyebrow,.brand-intro .brand-label');
 const h=document.querySelector('main h1');
 const d=document.querySelector('.hero-description');
 const header=document.querySelector('body>header');
 const s=getComputedStyle(e);
 return {path:location.pathname,v:[innerWidth,innerHeight],fonts:document.fonts.status,
 header:header.getBoundingClientRect().height,position:getComputedStyle(header).position,
 gap:e.getBoundingClientRect().top-header.getBoundingClientRect().bottom,
 eh:h.getBoundingClientRect().top-e.getBoundingClientRect().bottom,
 hd:d?d.getBoundingClientRect().top-h.getBoundingClientRect().bottom:null,
 font:s.fontSize,line:s.lineHeight,tracking:s.letterSpacing,transform:s.transform,
 hfont:getComputedStyle(h).fontSize,x:e.getBoundingClientRect().left,
 overflow:document.documentElement.scrollWidth-innerWidth,
 bands:Array.from(document.querySelectorAll('.full-bleed-section')).map(x=>({left:x.getBoundingClientRect().left,right:x.getBoundingClientRect().right})),
 graphics:document.querySelectorAll('canvas,svg').length};
}
export function assertHero(m) {
 const fail=[];const near=(a,b)=>Math.abs(a-b)<=2;
 if(m.fonts!=='loaded')fail.push('fonts not loaded');
 if(!near(m.header,72)||m.position!=='fixed')fail.push('header geometry');
 if(!near(m.gap,80))fail.push('header-to-eyebrow');
 if(m.font!=='12px'||m.line!=='16px'||m.tracking!=='2.16px')fail.push('eyebrow type');
 if(m.transform!=='none'&&m.transform!=='matrix(1, 0, 0, 1, 0, 0)')fail.push('eyebrow transform');
 if(m.path!=='/brand-identity/'&&!near(m.eh,20))fail.push('eyebrow-to-title');
 if(m.hd!==null&&!near(m.hd,24))fail.push('title-to-description');
 if(m.overflow>0)fail.push('horizontal overflow');
 if(m.bands.some(b=>!near(b.left,0)||!near(b.right,m.v[0])))fail.push('boxed band');
 if(fail.length)throw new Error(`${m.path} ${m.v.join('x')}: ${fail.join(', ')}`);
}
export async function runHeroContract(page,baseURL='http://localhost:5173',capture=async()=>{}) {
 const results=[];
 for(const size of viewports){await page.setViewportSize(size);
  for(const route of routes){await page.goto(`${baseURL}/${route}/`);
   await page.evaluate(async()=>{await document.fonts.ready;});await page.waitForTimeout(600);
   const m=await page.evaluate(measureHero);assertHero(m);results.push(m);
   await capture(`${route}-${size.width}.jpg`,await page.screenshot());
  }
 }
 return results;
}
