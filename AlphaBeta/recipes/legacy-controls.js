// Browser behavior for pre-rendered pages from the original Automotive recipe.
(()=>{
  const menu=document.querySelector('header button[aria-expanded]'),links=document.querySelector('.ab-mobile-links')
  if(menu&&links){
    links.id='mobile-navigation';menu.setAttribute('aria-controls',links.id)
    const toggle=open=>{links.hidden=!open;menu.setAttribute('aria-expanded',String(open));menu.setAttribute('aria-label',open?'Chiudi menu':'Apri menu')}
    menu.onclick=()=>toggle(links.hidden)
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!links.hidden){toggle(false);menu.focus()}})
  }
  for(const list of document.querySelectorAll('dl')){
    const buttons=[...list.querySelectorAll('dt button')]
    for(const button of buttons)button.onclick=()=>{
      const open=button.getAttribute('aria-expanded')!=='true'
      for(const item of buttons){const panel=item.closest('dt').nextElementSibling;item.setAttribute('aria-expanded',String(open&&item===button));if(panel)panel.hidden=!(open&&item===button)}
    }
  }
  for(const button of document.querySelectorAll('[data-expand-gallery]'))button.onclick=()=>{
    const grid=button.closest('section')
    for(const item of grid.querySelectorAll('figure[hidden]'))item.hidden=false
    button.hidden=true
  }
  for(const hero of document.querySelectorAll('[data-section=hero]')){
    const slides=[...hero.querySelectorAll('[data-part=slide]')],tabs=[...hero.querySelectorAll('[role=tab]')],caption=hero.querySelector('[data-part=hero-copy] p')
    if(!slides.length||!tabs.length)continue
    let current=0,timer
    const show=index=>{
      clearTimeout(timer);current=index
      tabs.forEach((button,i)=>{
        const active=i===index
        slides[i].style.opacity=active?'1':'0';slides[i].firstElementChild.style.animation=active?'kenBurns 7s ease-out forwards':'none'
        button.style.width=active?'48px':'16px';button.setAttribute('aria-selected',String(active));button.replaceChildren()
        if(i<=index){const fill=document.createElement('span');fill.className='absolute inset-0 bg-white';button.append(fill)
          if(active&&!matchMedia('(prefers-reduced-motion: reduce)').matches)fill.animate([{width:'0%'},{width:'100%'}],{duration:6000,fill:'forwards'})}
      })
      if(caption)caption.textContent=slides[index].dataset.caption
      if(slides.length>1&&!matchMedia('(prefers-reduced-motion: reduce)').matches)timer=setTimeout(()=>show((current+1)%slides.length),6000)
    }
    tabs.forEach((tab,i)=>{tab.onclick=()=>show(i);tab.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key))return
      e.preventDefault();const next=(i+slides.length+(e.key==='ArrowLeft'?-1:1))%slides.length;tabs[next].focus();show(next)
    }})
    show(0)
  }
  const consent=document.querySelector('[role=dialog][aria-label="Informativa cookie"]')
  if(consent){
    const key='cookie-consent.'+location.pathname.replace(/[^/]*$/,'')
    try{consent.hidden=!!localStorage.getItem(key)}catch{}
    for(const button of consent.querySelectorAll('[data-choice]'))button.onclick=()=>{
      try{localStorage.setItem(key,button.dataset.choice)}catch{}
      consent.hidden=true
    }
  }
  // The original recipe calculates opening status in the visitor's local time.
  const badges=[...document.querySelectorAll('span')].filter(el=>!el.childElementCount&&/^● (Aperto|Chiuso)( ora)?$/.test(el.textContent.trim()))
  function refreshHours(){
    const now=new Date(),day=now.getDay(),hour=now.getHours()+now.getMinutes()/60
    const open=day>0&&hour>=8&&hour<(day===6?12.5:18.5)
    for(const badge of badges){
      const box=badge.classList.contains('bg-green-50')||badge.classList.contains('bg-alert/10')
      badge.textContent='● '+(open?'Aperto':'Chiuso')+(badge.textContent.endsWith(' ora')?' ora':'')
      badge.classList.toggle('text-green-700',open);badge.classList.toggle('text-alert',!open)
      if(box){badge.classList.toggle('bg-green-50',open);badge.classList.toggle('bg-alert/10',!open)}
    }
  }
  if(badges.length){refreshHours();setInterval(refreshHours,60000)}
  const contact=document.querySelector('#b-service')?.form
  if(contact){
    const service=contact.querySelector('#b-service'),phone=contact.querySelector('input[type=tel]')
    contact.noValidate=false;service.required=true;phone.required=true
    contact.onsubmit=e=>{
      e.preventDefault()
      try{sessionStorage.setItem('alphabeta.contact.'+location.pathname.replace(/[^/]*$/,''),phone.value.trim())}catch{}
      location.assign('./estimate.html?'+new URLSearchParams({service:service.value}))
    }
  }
  const form=document.querySelector('[data-static-estimate]')
  if(!form)return
  const status=document.createElement('p');status.setAttribute('role','status');form.append(status)
  form.noValidate=false
  for(const input of form.querySelectorAll('[id]'))if(input.matches('input,select,textarea')){input.name=input.id;input.required=['name','phone','brand','model','service','description'].includes(input.id)}
  const params=new URLSearchParams(location.search),fields=form.elements
  fields.service.value=params.get('service')||''
  const phoneKey='alphabeta.contact.'+location.pathname.replace(/[^/]*$/,'')
  try{fields.phone.value=sessionStorage.getItem(phoneKey)||'';sessionStorage.removeItem(phoneKey)}catch{}
  const consentInput=form.querySelector('input[type=checkbox]');if(consentInput)consentInput.required=true
  form.onchange=()=>{fields.email.required=fields.contact.value==='email'}
  let pending=false,lastBody='',requestId=''
  form.onsubmit=async e=>{
    e.preventDefault();if(pending||!form.reportValidity())return
    const row=Object.fromEntries(new FormData(form))
    pending=true
    try{
      if(form.dataset.endpoint){
        const payload={version:1,name:row.name,phone:row.phone,email:row.email,description:[row.service,row.brand,row.model,row.year,row.km,row.description,'Contatto: '+row.contact].filter(Boolean).join(' · '),consent:!!consentInput?.checked}
        const body=JSON.stringify(payload)
        if(body!==lastBody){lastBody=body;requestId=crypto.randomUUID()}
        const r=await fetch(form.dataset.endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(10000),body:JSON.stringify({...payload,requestId})})
        if(!r.ok)throw Error()
        const receipt=await r.json();if(receipt.requestId!==requestId||receipt.state!=='received-by-test-sink')throw Error()
      }else sessionStorage.setItem('alphabeta.lead.last.'+location.pathname,JSON.stringify({...row,at:Date.now()}))
      location.assign('./estimate-saved.html')
    }catch{status.textContent='Richiesta non confermata. I dati sono ancora nel modulo.'}
    finally{pending=false}
  }
})()
