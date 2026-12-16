export function mountRequestForm(form) {
  const button=form.querySelector('button'), status=form.querySelector('[role=status]')
  form.elements.service.value=new URLSearchParams(location.hash.slice(1)).get('service')?.slice(0,120)||''
  let photo='',photoJob=0
  if(form.closest('.kit-area')&&form.hasAttribute('data-worksheet')){
    const label=document.createElement('label'),file=document.createElement('input')
    label.textContent='Foto del danno (facoltativa, solo su questo dispositivo)'
    file.type='file';file.accept='image/jpeg,image/png';label.append(file);button.before(label)
    file.onchange=async()=>{
      const source=file.files[0],job=++photoJob;photo='';status.textContent=''
      if(!source){button.disabled=false;return}
      button.disabled=true
      try{
        if(source.size>8*1024*1024||!['image/jpeg','image/png'].includes(source.type))throw Error()
        const image=await createImageBitmap(source)
        const scale=Math.min(1,960/Math.max(image.width,image.height)),canvas=document.createElement('canvas')
        canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale))
        canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);image.close()
        if(job===photoJob)photo=canvas.toDataURL('image/jpeg',.72)
      }catch{if(job===photoJob){file.value='';status.textContent='Scegli una foto JPEG o PNG fino a 8 MiB.'}}
      finally{if(job===photoJob)button.disabled=false}
    }
  }
  let previous='', requestId=''
  button.disabled=false
  status.textContent=''
  form.onsubmit=async event=>{
    event.preventDefault()
    if(button.disabled)return
    const data=new FormData(form)
    if(form.hasAttribute('data-worksheet')){
      try{sessionStorage.setItem('alphabeta.lead.last.'+location.pathname,JSON.stringify({...Object.fromEntries(data),...(photo?{photo}:{})}));status.textContent='Scheda salvata in questa scheda del browser. Nessun invio all’officina.'}
      catch{status.textContent='Salvataggio non disponibile. I dati sono ancora nel modulo.'}
      return
    }
    const payload={version:1,name:data.get('name'),phone:data.get('phone'),email:data.get('email'),description:[data.get('service'),data.get('description')].filter(Boolean).join(' · '),consent:data.has('consent')}
    const body=JSON.stringify(payload)
    if(body!==previous){requestId=crypto.randomUUID();previous=body}
    button.disabled=true
    try {
      const response=await fetch(form.dataset.endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify({...payload,requestId}),signal:AbortSignal.timeout(10000)})
      if(!response.ok)throw Error(response.status===422?'Verifica i dati di contatto.':'Ricezione non confermata. Riprova.')
      const receipt=await response.json()
      if(receipt.state!=='received-by-test-sink'||receipt.requestId!==requestId)throw Error('Ricezione non confermata. Riprova.')
      form.reset();previous=''
      status.textContent='Ricevuta nel registro di prova. Nessun invio all’officina.'
    }catch(error){status.textContent=error.message.includes('.')?error.message:'Ricezione non confermata. Riprova.'}
    finally{button.disabled=false}
  }
}
