import './preview.css';

import { publicSeries, comparable, vehicleLabel, vehicleCoverage, vehicleRate, type Reading } from './public-series';

// The series name stays stable for existing links and comparison checks.
const summaries:Record<string, {title:string; note:string}> = {
  'US light vehicle sales': {title:vehicleLabel, note:vehicleCoverage+' '+vehicleRate},
  'Italy GDP': {title:'Italy’s economic output (GDP)', note:'GDP measures the value of goods and services produced in Italy. At current prices, a rise can also reflect inflation.'},
  'Italy household spending': {title:'Household spending in Italy', note:'This is the average amount a household spent each month during the selected year.'},
  'Italy food and non-alcoholic beverages': {title:'Food and non-alcoholic drinks in Italy', note:'This is the average monthly cost of food and non-alcoholic drinks per household. Changes can reflect prices as well as quantities.'}
};
const series = publicSeries.map(row=>({...row,...(summaries[row.name] ?? {title:row.name, note:''})}));

const format = new Intl.NumberFormat('en-US',{maximumFractionDigits:3});
const month = new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
const period = (value:string) => value.length === 7 ? month.format(new Date(value + '-01T00:00:00Z')) : value;

function coordinates(values:Reading[]) {
  const numbers = values.map(v=>v.number);
  const low = Math.min(...numbers), high = Math.max(...numbers);
  const points = numbers.map((v,i) => ({
    x: values.length===1 ? 50 : i*100/(values.length-1),
    y: high===low ? 39 : 8 + 62*(high-v)/(high-low)
  }));
  return {low,high,points, polyline:points.map(p => p.x+','+p.y).join(' ')};
}

export function mountPreview(root: HTMLElement, featured = false) {
  const options=featured?null:root.parentElement!.querySelector('[data-market-options]');
  root.innerHTML = `<div class="market-sample">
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
    </div>
    <div class="preview-credit"><p></p><small></small></div>
  </div>`;

  const slider=root.querySelector('input')!;
  const chart=root.querySelector('svg')!;
  const field=root.querySelector<HTMLElement>('.preview-field')!;
  const credit=root.querySelector('.preview-credit small')!;
  const change=root.querySelector<HTMLElement>('.reading-change')!;
  const [prevButton,nextButton]=root.querySelectorAll<HTMLButtonElement>('.preview-date button');
  const buttons = options ? series.map(({title,values},i)=>{
    const button=document.createElement('button');
    button.type='button';
    button.setAttribute('aria-label',title);
    button.innerHTML = `<span><small>0${i+1} / ${values[0].date.length===7?'Monthly':'Annual'}</small><b></b></span>
      <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">
        <polyline points="${coordinates(values).polyline}"/>
      </svg>`;
    button.querySelector('b')!.textContent=title;
    button.onclick=()=>plot(i);
    options.append(button);
    return button;
  }) : [];

  function plot(index:number) {
    const {title,values,unit,note}=series[index];
    // Scale the labels and axes together. The chart and change still use exact values.
    const millions = unit==='€ millions · current prices';
    const display = (n:number) => format.format(millions ? n/1_000_000 : n);
    const displayUnit = millions ? 'trillion euros · current prices' : unit;
    root.querySelector('.preview-meta span')!.textContent=title;
    root.querySelector('.preview-credit p')!.textContent=note;
    slider.setAttribute('aria-label',title+' reporting period');
    const {points,polyline,low,high}=coordinates(values);
    for(const [n,button] of buttons.entries()) button.setAttribute('aria-pressed',String(n===index));
    slider.max=String(values.length-1);
    slider.value=slider.max;
    const ticks=values.length>6?[0,Math.floor(values.length/3),Math.floor(values.length*2/3),values.length-1]:[0,values.length-1];
    root.querySelector('.periods')!.innerHTML=ticks.map(i=>
      `<span style="left:${points[i].x}%">${period(values[i].date)}</span>`).join('');
    const axis=high===low ? [high] : [high,(low+high)/2,low];
    root.querySelector('.preview-axis')!.innerHTML=axis.map(t=>
      `<span>${display(t)}</span>`).join('');

    // Only the front edge encodes values. Extrude its contours down and toward
    // the centre in screen space, keeping all observations exactly on the grid.
    const relief = Array.from({length:38},(_,i)=>{
      const depth=(38-i)/38;
      const plane=points.map(({x,y})=>{
        const u=50+(x-50)*(1-.12*depth);
        return u+','+(y+(98-y)*depth);
      }).join(' ');
      return `<polyline points="${plane}" opacity="${.12+.76*(1-depth)**2}"/>`;
    }).join('');
    chart.innerHTML=`
      <path class="preview-grid" d="M0 8H100 M0 39H100 M0 70H100 ${points.map(p=>'M'+p.x+' 0V100').join(' ')}"/>
      <g class="preview-relief">${relief}</g>
      <polyline class="preview-bloom" points="${polyline}"/>
      <polyline class="preview-trace" points="${polyline}"/>
      ${points.map(p=>`<path class="preview-dot" d="M${p.x} ${p.y}h0"/>`).join('')}`;
    if(!matchMedia('(prefers-reduced-motion:reduce)').matches) {
      chart.animate([{clipPath:'inset(0 100% 0 0)'},{clipPath:'inset(0 0% 0 0)'}],
        {duration:650,easing:'cubic-bezier(.17,.7,.25,1)'});
    }

    let selected=-1;
    function show() {
      const i=slider.valueAsNumber;
      if(selected===i) return;
      selected=i;
      prevButton.setAttribute('aria-disabled', String(i===0));
      nextButton.setAttribute('aria-disabled', String(i===values.length-1));
      const item=values[i], prev=values[i-1], date=period(item.date);
      const value=display(item.number);
      const caption=displayUnit+(item.status==='estimate'?' · Estimate':'');
      const figure=root.querySelector('strong')!;
      figure.textContent=value;
      figure.title=millions ? format.format(item.number*1_000_000)+' euros' : '';
      root.querySelector('small')!.textContent=caption;
      root.querySelector('time')!.textContent=date;
      root.querySelector('time')!.dateTime=item.date;
      slider.setAttribute('aria-valuetext',date+', '+value+' '+caption+(millions ? ', '+figure.title : ''));
      field.style.setProperty('--point-x',points[i].x+'%');
      field.style.setProperty('--point-y',points[i].y+'%');
      credit.textContent=item.source;
      change.hidden=!prev || !comparable(prev,item,item.date.length===7?'monthly':'annual');
      if (!change.hidden) {
        const percent=100*(item.number/prev.number-1);
        change.querySelector('b')!.textContent=(percent>0?'+':'')+percent.toFixed(2)+'%';
        change.querySelector('span')!.textContent='vs '+period(prev.date);
      }
    }
    prevButton.onclick=()=>{slider.stepDown();show()};
    nextButton.onclick=()=>{slider.stepUp();show()};
    slider.oninput=show;
    slider.onpointermove=event=>{
      if(event.pointerType!=='mouse' || event.buttons) return;
      const rect=field.getBoundingClientRect();
      slider.value=String(Math.round((event.clientX-rect.left)*(values.length-1)/rect.width));
      show();
    };
    show();
  }
  const indicator = new URLSearchParams(location.search).get('indicator');
  const selected = featured ? 0 : series.findIndex(item=>item.name===indicator || (indicator==='vehicles' && item.title===vehicleLabel));
  plot(Math.max(0,selected));
}
