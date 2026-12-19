/** Browser-adapter regression suite. No runtime dependency added.
 * Run with a Playwright-compatible page and browser context; screenshot callback
 * can persist browser-native bytes. The connected-browser adapter uses the same
 * evaluate function and assertions. Run against a Vite dev or preview server.
 */
export const routes = ['capabilities','technology','approach','alpha','pulse','institutions','data-security','accessibility','investors','contact','privacy','cookies','colophon','brand-identity','credits'];
export const viewports = [{width:1440,height:900},{width:768,height:1024},{width:390,height:844}];
export function measureHero() {
 const h=document.querySelector('main h1');
 const features={
  '/alpha/':'.identity-art',
  '/approach/':'#examples summary',
  '/technology/':'.tech-layers [role="tab"][aria-selected="true"]',
  '/pulse/':'.market-sample .reading',
  '/credits/':'#portrait'
 };
 const feature=features[location.pathname];
 const e=feature?h:document.querySelector('.hero-eyebrow,.brand-intro .brand-label');
 const visible=el=>!!el?.getClientRects().length && getComputedStyle(el).visibility==='visible';
 const d=document.querySelector('.hero-description');
 const header=document.querySelector('body>header');
 const s=getComputedStyle(e);
 return {path:location.pathname,v:[innerWidth,innerHeight],fonts:document.fonts.status,
 feature, ready:visible(h)&&(!feature||visible(document.querySelector(feature))),
 accounts:location.pathname==='/pulse/'
   ? ['login','register'].every(key=>visible(header.querySelector('a[href="/pulse/#'+key+'"]')))
   : !header.querySelector('[data-session-link]') && visible(header.querySelector('a[href="/pulse/"]')),
 directory:!document.querySelector('footer a[href^="/colophon"],a[download],a[href*=".xls" i],a[href*=".csv" i],a[href*=".zip" i],a[href*=".pdf" i]') &&
   !document.querySelector('a[href="/products/"]') && !document.querySelector('a[href="/billing/"]') && !!document.querySelector('footer a[href="/contact/"]'),
 shell:[header,document.querySelector('body>footer.alpha-footer')].every(el=>Math.abs(el?.getBoundingClientRect().width-innerWidth)<2),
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
 if(!m.shell||!m.accounts)fail.push('shared navigation and account access');
 if(!m.directory)fail.push('unexpected directory links');
 if(!m.ready)fail.push('missing heading or feature');
 if(m.feature) {
  if(m.gap<0||m.gap>=m.v[1]-m.header)fail.push('heading outside viewport');
 } else {
  if(!near(m.gap,80))fail.push('header-to-eyebrow');
  if(m.font!=='12px'||m.line!=='16px'||m.tracking!=='2.16px')fail.push('eyebrow type');
  if(m.transform!=='none'&&m.transform!=='matrix(1, 0, 0, 1, 0, 0)')fail.push('eyebrow transform');
  if(m.path!=='/brand-identity/'&&!near(m.eh,20))fail.push('eyebrow-to-title');
  if(m.hd!==null&&!near(m.hd,24))fail.push('title-to-description');
 }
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
   if (size.width===1440) await inspectStory(page,route);
  }
 }
 return results;
}

