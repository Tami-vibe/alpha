import './preview.css';
import { publicSeries, comparable, vehicleLabel, vehicleCoverage, vehicleRate, vehicleComparisonUrl, type Reading } from './public-series';

const summaries:Record<string, {id:string; label:string; title:string; note:string}> = {
  'US light vehicle sales': {id:'vehicles',label:'Vehicle sales',title:vehicleLabel,note:vehicleCoverage+' '+vehicleRate},
  'Italy GDP': {id:'gdp',label:'GDP',title:'Italy’s gross domestic product',note:'GDP measures the value of goods and services produced in Italy. At current prices, a rise can also reflect inflation.'},
  'Italy household spending': {id:'households',label:'Household spending',title:'Household spending in Italy',note:'These are annual estimates of a household’s average monthly spending. They do not track individual months.'},
  'Italy food and non-alcoholic beverages': {id:'food',label:'Food & drinks',title:'Food and non-alcoholic drinks in Italy',note:'These annual estimates show average monthly spending per household. Changes can reflect prices as well as quantities.'}
};
const series = publicSeries.map(row=>({...row,...summaries[row.name]}));
const euros = new Intl.NumberFormat('en-US',{style:'currency', currency:'EUR'});
const month = new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
export const period = (value:string) => value.length===7 ? month.format(new Date(value+'-01T00:00:00Z')) : value;
const signed = (value:number,amount=false) => (value<0?'−':value>0?'+':'')+
  (amount ? euros.format(Math.abs(value)) : Math.abs(value).toFixed(2)+'%');

function difference(prev:Reading|undefined, item:Reading) {
  if (!prev || !comparable(prev,item,item.date.length===7?'monthly':'annual')) return '';
  return signed(100*(item.number/prev.number-1));
}

