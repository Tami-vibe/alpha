import './preview.css';

interface Reading { date:string; number:number; source:string; url:string; status:string }
declare const __PULSE_EXAMPLES__: {name:string; unit:string; values:Reading[]}[];

export function mountPreview(root: HTMLElement, featured = false) {
  const series = __PULSE_EXAMPLES__;
  root.innerHTML = `<div class="market-sample">
    <label>Public indicators<select aria-label="Public indicators"></select></label>
    <div class="reading" aria-live="polite"><strong></strong><small></small></div>
    <svg aria-hidden="true" viewBox="0 0 480 124" preserveAspectRatio="none">
      <path stroke="currentColor" opacity=".22" d="M0 12H480M0 62H480M0 112H480"/>
      <polyline fill="none" stroke="currentColor" stroke-width="2" vector-effect="non-scaling-stroke"/>
      <circle r="5" fill="var(--alpha-red)"/>
    </svg>
    <input type="range" min="0" step="1" aria-label="Reporting period">
    <div class="periods"><span></span><span></span></div>
    <a href="" target="_blank" rel="noopener noreferrer"></a>
  </div>`;
  const select=root.querySelector('select')!, slider=root.querySelector('input')!;
  series.forEach(({name},i)=>select.add(new Option(name,String(i))));
  if (featured) {
    const title = document.createElement('p');
    title.textContent = series[0].name;
    select.parentElement!.replaceWith(title);
  }
  const format = new Intl.NumberFormat('en-US',{maximumFractionDigits:3});
  function plot() {
    const {values,unit} = series[select.selectedIndex];
    const numbers = values.map(v=>v.number);
    const low=Math.min(...numbers), span=Math.max(...numbers)-low || 1;
    const x=(i:number)=>5+i*470/(values.length-1);
    const y=(i:number)=>112-100*(numbers[i]-low)/span;
    root.querySelector('polyline')!.setAttribute('points',numbers.map((_,i)=>x(i)+','+y(i)).join(' '));
    slider.max=String(values.length-1);
    slider.value=slider.max;
    root.querySelectorAll('.periods span').forEach((el,i)=>el.textContent=values[i?values.length-1:0].date);
    function show() {
      const i=slider.valueAsNumber, item=values[i];
      root.querySelector('strong')!.textContent=format.format(item.number);
      root.querySelector('small')!.textContent=unit+' · '+item.date+(item.status==='estimate'?' · estimate':'');
      slider.setAttribute('aria-valuetext',item.date);
      const marker=root.querySelector('circle')!;
      marker.setAttribute('cx',String(x(i)));
      marker.setAttribute('cy',String(y(i)));
      const link=root.querySelector('a')!;
      link.href=item.url;
      link.textContent=item.source+' ↗';
    }
    slider.oninput=show;
    show();
  }
  select.onchange=plot;
  plot();
}