// Check interactions after the opening frame is captured. No account or external
// application is needed. Use the published numbers rather than frozen fixtures.
async function inspectStory(page,route) {
  const check=(ok,message)=>{if(!ok)throw new Error(route+' '+message)};
  if(['alpha','contact','colophon','pulse'].includes(route)) {
    check(!/partnerships?|talk to alpha|start a project/i.test(await page.locator('main').textContent()),'retired invitation');
  }
  if(route==='approach') {
    await page.locator('#approach .approach-values:not([hidden]) [data-source]').waitFor({state:'attached'});
    const numbers=await page.locator('[data-amount]').evaluateAll(nodes=>
      nodes.map(n=>Number(n.textContent.replace(/[^\d.]/g,''))));
    const change=await page.locator('[data-delta]').textContent();
    check(numbers.length===2 && Number.parseFloat(change)===Number(((numbers[1]/numbers[0]-1)*100).toFixed(2)), 'change differs from displayed sales rates');
    const cases=page.locator('#examples details');
    const offers=['A doctor I can talk to','One deal','first route'];
    check((await page.locator('#market-example [data-unit]').textContent()).includes('annual rate'), 'vehicle sales units');
    check((await page.locator('#market-example [data-source]').textContent()).includes('Bureau of Economic Analysis'), 'vehicle data source');
    check(await cases.count()===offers.length, 'customer questions');
    for (const [i,offer] of offers.entries()) {
      const example=cases.nth(i), toggle=example.locator('summary');
      await toggle.press('Enter');
      check(await example.locator('.case-answer').isVisible(), 'opening an example');
      check((await example.locator('.case-offer').innerText()).includes(offer), 'offer for this customer');
      check(await example.locator('.case-result').isVisible(), 'outcome to check');
      await toggle.press('Space');
      check(!await example.locator('.case-answer').isVisible(), 'closing an example');
    }
    check(await page.locator('#market-example a[href*="vehicle"][href$="#indicators"]').isVisible(), 'Pulse comparison link');
  } else if(route==='technology') {
    const tabs=page.locator('.tech-layers [role=tab]');
    await tabs.first().focus();
    for (const [key,layer] of [['ArrowRight',2],['End',3],['Home',1]]) {
      await page.keyboard.press(key);
      await page.locator('.tech-stage[data-layer="'+layer+'"]').waitFor();
      check(await page.locator('[role=tabpanel]:visible').count()===1,'layer content');
    }
    check((await page.locator('.tech-evidence [data-source]').innerText()).includes('Bureau of Economic Analysis'),'missing data source');
  } else if(route==='alpha') {
    check(await page.locator('.identity-art img').evaluate(async img=>{await img.decode();return img.naturalWidth>0}),'portrait fallback');
    const face = page.locator('#identity-face');
    await page.waitForSelector('#identity-face[data-ready]');
    const box = await face.boundingBox();
    check(Math.abs(box.x + box.width/2 - page.viewportSize().width/2)<box.width*.03,'portrait off centre');
    const dial = page.locator('.identity-digital');
    await page.mouse.move(box.x + box.width*.23,box.y + box.height*.36);
    await page.waitForFunction(()=>document.querySelector('.identity-digital')?.style.transform.startsWith('rotate(-'));
    await page.mouse.move(box.x + box.width*.76,box.y + box.height*.36);
    await page.waitForFunction(()=>parseFloat(document.querySelector('.identity-digital').style.transform.slice(7))>5);
    const pause = page.locator('[data-portrait-toggle]');
    await pause.press('Enter');
    check(await pause.getAttribute('data-paused')==='true','portrait pause');
    check(await dial.evaluate(el=>!el.style.transform),'dial pause');
    await pause.press('Enter');
    await page.waitForSelector('#identity-face[data-ready]');
  } else if(route==='pulse') {
    await page.waitForSelector('.pulse-story[data-scroll]');
    const span = await page.locator('.pulse-story').evaluate(el=>el.offsetHeight-el.firstElementChild.offsetHeight);
    for(const step of [0,1,2,3,4,5,6,5,2,0]){
      await page.evaluate(y=>scrollTo(0,y),span*(step === 6 ? .95 : step*.77/5));
      if(step===6){
        await page.waitForFunction(()=>!document.querySelector('.pulse-world').inert);
        const globe=await page.locator('.market-globe').boundingBox();
        const legend=await page.locator('.hero-legend').boundingBox();
        check(globe.y>=72 && legend.y+legend.height<=page.viewportSize().height,'globe clipped');
        await page.locator('.pulse-world .pulse-toggle').click();
        check(await page.locator('.pulse-world .pulse-toggle').getAttribute('data-paused')==='true','pause');
        await page.locator('.pulse-world .pulse-toggle').click();
      } else {
        await page.waitForFunction(n=>parseInt(document.querySelector('[data-phase]').textContent)===n,step+1);
        check(await page.locator('.pulse-summary p:visible').count()===1,'overlapping captions');
      }
    }
    await page.locator('.pulse-opening a[href="#indicators"]').click();
    check(await page.locator('[data-market-options] button').count()===4,'public coverage');
    for (const option of await page.locator('[data-market-options] button').all()) {
      await option.click();
      check(!!(await page.locator('.preview-credit small').innerText()).trim(),'missing publisher');
      check(!await page.locator('.preview-credit a, .market-sample [download]').count(),'file links in preview');
    }
  } else if(route==='brand-identity') {
    await inspectIdentity(page);
  } else if(route==='contact') {
    check(await page.locator('#contact-copy').isVisible(),'copy contact address');
    check(!(await page.locator('main input').count()),'no customer data collection');
    check(await page.locator('#contact-mail').getAttribute('href')==='mailto:'+await page.locator('#contact-address').textContent(),'recipient mismatch');
  }
}

