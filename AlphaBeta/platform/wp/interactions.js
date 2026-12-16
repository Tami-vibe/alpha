document.querySelectorAll('.ab-hero').forEach(hero=>{
  const photos=[...hero.querySelectorAll('.ab-slides figure')]
  if(!photos.length)return
  const caption=document.createElement('p')
  caption.className='ab-slide-caption'
  if(!getComputedStyle(hero).getPropertyValue('--ab-inline-caption'))hero.querySelector('.ab-hero-copy')?.append(caption)
  caption.textContent=photos[0].querySelector('figcaption')?.textContent || ''
  if(photos.length===1)return
  const controls=document.createElement('div')
  controls.className='ab-controls';controls.setAttribute('aria-label','Diapositive');controls.setAttribute('role','group');hero.append(controls)
  let current=0,timer
  const show=n=>{
    current=n
    caption.textContent=photos[n].querySelector('figcaption')?.textContent || ''
    photos.forEach((photo,i)=>{
      photo.style.visibility=i===n?'visible':'hidden'
      photo.setAttribute('aria-hidden',String(i!==n))
      controls.children[i].setAttribute('aria-pressed',String(i===n))
    })
  }
  const pause=document.createElement('button')
  function playback(play){
    clearInterval(timer);timer=undefined
    if(play)timer=setInterval(()=>show((current+1)%photos.length),6000)
    pause.setAttribute('aria-label',play?'Pausa diapositive':'Avvia diapositive')
    pause.textContent=play?'Ⅱ':'▷'
  }
  photos.forEach((_,i)=>{
    const button=document.createElement('button')
    button.type='button';button.textContent=String(i+1);button.setAttribute('aria-label','Slide '+(i+1))
    button.onclick=()=>{show(i);playback(false)};controls.append(button)
  })
  pause.type='button';pause.className='ab-pause';pause.onclick=()=>playback(!timer);controls.append(pause)
  show(0);playback(!matchMedia('(prefers-reduced-motion: reduce)').matches)
})
document.querySelectorAll('.ab-photos').forEach(grid=>{
  const rest=[...grid.querySelectorAll('figure')].slice(6)
  if(!rest.length)return
  rest.forEach(el=>el.hidden=true)
  const more=document.createElement('button')
  more.type='button';more.className='ab-more';more.textContent='Mostra altre '+rest.length+' foto'
  more.onclick=()=>{rest.forEach(el=>el.hidden=false);rest[0].tabIndex=-1;rest[0].focus({preventScroll:true});more.remove()}
  grid.after(more)
})
window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.data?.type!=='alphabeta-height')return
  for(const frame of document.querySelectorAll('iframe.ab-recipe'))if(frame.contentWindow===event.source)frame.style.height=Math.min(20000,Math.max(80,Number(event.data.height)||0))+'px'
})

for (const panel of document.querySelectorAll('.ab-consent')) {
  const key='alphabeta.consent.'+location.host;
  try { panel.hidden=!!localStorage.getItem(key) } catch { panel.hidden=false }
  const footer=document.querySelector('.kit-footer-legal,[class*="design-footerLayout-"] .ab-footer-base')
  if(footer){const prefs=document.createElement('button');prefs.type='button';prefs.className='ab-preferences';prefs.textContent='Preferenze cookie';prefs.onclick=()=>{panel.hidden=false;panel.querySelector('button')?.focus()};footer.append(prefs)}
  panel.onclick=event=>{
    if(event.target.tagName!=='BUTTON')return;
    try { localStorage.setItem(key,event.target.textContent) } catch {}
    panel.hidden=true;
  };
}
document.querySelectorAll('.ab-request').forEach(mountRequestForm)

window.addEventListener('load',()=>{
  for(const el of document.querySelectorAll('[data-ab-location][data-module]')){
    if(window.L)import(el.dataset.module).then(({mountLocation})=>mountLocation(window.L,el,el.dataset.atlas)).catch(()=>{el.textContent='Mappa non disponibile.'})
  }
})

document.querySelectorAll('.ab-feature-art').forEach(art=>{
  const video=art.querySelector('video')
  if(video&&art.closest('.ab-immersive,.ab-spotlight')){
    const toggle=document.createElement('button');toggle.type='button';toggle.className='ab-video-switch'
    const update=()=>{toggle.disabled=Boolean(video.error);toggle.textContent=video.error?'Video non disponibile':video.paused?'▷  Riproduci video':'Ⅱ  Pausa video'}
    for(const type of ['playing','pause','ended','error'])video.addEventListener(type,update)
    toggle.onclick=()=>video.paused?video.play().catch(update):video.pause()
    update();art.append(toggle)
  }
  const frames=[...art.querySelectorAll('figure.wp-block-image')]
  if(frames.length<2)return
  const bar=document.createElement('div'),count=document.createElement('span')
  bar.className='ab-photo-controls';count.setAttribute('aria-live','polite')
  let current=0
  function show(i){current=(i+frames.length)%frames.length;frames.forEach((frame,n)=>frame.hidden=n!==current);count.textContent=(current+1)+' / '+frames.length}
  for(const [step,label,symbol] of [[-1,'Foto precedente','←'],[1,'Foto successiva','→']]){
    const button=document.createElement('button');button.type='button';button.setAttribute('aria-label',label);button.textContent=symbol
    button.onclick=()=>show(current+step);bar.append(button);if(step===-1)bar.append(count)
  }
  art.append(bar);show(0)
})