export function mountPreview(root: HTMLElement, featured = false) {
  const options=featured?null:root.parentElement!.querySelector('[data-market-options]');
  root.innerHTML = `<div class="market-sample${featured?' preview-featured':''}">
    <div class="preview-meta"><span></span>
      <div class="preview-date">
        <button type="button" aria-label="Previous reporting period">←</button>
        <time></time>
        <button type="button" aria-label="Next reporting period">→</button>
      </div>
    </div>
    <div class="reading" aria-live="polite" aria-atomic="true">
      <div><strong></strong><small></small></div>
      <div class="reading-change"><b></b><span></span></div>
    </div>
    <div class="preview-plot">
      <div class="preview-axis" aria-hidden="true"></div>
      <div class="preview-field">
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"></svg>
        <span class="preview-guide" aria-hidden="true"></span>
        <span class="preview-point" aria-hidden="true"></span>
        <input type="range" min="0" step="1" aria-label="Reporting period">
        <div class="periods" aria-hidden="true"></div>
      </div>
      <div class="preview-pair"></div>
    </div>
    <div class="preview-credit"><small></small><p></p></div>
    ${featured?'<a class="preview-link">Compare in Pulse ↗</a>':`
      <div class="preview-tools">
        <button class="preview-pin" type="button" aria-pressed="false">Pin period</button>
        <details><summary>View data table</summary><table></table></details>
      </div>`}
  </div>`;
  const get=(s:string)=>root.querySelector<HTMLElement>(s)!;
  const slider=root.querySelector('input')!;
  const chart=root.querySelector('svg')!;
  const field=get('.preview-field');
  const change=get('.reading-change');
  const pair=get('.preview-pair');
  const pin=get('.preview-pin');
  const [prevButton,nextButton]=root.querySelectorAll<HTMLButtonElement>('.preview-date button');
  const buttons = options ? series.map(({title,label,id},i)=>{
    const button=document.createElement('button');
    button.type='button';
    button.setAttribute('aria-label',title);
    button.textContent=label;
    button.dataset.indicator=id;
    button.onclick=()=>plot(i,undefined,true);
    options.append(button);
    return button;
  }) : [];

  function plot(index:number, initial?:string, userSelected=false) {
    const {id,title,values,unit,note}=series[index];
    const monthly=id==='vehicles', gdp=id==='gdp', paired=!monthly && !gdp;
    const display=(n:number)=>monthly ? n.toFixed(3)+'M' : gdp ? '€'+(n/1e6).toFixed(3)+'T' : euros.format(n);
    const exact=(n:number)=>gdp?'€'+Math.round(n*1e6).toLocaleString('en-US'):display(n);
    const caption=(item:Reading)=>(gdp?'Trillion euros · current prices':unit)+(item.status==='estimate'?' · Estimate':'');
    const last=values.length-1;
    const requested=values.findIndex(v=>v.date===initial);
    const base=requested<0?last:requested;
    get('.preview-meta span').textContent=title;
    get('.preview-credit p').textContent=note;
    get('.market-sample').dataset.series=id;
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    slider.setAttribute('aria-label',title+' reporting period');
    slider.max=String(last);
    slider.value=String(base);
    const numbers=values.map(v=>v.number);
    const low=monthly?Math.floor(Math.min(...numbers)*2)/2:0;
    const high=gdp?Math.ceil(Math.max(...numbers)/500000)*500000:Math.ceil(Math.max(...numbers)*2)/2;
    const y=(v:number)=>100*(high-v)/(high-low||1);
    const points=numbers.map((n,i)=>({x:monthly ? (last?100*i/last:50) : 100*(i+.5)/numbers.length, y:y(n)}));
    if (paired) {
      pair.innerHTML=values.map(({date,number})=>`<button type="button"><span>${date}</span><b>${display(number)}</b>
        <i aria-hidden="true" style="--share:${100*number/(Math.max(...numbers)||1)}%"></i></button>`).join('');
      chart.replaceChildren();
    } else {
      pair.replaceChildren();
      const scale=gdp?1e6:1;
      const axis=Array.from({length:Math.floor(high/scale)-Math.ceil(low/scale)+1},(_,i)=>(i+Math.ceil(low/scale))*scale);
      get('.preview-axis').innerHTML=axis.map(n=>`<span style="top:${y(n)}%">${n/scale}${gdp?'T':'M'}</span>`).join('');
      get('.periods').innerHTML=points.map(({x},i)=>`<span style="left:${x}%">${period(values[i].date)}</span>`).join('');
      // A line segment is a comparison. Leave a break across missing or incompatible observations.
      const segments:string[][]=[];
      points.forEach(({x,y},i)=>{
        if(!i || !difference(values[i-1],values[i])) segments.push([]);
        segments.at(-1)!.push(x+','+y);
      });
      chart.innerHTML=`<path class="preview-grid" d="${axis.map(n=>'M0 '+y(n)+'H100').join(' ')}"/>`+
        (monthly ? segments.map(s=>`<polyline class="preview-trace" points="${s.join(' ')}"/>`).join('')+
          points.map(p=>`<path class="preview-dot" d="M${p.x} ${p.y}h0"/>`).join('') :
          points.map(p=>`<rect x="${p.x-30/numbers.length}" y="${p.y}" width="${60/numbers.length}" height="${100-p.y}"/>`).join(''));
    }
    if(!featured) {
      get('table').innerHTML=`<caption>${title} · ${gdp?'Euros at current prices':caption(values[0])}</caption>
        <thead><tr><th scope="col">Period</th><th scope="col">Value</th><th scope="col">Change</th></tr></thead>
        <tbody>${values.map((v,i)=>`<tr><th scope="row">${period(v.date)}</th><td>${exact(v.number)}</td><td>${difference(values[i-1],v)||'—'}</td></tr>`).join('')}</tbody>`;
    }
    const bars=chart.querySelectorAll('rect'), pairs=[...pair.querySelectorAll('button')];
    let selected=-1, pinned=false;
    function show(i:number) {
      if(selected===i || i<0 || i>last) return;
      selected=i;
      slider.value=String(i);
      prevButton.setAttribute('aria-disabled',String(i===0));
      nextButton.setAttribute('aria-disabled',String(i===last));
      const item=values[i], prev=values[i-1], date=period(item.date);
      const figure=get('.reading strong');
      figure.textContent=display(item.number);
      get('.reading small').textContent=caption(item)+(gdp?' · '+exact(item.number):'');
      const time=root.querySelector('time')!;
      time.textContent=date;
      time.dateTime=item.date;
      slider.setAttribute('aria-valuetext',date+', '+exact(item.number)+(gdp?' at current prices':', '+caption(item)));
      field.style.setProperty('--point-x',points[i].x+'%');
      field.style.setProperty('--point-y',points[i].y+'%');
      get('.preview-credit small').textContent=item.source;
      const percent=difference(prev,item);
      change.hidden=!percent;
      change.querySelector('b')!.textContent=percent && paired?signed(item.number-prev.number,true)+' · '+percent:percent;
      change.querySelector('span')!.textContent=percent?'vs '+period(prev.date):'';
      bars.forEach((bar,n)=>bar.classList.toggle('selected',n===i));
      pairs.forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)));
      if(featured) root.querySelector<HTMLAnchorElement>('.preview-link')!.href=vehicleComparisonUrl(item.date);
      if(!matchMedia('(prefers-reduced-motion:reduce)').matches) figure.animate([{opacity:.7},{opacity:1}],{duration:140});
    }
    function commit(active:boolean, updateUrl=true) {
      pinned=active;
      if(featured)return;
      pin.setAttribute('aria-pressed',String(active));
      pin.textContent=active?'Unpin period':'Pin period';
      if(!updateUrl)return;
      const url=new URL(location.href);
      url.searchParams.set('indicator',id);
      url.searchParams.set('period',values[selected].date);
      url.hash='indicators';
      history.replaceState(history.state,'',url);
    }
    const nearest=(event:MouseEvent)=>{
      const rect=field.getBoundingClientRect();
      const x=(event.clientX-rect.left)/rect.width;
      return Math.max(0,Math.min(last,monthly?Math.round(x*last):Math.floor(x*values.length)));
    };
    const choose=(i:number)=>{show(i);commit(true)};
    prevButton.onclick=()=>{if(selected>0)choose(selected-1)};
    nextButton.onclick=()=>{if(selected<last)choose(selected+1)};
    slider.oninput=()=>show(slider.valueAsNumber);
    slider.onchange=()=>commit(true);
    slider.onpointermove=event=>{
      if(!pinned && event.pointerType==='mouse' && !event.buttons) show(nearest(event));
    };
    // Mobile range controls do not always dispatch a click at the thumb.
    // A vertical scroll cancels the pointer, so commit only on release.
    slider.onpointerup=event=>{
      show(nearest(event));
      if(featured)location.assign(vehicleComparisonUrl(values[selected].date));
      else commit(true);
    };
    pairs.forEach((button,i)=>button.onclick=()=>choose(i));
    if(!featured)pin.onclick=()=>commit(!pinned);
    root.onkeydown=e=>{
      if(e.key==='Escape' && pinned) { commit(false); return; }
      if(e.target!==slider && !pairs.includes(e.target as HTMLButtonElement))return;
      if(e.key==='Enter' && e.target===slider) {
        e.preventDefault();
        if(featured)location.assign(vehicleComparisonUrl(values[selected].date));
        else commit(true);
      }
      if(['ArrowLeft','ArrowDown','ArrowRight','ArrowUp','Home','End'].includes(e.key)) {
        e.preventDefault();
        const offset=e.key==='ArrowLeft'||e.key==='ArrowDown'?-1:1;
        const next=e.key==='Home'?0:e.key==='End'?last:Math.min(last,Math.max(0,selected+offset));
        show(next);
        commit(pinned);
        if(paired)pairs[next].focus();
      }
    };
    show(base);
    commit(false,userSelected);
  }
  const params=new URLSearchParams(location.search);
  const indicator=params.get('indicator');
  const selected=featured?0:series.findIndex(item=>item.name===indicator || item.id===indicator);
  plot(Math.max(0,selected),featured?undefined:params.get('period')??undefined);
}