// Seek the six chapters on the shared 1.90-unit scroll timeline, not the film clock.
export async function runJourneyContract(page, baseURL='http://localhost:5173') {
  const check = (ok, label) => { if (!ok) throw Error(label); };
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(baseURL);
  const root = page.locator('#journey');
  await root.locator('.pm-canvas').waitFor();
  await page.waitForFunction(() => document.querySelector('#journey')?.dataset.phase === '1');
  const opening = await root.evaluate(async section => {
    const canvas = section.querySelector('.pm-canvas');
    const chart = section.querySelector('[data-market-preview]');
    const start = performance.now();
    let maxOpacity = 0;
    do {
      await new Promise(requestAnimationFrame);
      const particles = Number(getComputedStyle(canvas).opacity);
      const preview = Number(getComputedStyle(chart).opacity);
      maxOpacity = Math.max(maxOpacity, particles + preview);
      if (particles >= .999 && preview <= .001 && chart.inert && section.dataset.particles) return { maxOpacity, ready: true };
    } while (performance.now() - start < 7000);
    return { maxOpacity, ready: false };
  });
  check(opening.maxOpacity <= 1.001, 'Chart overlaps the particle A during the opening');
  check(opening.ready, 'Corporate opening must show the brand particles without the product chart');
  check(await root.locator('.pm-copy').count() === 4, 'Four narrative panels');
  check(/we own/i.test(await root.locator('.pm-copy').nth(3).textContent()), 'Ownership in Alpha’s voice');
  check(!await root.locator('.pm-replay,.pm-settings').count(), 'Study controls on homepage');
  check(!await page.locator('header a[href="/contact/"]').count(), 'Contact in header');
  check(!await page.locator('header [data-session-link]').count(), 'Corporate account prompt');
  check(!await page.locator('a[href="/billing/"],.billing-note').count(), 'Retired billing prompt');
  check(!await page.locator('meta[name="description" i][content*="invoice" i]').count(), 'Retired search description');
  check(await page.locator('footer a[href="/contact/"]').count() === 1, 'Missing footer Contact');
  const links = await page.locator('header nav[aria-label="Main"] a').evaluateAll(items => items.map(a=>a.pathname));
  check(links.join(',')==='/alpha/,/technology/,/approach/', 'Primary navigation');
  const sound = root.locator('.pm-sound');
  if (await page.evaluate(()=>!!window.AudioContext)) {
    check(await sound.getAttribute('aria-pressed') === 'false', 'Audio default');
    await sound.click();
    check(await sound.getAttribute('aria-pressed') === 'true', 'Audio opt-in');
    await sound.click();
    check(await sound.getAttribute('aria-pressed') === 'false', 'Mute');
  }
  check(await page.locator('footer a[href="/alpha/"]').count() === 1,'Footer Alpha missing');
  check(await page.locator('header a[href="/pulse/"]').isVisible(), 'Pulse navigation');
  if (page.viewportSize().width < 1024) {
    await page.locator('[aria-controls="mobile-menu"]').click();
    check(await page.locator('#mobile-menu').isVisible(),'Mobile navigation');
    check(await page.locator('#mobile-menu a[href="/approach/"]').isVisible(),'Mobile Approach link');
    await page.keyboard.press('Escape');
    const trigger = page.locator('[aria-controls="mobile-menu"]');
    check(await trigger.evaluate(el => document.activeElement===el && el.getAttribute("aria-expanded")==="false"), "Restore menu focus");
    await trigger.blur();
  }
  const seek = async (time, number) => {
    await root.evaluate((el, fraction) => {
      const {top,height}=el.getBoundingClientRect();
      scrollTo({top:scrollY+top-72+(height-innerHeight+72)*fraction,behavior:'instant'});
    }, time/1.9);
    await page.waitForFunction(t => Math.abs(Number(document.querySelector('#journey').dataset.overall)-t/1.9)<.0015,time);
    check(await root.locator('.pm-phase').textContent() === '0'+number+' / 06','Step '+number);
    check(await page.evaluate(() => document.documentElement.scrollWidth<=innerWidth),'Page overflow');
  };
  await page.mouse.wheel(0,180);
  await page.waitForFunction(() => Number(document.querySelector('#journey').dataset.overall)>0);
  for (const [time,chapter] of [[.08,1],[.36,2],[.64,3]]) {
    await seek(time,chapter);
    const box = await root.locator('.pm-copy:not([inert])').boundingBox();
    check(box && box.y>=72 && box.y+box.height<=page.viewportSize().height,'Clipped panel '+chapter);
    if (chapter === 3) {
      await root.locator('.preview-field').waitFor({state:'visible'});
      await page.waitForFunction(()=>!document.querySelector('[data-market-preview]').inert);
    } else {
      check(await root.locator('[data-market-preview]').evaluate(el=>el.inert), 'Early product chart interaction');
      await root.locator('.preview-field').waitFor({state:'hidden'});
    }
  }
  const date = root.locator('time');
  await root.locator('input[type=range]').press('ArrowLeft');
  const href = await root.locator('.preview-link').getAttribute('href');
  check(href.includes('indicator=vehicles&period='+await date.getAttribute('datetime')) && href.endsWith('#indicators'),'Selected period not linked');
  await root.locator('input[type=range]').press('End');
  const framed = () => root.locator('.pm-video-frame').evaluate(el=>el.offsetWidth<innerWidth*.75 && el.offsetHeight<innerHeight*.65);
  await seek(.83,4);
  check(await framed(),'Expected a framed film');
  const film = root.locator('#film video');
  check(await film.evaluate(v=>v.paused && v.currentTime===0),'Early film playback');
  await seek(1.13,4);
  check(await film.evaluate(v=>v.muted && v.playsInline && v.controls && v.getAttribute('controlslist')?.includes('nodownload')), 'Film controls and mute');
  await page.waitForFunction(()=>document.querySelector('#film video').readyState>=2);
  check(await film.evaluate(v=>Math.abs(v.duration-24)<.15), 'Unexpected film duration');
  check(!await sound.isVisible(),'Extra sound button obstructs film controls');
  await page.waitForFunction(()=>document.querySelector('header.alpha-header').getBoundingClientRect().bottom < 1);
  await assertFilmCoverage(page);
  await seek(.83,4);
  check(await framed(),'Film did not reverse');
  await seek(1.48,5);
  check(await film.evaluate(v=>v.paused), 'Film continued outside chapter 04');
  check(await root.locator('.pm-method a').isVisible(),'Missing technology link');
  await seek(1.89,6);
  check(await root.locator('.pm-finale h2').innerText()==='Discover what we build.', 'Closing statement');
  for (const [name,path] of [['Inside Alpha','/alpha/'],['Explore Pulse free',await root.locator('.preview-link').getAttribute('href')]]) {
    const link = root.getByRole('link',{name});
    check(await link.isVisible() && await link.getAttribute('href')===path,name);
    await link.focus();
    check(await link.evaluate(el=>document.activeElement===el),'Keyboard focus '+name);
  }
  for (const [time,step] of [[1.45,5],[1.1,4],[.69,3],[.37,2],[.08,1]]) await seek(time, step);
  await page.emulateMedia({reducedMotion:'reduce'});
  await root.locator('.pm-stage').waitFor({state:'detached'});
  check(await film.evaluate(v=>v.paused && v.controls && !v.autoplay), 'Reduced motion film');
  check(await root.locator('.pm-copy:visible').count()===4 && await root.locator('.pm-finale a:visible').count()===2 &&
    await root.locator('.preview-link').isVisible() && !await root.locator('canvas').count(),'Static reading order');
}

