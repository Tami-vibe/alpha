// The same navigation and carousel behavior ships with both renderers.
export function mountWorkshopControls(root,translations=window.abWorkshopEnglish||{}) {
  const cleanups=[]
  for(const video of root.querySelectorAll('.ab-panorama .ab-marketing .ab-feature-art video')){
    const motion=matchMedia('(prefers-reduced-motion: reduce)')
    video.controls=false;video.muted=true;video.loop=true
    const sync=()=>{if(motion.matches)video.pause();else video.play().catch(()=>{})}
    motion.addEventListener('change',sync);sync()
    cleanups.push(()=>{motion.removeEventListener('change',sync);video.pause()})
  }
  for(const track of root.querySelectorAll('.ab-partner-logos:not(.ab-logo-grid) .ab-logos')){
    if(track.children.length<2||track.closest('.design-logoLoop-off')||track.closest('.ab-brand-belt'))continue
    const viewport=document.createElement('div'),belt=document.createElement('div')
    const copy=track.cloneNode(true)
    copy.inert=true;copy.setAttribute('aria-hidden','true')
    for(const el of copy.querySelectorAll('[id]'))el.removeAttribute('id')
    viewport.className='ab-brand-viewport';belt.className='ab-brand-belt'
    track.before(viewport);viewport.append(belt);belt.append(track,copy)
    cleanups.push(()=>{viewport.before(track);viewport.remove()})
  }
  const current=root.ownerDocument.body.className.match(/(?:^| )page-id-(\d+)(?: |$)/)?.[1]
  if(current)for(const a of root.querySelectorAll('.ab-header nav a[href]')){
    if(new URL(a.href).searchParams.get('page_id')===current)a.setAttribute('aria-current','page')
  }
  const railSelector='.ws-review-track,[data-layout=rail] [data-part=items],.ab-services.ab-rail .wp-block-post-template'
  for(const track of root.querySelectorAll(railSelector)){
    const buttons=document.createElement('div')
    buttons.className='ab-rail-controls'
    const reviews=track.classList.contains('ws-review-track')
    const controls=[[-1,reviews?'Recensioni precedenti':'Servizi precedenti','←'],[1,reviews?'Altre recensioni':'Altri servizi','→']].map(([direction,label,icon])=>{
      const b=document.createElement('button')
      b.type='button';b.textContent=icon;b.setAttribute('aria-label',label)
      b.onclick=()=>track.scrollBy({left:direction*(track.firstElementChild?.getBoundingClientRect().width+16||track.clientWidth),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
      buttons.append(b);return b
    })
    const update=()=>{if(reviews)buttons.hidden=track.scrollWidth<=track.clientWidth+2;controls[0].disabled=track.scrollLeft<2;controls[1].disabled=track.scrollLeft+track.clientWidth>=track.scrollWidth-2}
    track.before(buttons);track.addEventListener('scroll',update)
    const resize=new ResizeObserver(update);resize.observe(track);update()
    cleanups.push(()=>{resize.disconnect();track.removeEventListener('scroll',update);buttons.remove()})
  }
  const bars=root.querySelectorAll('.design-language-visible .ab-nav-row,.design-language-visible .ab-header')
  if(bars.length){
    const key='workshop.navigation.language.'+(root.querySelector('.ab-wordmark,.ab-brand')?.textContent||location.pathname.split('/')[2])
    const selects=[...bars].map(bar=>{
      const choice=document.createElement('label'),select=document.createElement('select')
      choice.className='ab-language'
      const tools=bar.parentElement.querySelector(':scope > .ab-menu-tools')
      if(tools){
        const globe=document.createElement('span')
        globe.className='ab-globe';globe.ariaHidden='true';globe.textContent='\ue894'
        choice.title='Lingua / Language';choice.append(globe);tools.prepend(choice)
      }else{choice.textContent='◎';bar.append(choice)}
      select.setAttribute('aria-label','Lingua della navigazione / Navigation language')
      select.append(new Option('IT','it'),new Option('EN','en'));choice.append(select)
      return select
    })
    let lang=/^it\b|-IT\b/i.test(navigator.language)?'it':/^en\b/i.test(navigator.language)?'en':'it'
    try{lang=localStorage.getItem(key)||lang}catch{}
    const names={'Dove trovarci':'Find the workshop','Servizi per la tua auto':'Car services','Rifiuta':'Decline','Accetta':'Accept','Preferenze cookie':'Cookie preferences','Salva la scheda':'Save worksheet','Veicolo':'Vehicle','Servizio':'Service','Descrizione':'Description','Prima di portare l’auto':'Before your visit','Tagliando':'Scheduled servicing','Freni':'Brakes','Gomme':'Tyres','Diagnosi':'Diagnostics','Climatizzatore':'Air conditioning','Cambio Olio':'Oil change','Dentro l’officina':'Inside the workshop','Il prossimo passo':'Next step','Sede e zona di intervento':'Workshop location','Torna al catalogo':'Back to services','Richiedi un preventivo':'Request a quote','Servizi':'Services','Chi siamo':'About','Galleria':'Gallery','Domande frequenti':'FAQ','Preventivo':'Quote','Contatti e preventivo':'Contact and quotes','Recensioni':'Reviews','Accessibilità':'Accessibility','Informazioni':'Information','Pagine del sito':'Site pages','Contatti':'Contact','Orari':'Opening hours','Note legali':'Legal notice','Orari indicati in fondo alla pagina':'Opening hours in the footer','Orari da confermare':'Hours to be confirmed','Indicazioni stradali':'Directions','Scopri':'Learn more','Scopri i servizi':'Explore services','Prepara la richiesta':'Prepare a request','Parliamo della tua auto.':'Tell us about your car.','Riproduci video':'Play video','Pausa video':'Pause video','Altri servizi':'More services','Servizi precedenti':'Previous services'}
    const original=new WeakMap()
    function translate(){
      const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
      while(walk.nextNode()){
        const node=walk.currentNode
        if(!node.parentElement||node.parentElement.closest('script,style,select,textarea,.leaflet-container'))continue
        const source=original.get(node)||node.data, word=source.trim().replace(/ ↗$/,'')
        let section=node.parentElement.closest('[id]');while(section&&!Object.hasOwn(translations,section.id))section=section.parentElement?.closest('[id]');const id=section?.id
        const pair=id&&Object.hasOwn(translations,id)?translations[id]:{}
        const translated=Object.hasOwn(pair,word)?pair[word]:Object.hasOwn(names,word)?names[word]:''
        if(!translated)continue
        original.set(node,source)
        const value=lang==='en'?source.replace(word,translated):source
        if(node.data!==value)node.data=value
        node.parentElement.lang=lang
      }
    }
    if(root.ownerDocument.querySelector('[name=canvas-page]'))lang='it'
    translate()
    for(const select of selects){
      select.value=lang
      select.onchange=()=>{lang=select.value;for(const other of selects)other.value=lang;try{localStorage.setItem(key,lang)}catch{}translate()}
    }
    const observer=new MutationObserver(translate);observer.observe(root,{childList:true,subtree:true})
    cleanups.push(()=>{observer.disconnect();for(const select of selects)select.parentElement.remove()})
  }
  return ()=>cleanups.forEach(clean=>clean())
}
