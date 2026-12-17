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

// Run separately from the secondary-page type and spacing contract.
export async function runJourneyContract(page, baseURL='http://localhost:5173') {
  const root = page.locator('#journey');
  const settled = async progress => page.waitForFunction(target => {
    const story = document.querySelector('#journey');
    return story.dataset.overall && Math.abs(Number(story.dataset.overall)-target)<.002;
  }, progress, {timeout:10000});
  const labels = ['BUILT FOR BUSINESS','OWNERSHIP','ONE SYSTEM','OPERATED IN-HOUSE','LONG-TERM','ALPHA DIGITAL COMPANY'];
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(baseURL);
  await settled(0);
  if (await root.locator('.pm-copy').count() !== labels.length || await root.locator('.pm-settings').count())
    throw Error('Unexpected journey chapters or study controls');
  for (const step of [0,1,2,3,4,5,2,5]) {
    const target = (step+.69)/labels.length;
    await root.evaluate((el, value) => {
      const {top,height} = el.getBoundingClientRect();
      const start = parseFloat(getComputedStyle(el.querySelector('.pm-stage')).top);
      scrollTo({top:scrollY+top-start+(height-innerHeight+start)*value,behavior:'instant'});
    }, target);
    await settled(target);
    const active = root.locator('.pm-copy:not([inert])');
    const bounds = await active.boundingBox();
    if (!bounds || bounds.y < 72 || bounds.y+bounds.height > page.viewportSize().height ||
        await active.locator('small').innerText() !== labels[step] ||
        await root.locator('.pm-phase').innerText() !== `0${step+1} / 06` ||
        await page.evaluate(() => document.documentElement.scrollWidth > innerWidth))
      throw Error(`Chapter ${step+1} has incorrect copy, counter or bounds`);
  }
  const link = root.getByRole('link',{name:'Explore our products'});
  if (!await link.isVisible() || await link.getAttribute('href') !== '/products/') throw Error('Products link unavailable');
  await root.locator('.pm-replay').click();
  await settled(0);
  if (await root.locator('.pm-phase').innerText() !== '01 / 06' || await link.isVisible()) throw Error('Replay failed');
  await page.emulateMedia({reducedMotion:'reduce'});
  await root.locator('.pm-stage').waitFor({state:'detached'});
  if (await root.locator('article:visible').count() !== 6 || !await link.isVisible() || await root.locator('canvas').count())
    throw Error('Reduced motion must expose the entire story without WebGL');
}
