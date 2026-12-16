import './typography.css';
export function mountTypography():()=>void {
 const icons=document.querySelector('#icon-library');if(!icons)return()=>{};
 const section=document.createElement('section');section.id='typography';section.className='brand-section';section.setAttribute('aria-labelledby','typography-title');
 section.innerHTML=`<div class="brand-section-heading"><p class="brand-label">Typography / Three voices</p><h2 id="typography-title">Typography</h2><p>Geist for reading, Geist Mono for technical detail, Hacker Noon 2.0 for short pixel identity statements.</p></div><p class="type-font-status" aria-live="polite">Loading local fonts…</p><div class="type-controls"><label>Preview text <input type="text" maxlength="160" value="Alpha Digital 0123456789" aria-label="Typography preview text"></label><label>Preview size <input type="range" min="20" max="64" value="36" aria-label="Typography preview size"><output>36 px</output></label></div><div class="type-specimens">${[['Geist','geist','Body & interface'],['Geist Mono','mono','Code & technical detail'],['Hacker Noon 2.0','pixel','Pixel identity, labels & animated numbers']].map(([name,key,role])=>`<article><h3>${name}</h3><p>${role}</p><div class="type-preview type-${key}">Alpha Digital 0123456789</div></article>`).join('')}</div><p class="type-credit">Hacker Noon 2.0: designed by Kien Dao, property of HackerNoon. Official terms: “Free for all.” <a href="/credits/">Sources, embedding record & credits</a>.</p>`;
 icons.before(section);
 let disposed=false;
 void Promise.all(['Geist','Geist Mono','Hacker Noon'].map(async family=>{
  const loaded=await document.fonts.load(`36px "${family}"`);
  return {family,ready:loaded.length>0&&loaded.every(f=>f.status==='loaded')};
 })).then(fonts=>{if(disposed)return;section.dataset.fonts=fonts.every(f=>f.ready)?'loaded':'error';section.querySelector('.type-font-status')!.textContent=fonts.map(f=>`${f.family}: ${f.ready?'loaded':'unavailable'}`).join(' · ');}).catch(()=>{if(!disposed){section.dataset.fonts='error';section.querySelector('.type-font-status')!.textContent='A local font could not load. Refresh to retry.';}});
 const text=section.querySelector<HTMLInputElement>('input[type=text]')!,size=section.querySelector<HTMLInputElement>('input[type=range]')!;
 function update(){for(const p of section.querySelectorAll<HTMLElement>('.type-preview')){p.textContent=text.value||'Alpha Digital 0123456789';p.style.fontSize=size.value+'px';}section.querySelector('output')!.textContent=size.value+' px';}
 text.addEventListener('input',update);size.addEventListener('input',update);update();
 return()=>{disposed=true;text.removeEventListener('input',update);size.removeEventListener('input',update);section.remove();};
}