export const filmSizes=[[1920,1080],[1440,900],[1392,862],[1366,768],[1024,1024],[1024,768],[820,1180],[768,1024],[430,932],[390,844],[375,812],[320,568],[799,1000],[800,1000],[801,1000],[1299,1000],[1301,1000]];

async function assertFilmCoverage(page) {
  const result=await page.locator('#film video').evaluate(v=>{
    const tall=matchMedia('(max-aspect-ratio: 4/5)').matches;
    const square=!tall && matchMedia('(max-aspect-ratio: 13/10)').matches;
    const frame=v.parentElement, css=getComputedStyle(v), picture=v.getBoundingClientRect();
    const near=(v,t=0)=>Math.abs(v-t)<1.1;
    const ratio=v.videoWidth/v.videoHeight, scale=Math.max(innerWidth/v.videoWidth,innerHeight/v.videoHeight);
    const inView=el=>{const b=el.getBoundingClientRect();return b.left>=0 && b.right<=innerWidth+1 && b.top>=0 && b.bottom<innerHeight-42;};
    return {
      cut:Math.abs(ratio-(tall?9/16:square?1:16/9))<.003 && [v.currentSrc,v.poster].every(src=>src.includes('portrait')===tall && src.includes('square')===square),
      frame:[picture,frame.getBoundingClientRect()].every(r=>near(r.x)&&near(r.y)&&near(r.width,innerWidth)&&near(r.height,innerHeight)),
      crop:css.objectFit==='cover' && css.objectPosition==='50% 50%' && v.videoWidth*scale>=innerWidth-.1 && v.videoHeight*scale>=innerHeight-.1 &&
        parseFloat(getComputedStyle(frame).borderTopLeftRadius)===0,
      center:v.videoWidth*scale*(tall?.76:square?.74:.70)<=innerWidth+1 && v.videoHeight*scale*.56<=innerHeight+1,
      safe:[...frame.querySelectorAll('[data-cue]:not([hidden]),.film-context,.film-tools :not([hidden])')].every(inView)
    };
  });
  for(const [test,pass] of Object.entries(result))if(!pass)throw Error('Film '+test+' at '+JSON.stringify(page.viewportSize()));
}

// Sample the rendered picture against the decoded frame at all four edges.
// Temporarily suppress overlays only, leaving CSS sizing, fit and clipping alone.
async function checkPaint(page) {
  const video=page.locator('#film video');
  await video.evaluate(v=>{v.controls=false;});
  const sheet=await page.addStyleTag({content:'.film-type,.film-tools{visibility:hidden!important}'});
  try {
    const png=await page.screenshot({scale:'css'});
    const errors=await video.evaluate(async (v,src)=>{
      const target=await createImageBitmap(await (await fetch(src)).blob());
      const get=(image,w,h)=>{
        const canvas=document.createElement('canvas');canvas.width=innerWidth;canvas.height=innerHeight;
        const ctx=canvas.getContext('2d'),s=Math.max(innerWidth/w,innerHeight/h);
        ctx.drawImage(image,(innerWidth-w*s)/2,(innerHeight-h*s)/2,w*s,h*s);
        return ctx.getImageData(0,0,innerWidth,innerHeight).data;
      };
      const expected=get(v,v.videoWidth,v.videoHeight),actual=get(target,target.width,target.height);
      target.close();
      return [0,1,2,3].map(edge=>{
        let sum=0;
        for(let i=1;i<=60;i++){
          const x=edge<2?(edge?innerWidth-3:2):Math.floor(i*innerWidth/61);
          const y=edge>=2?(edge===3?innerHeight-3:2):Math.floor(i*innerHeight/61);
          const pos=(y*innerWidth+x)*4;
          for(let c=0;c<3;c++)sum+=Math.abs(expected[pos+c]-actual[pos+c]);
        }
        return Math.round(sum/180);
      });
    },'data:image/png;base64,'+png.toString('base64'));
    if(errors.some(e=>e>15))throw Error('Painted film edge differs from cover crop '+errors+' at '+JSON.stringify(page.viewportSize()));
    return errors;
  } finally {await sheet.evaluate(el=>el.remove()); await video.evaluate(v=>{v.controls=true;});}
}

export async function runFilmContract(page,baseURL='http://localhost:5173',capture=async()=>{}) {
  const check=(ok,label)=>{if(!ok)throw Error(label);};
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto(baseURL);
  await page.waitForSelector('#journey[data-phase="1"]');
  check(!await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.includes('.mp4'))),'Video transferred before intent');
  await page.locator('.film-jump').click();
  const film=page.locator('#film video');
  const settle=()=>page.waitForFunction(()=>{
    const v=document.querySelector('#film video');
    const target=matchMedia('(max-aspect-ratio: 4/5)').matches ? 9/16 : matchMedia('(max-aspect-ratio: 13/10)').matches ? 1 : 16/9;
    return v.readyState>=2 && !v.seeking && Math.abs(v.videoWidth/v.videoHeight-target)<.003 &&
      document.querySelector('header.alpha-header').getBoundingClientRect().bottom<1;
  });
  await settle();
  await film.evaluate(v=>{v.volume=.4;v.playbackRate=1.25;v.currentTime=5;});
  const results=[];
  let paused=false;
  for(const [width,height] of filmSizes) {
    await page.setViewportSize({width,height});
    await settle();
    await page.waitForTimeout(300);
    await assertFilmCoverage(page);
    check(await film.evaluate((v,paused)=>v.muted!==paused && Math.abs(v.volume-.4)<.001 && v.playbackRate===1.25 && v.currentTime>=4.9,paused),'Rotation lost preferences or position');
    if(!paused) check(await film.evaluate(v=>!v.paused),'Rotation paused playback');
    if(width===820){
      await film.evaluate(v=>{v.pause();v.muted=false;v.currentTime=7.9;});
      await settle();
      paused=true;
    }
    if(paused) {
      check(await film.evaluate(v=>v.paused && Math.abs(v.currentTime-7.9)<.05),'Paused position lost');
    }
    // Inspect the widest graph just before October is selected.
    const running=await film.evaluate(v=>{const run=!v.paused;v.pause();v.currentTime=7.9;return run});
    await settle();
    await assertFilmCoverage(page);
    const errors=await checkPaint(page);
    await capture('film-'+width+'x'+height+'.jpg',await page.screenshot({type:'jpeg'}));
    if(running)await film.evaluate(v=>v.play());
    results.push({width,height,errors});
  }
  for(const t of [1,4,7,11,15,22,24]){
    await film.evaluate((v,t)=>{v.currentTime=t},t);
    await settle();
    await page.waitForFunction(t=>Number(document.querySelector('[data-cue]:not([hidden])').dataset.cue)===t,[0,3,6,10,14,20,20][[1,4,7,11,15,22,24].indexOf(t)]);
    await assertFilmCoverage(page);
    check(!/Pulse|sales|dealer/i.test(await page.locator('.film-type').innerText()),'Company film reduced to a product advertisement');
  }
  const filmAction=page.locator('.film-tools .alpha-action');
  check(await filmAction.isVisible() && await filmAction.getAttribute('href')==='/alpha/','Missing company end action');
  await page.locator('[data-transcript]').click();
  check(await page.locator('#film-description[open]').isVisible(),'Missing film transcript');
  check(await page.locator('#film-description a.alpha-action').getAttribute('href')==='/alpha/','Missing transcript company action');
  await page.keyboard.press('Escape');
  return results;
}


// Run on the loaded identity route. Observe actual SVG text mutations, including
// multiple bytes on a slow frame, instead of sleeping at precise timestamps.
export async function inspectIdentity(page) {
  const check=(ok,message)=>{if(!ok)throw new Error('Brand identity '+message)};
  const play=page.locator('#brand-play');
  check(await page.evaluate(()=>document.querySelector('#mark-outline').getAttribute('d')===
    document.querySelector('body > header svg path').getAttribute('d')),'master geometry');
  const captions=new Set();
  await page.locator('input[value="logo"]').focus();
  for (const value of ['code','signature','letters','logo']) {
    await page.keyboard.press('ArrowRight');
    check(await page.locator('input[value="'+value+'"]').isChecked(),'logo control '+value);
    captions.add(await page.locator('.brand-detail > div[aria-current=step]:visible h2').innerText());
  }
  check(captions.size===4,'stage captions');
  check(await page.evaluate(()=>[...document.querySelectorAll('#mark-digits text')].map(t=>t.textContent).join('')==='01000001'),'crown code');
  if (await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches)) {
    check(!await play.isVisible(),'reduced motion');
    check(await page.locator('.brand-detail svg:visible').count()===4,'static stage sequence');
    return;
  }
  await play.press('Enter');
  await page.locator('#brand-replay').waitFor();
  await play.press('Space');
  check(await play.innerText()==='Resume','pause');
  const sequence=page.evaluate(()=>new Promise(resolve=>{
    const bytes=[];
    const run=new MutationObserver(records=>{
      for(const record of records) {
        const text=record.addedNodes[0]?.textContent;
        if(record.target.matches('.brand-byte') && text) bytes.push(text);
        if(record.target.matches('#brand-play') && text==='Replay') {
          run.disconnect();
          resolve({bytes,name:document.querySelector('.brand-name').textContent});
        }
      }
    });
    run.observe(document.querySelector('.brand-mark'),{childList:true,subtree:true});
  }));
  await play.press('Enter');
  await page.locator('#brand-replay').waitFor({state:'hidden',timeout:16000});
  const {bytes,name}=await sequence;
  check(name==='Alpha Digital Company' && bytes.length===21,'signature');
  check(bytes.every((bits,i)=>/^[01]{8}$/.test(bits) && parseInt(bits,2)===name.charCodeAt(i)),'encoded bytes');
  check(await page.locator('input[value=logo]').isChecked(),'return to mark');
  await play.press('Enter');
  await page.locator('#brand-replay').waitFor();
  await page.locator('input[value=letters]').click();
  check(await play.innerText()==='Play construction','manual selection after replay');
}
