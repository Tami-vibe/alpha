import { latestComparison } from '../pulse/public-series';
import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import { initializeApproachMotion } from '../../motion/secondary';
import { randomSource } from '../../experiments/particle-morph/samplers';
import './style.css';

initializePage('approach');
initializeSecondaryNavigation();

const study = document.querySelector<HTMLElement>('#approach')!;
const pair = latestComparison('Italy food and non-alcoholic beverages', 'annual');
const euros = new Intl.NumberFormat('en-US', { style:'currency',currency:'EUR' });
// A published comparison and two worked questions. Private business records
// are prompts for the reader, never example readings or implied Pulse feeds.
const examples = {
  automotive: [
    ['Question','More cars or more hours?', 'A dealer deciding which cars to stock and a repair shop planning the next shift need different evidence.'],
    ['New cars','Which models have buyers?', 'Compare confirmed orders with deliveries due for each model. Separate cancellations from customers still waiting.'],
    ['Used cars','How long do cars sit?', 'Compare days from listing to sale for cars of similar age and mileage. Check unsold cars separately before buying another.'],
    ['Repairs','Do we need another shift?', 'Compare booked repair hours with available technician hours. Check whether a parts delay is keeping a bay occupied.'],
    ['Sources','Check your own records.', 'Start with order books, listings or workshop schedules. The US light vehicle sales series in Pulse gives broader context.']
  ],
  beauty: [
    ['Question','Open another evening?', 'A full salon on Friday might mean clients need a later appointment. Which bookings would a new shift actually add?'],
    ['Requests','Who had to wait?', 'Count requests for an evening appointment that you could not fit in. Count each person once, even if they asked twice.'],
    ['Compare','Which slots fill up?', 'Compare the same weekdays across recent weeks. Separate first visits from repeat bookings, reschedules and cancellations.'],
    ['Test','Try one evening.', 'Offer a few later slots to people on the waitlist. Check how many attend and how many move an existing appointment.'],
    ['Sources','Did it add visits?', 'Use the salon’s appointment book, waitlist and completed visits. Check whether the extra hours brought in more clients overall.']
  ]
} as const;
type Industry = 'groceries' | keyof typeof examples;

if (pair) {
  const {previous, current, fraction} = pair;
  const change = current.number - previous.number;
  const percent = new Intl.NumberFormat('en-US',{style:'percent',signDisplay:'exceptZero',minimumFractionDigits:2});
  const rows = [previous,current];
  study.querySelectorAll('[data-year]').forEach((el,i) => el.textContent = rows[i].date);
  study.querySelectorAll('[data-amount]').forEach((el,i) => el.textContent = euros.format(rows[i].number));
  study.querySelector('.approach-values')!.textContent = rows.map(r => r.date + ' · ' + euros.format(r.number)).join(' / ');
  study.querySelector('[data-delta]')!.textContent = percent.format(fraction);
  study.querySelector('[data-difference]')!.textContent = change === 0
    ? 'Average spending was unchanged. ' : 'In ' + current.date + ', households spent ' + euros.format(Math.abs(change)) +
    (change < 0 ? ' less' : ' more') + ' each month on average than in ' + previous.date + '. ';
  const source = study.querySelector<HTMLAnchorElement>('[data-source]')!;
  source.href = current.url;
  source.title = current.source;
  source.hidden = false;
  setupCases(rows.map(r => r.number));
} else {
  // A missing release must never imply a measured change.
  study.querySelectorAll('.approach-copy')[0].querySelector('p:last-child')!.textContent =
    'Compare how much shoppers spent with how many items they bought.';
  study.querySelectorAll('.approach-copy')[3].querySelector('[data-delta]')!.removeAttribute('data-delta');
  setupCases(null);
}

function setupCases(values:number[] | null) {
  const group=study.querySelector<HTMLElement>('.approach-cases')!;
  const controls=[...group.querySelectorAll('button')];
  const panels=[...study.querySelectorAll<HTMLElement>('.approach-copy')];
  const steps=[...study.querySelectorAll<HTMLButtonElement>('.approach-steps button')];
  const fig=study.querySelector('figcaption')!;
  const towers=study.querySelector<HTMLElement>('.approach-towers')!;
  const grocery=panels.map(el=>el.cloneNode(true));
  const labels=steps.map(b=>b.lastChild!.textContent!);
  let render=exampleField(values,'groceries');
  towers.hidden=!values;
  group.hidden=false;
  const draw=initializeApproachMotion(study,(...args)=>render(...args));
  controls.forEach(button=>button.onclick=()=>{
    if(button.getAttribute('aria-pressed')==='true')return;
    const industry=button.dataset.case as Industry;
    controls.forEach(b=>b.setAttribute('aria-pressed',String(button===b)));
    const original=industry==='groceries';
    const chapters=original?null:examples[industry];
    panels.forEach((panel,i)=>{
      panel.replaceChildren(...Array.from(grocery[i].childNodes, node=>node.cloneNode(true)));
      steps[i].lastChild!.textContent=chapters?.[i][0] ?? labels[i];
      if(!chapters)return;
      const [label,title,detail]=chapters[i];
      panel.querySelector('.alpha-label')!.textContent=i===0?'Approach / '+button.textContent:label;
      const heading=panel.querySelector('h1,h2')!;
      heading.removeAttribute('data-delta');
      const mark=document.createElement('span');
      mark.textContent=title.slice(-1);
      heading.replaceChildren(title.slice(0,-1),mark);
      panel.querySelector('h1+p,h2+p')!.textContent=detail;
      panel.querySelector('.approach-values')?.remove();
      panel.querySelector('[data-source]')?.remove();
      const link=panel.querySelector<HTMLAnchorElement>('.alpha-action');
      if(link) {
        link.href=industry==='automotive'?'/pulse/?indicator=US+light+vehicle+sales#indicators':'/alpha/';
        link.firstChild!.textContent=industry==='automotive'?'US vehicle sales in Pulse ':'Discover Alpha ';
      }
    });
    towers.hidden=!original||!values;
    fig.children[0].textContent=original?'Italy':'Illustration';
    fig.children[1].textContent=original?'Household spending':industry==='automotive'?'Automotive':'Beauty';
    render=exampleField(original?values:null,industry);
    if(study.dataset.step && study.dataset.step!=='1')steps[0].click();
    draw?.();
  });
}

// Only published values form stacks. Other cases fold the same particles
// from a tire into a clock or from a comb into a crescent, then into documents.
function exampleField(values:number[] | null,industry:Industry) {
  const random = randomSource(174);
  const steps = 106, depth = 72;
  const peak = values ? Math.max(...values) : 1;
  const levels = values?.map(n => .825-.505*n/peak);
  const wheel = industry==='automotive';
  const household = industry==='groceries';
  const samples = Array.from({length:depth},(_,z) =>
    Array.from({length:steps+1},(_,i) => {
      const u = i / steps, v = z/(depth-1), side = z%2;
      const a = u*Math.PI*2;
      const flare = Math.sin(v*Math.PI);
      const angle = 13*v + .44*Math.sin(a) + side*Math.PI;
      const fuzz = (random()-.5)*.125;
      const radius = .085+.24*flare+fuzz;
      // Carry each contour into the edge of a sheet in the source stack.
      const pageX = Math.sign(Math.cos(a))*Math.sqrt(Math.abs(Math.cos(a)));
      const pageY = Math.sign(Math.sin(a))*Math.sqrt(Math.abs(Math.sin(a)));
      const rim= .314 + .09*Math.cos(2*Math.PI*v);
      const tooth = z%6===0;
      // Each row traces a ring of tread or one tooth on a curved spine.
      const mx=wheel ? rim*Math.cos(a)*.78+.10*Math.sin(2*Math.PI*v) : (tooth?u:v)*.77-.385;
      const my=wheel ? rim*Math.sin(a) : .14*mx+(tooth?-.177+z*.0008:-.122+u*.35);
      // A face-on rim leaves space for the hands. The comb's rows
      // curve between the two tips of the moon as the shift moves later.
      const dial = .288+.115*v;
      const endX = wheel ? dial*Math.cos(a) : .20-(.49-.34*v)*Math.sin(Math.PI*u);
      const endY = wheel ? dial*Math.sin(a) : .367*Math.cos(Math.PI*u);
      return {
        u, v, side, mx, my, endX, endY,
        helixX:radius*Math.cos(angle), helixZ:radius*Math.sin(angle),
        helixY:(v-.5)*.83 + (random()-.5)*.061,
        px:.5 + pageX*.26 + pageY*.145,
        py:.75-v*.35+pageY*.088-pageX*.052,
        x:.26 + side*.48 + Math.cos(a)*.166,
        y:levels ? .825 - Math.floor(z/2)/(depth/2-1)*(.825-levels[side]) : 0,
        z:Math.sin(a), crest:flare
      };
    })
  );
  const ramp = (n:number) => {
    const t = Math.min(1,Math.max(0,n));
    return t*t*(3-2*t);
  };
  return (ctx:CanvasRenderingContext2D,w:number,h:number,step:number,time:number) => {
    ctx.clearRect(0,0,w,h);
    const burst = ramp((step-.1)*1.3);
    const collect = ramp((step-1.07)*1.32);
    const focus = ramp(step-2);
    const reveal = ramp(step-3);
    const cos = Math.cos(step), sin = Math.sin(step);
    const ticket = Math.round((.25+time*.44)*depth);
    const spread = Math.min(.756*h,w*.89);
    const size = Math.min(w,h*1.08);
    const blue = '#1643f1', dark = '#10142f', signal = '#ed3935';
    const thickness = Math.max(.82,w/700);
    const dash = Math.max(1.55,w/345);
    for (let z=0; z<depth; z++) {
      const stripe = samples[z];
      const v = stripe[0].v;
      const accent = z === ticket || z===ticket+1;
      const hue = accent ? signal : z%12 === 0 ? dark : blue;
      const pigment = stripe[0].side ? blue : dark;
      const highlight = z>=depth-2 && stripe[0].side && collect>.7;
      ctx.strokeStyle = highlight ? signal : collect>.65 ? pigment : hue;
      ctx.lineWidth = thickness * ((accent && !burst) || highlight ? 2.8 : 1.18);
      ctx.fillStyle = burst<.32 ? hue : (z%17===0 ? signal : pigment);
      ctx.globalAlpha = .4+.6*stripe[0].crest;
      const phase = Math.sin(v*4.5+time*1.2)*.16 + v*.18;
      ctx.beginPath();
      for (const p of stripe) {
        const u = p.u;
        const surface = burst===1 ? 0 : Math.sin(Math.PI*u)*(
          .34*Math.sin(6.65*u + phase*3 + time*.46) + .17*Math.cos(v*4.1+u*3.9+time*.58));
        const shapeX = w*.5 + (p.mx + (p.endX-p.mx)*focus)*size;
        const shapeY = h*.48 + (p.my + (p.endY-p.my)*focus)*size;
        const sx = household ? (.07 + u*.835 + .115*(v-.5))*w : shapeX + (1-time)*u*size*.08;
        const sy = !household ? shapeY+surface*spread*(1-time)*.45 : burst===1 ? 0 : h*.48 + spread*(.143+surface + (v-.5)*.43 + .13*Math.sin(u*5+v*3.5));
        const cloudX = (.5+p.helixX*cos+p.helixZ*sin)*w;
        const cloudY = .5*h + spread*(p.helixY + .25*p.helixZ);
        const x = (sx*(1-burst)+cloudX*burst)*(1-collect) + ((levels?p.x*w:household?p.px*w:shapeX)*(1-reveal)+p.px*w*reveal)*collect;
        const y = (sy*(1-burst)+cloudY*burst)*(1-collect)
          + ((levels ? p.y*h + p.z*spread*(.07-.058*focus) : household?p.py*h:shapeY)*(1-reveal)+p.py*h*reveal)*collect;
        if (burst < .08 || collect > .92) ctx.lineTo(x,y);
        if (burst>.02 && collect<.98) {
          const size = dash * (1+p.helixZ);
          ctx.fillRect(x,y,size,size);
        }
      }
      const opacity = 1-Math.min(1,burst/.08) + ramp((collect-.92)/.08);
      if (opacity>0) {
        ctx.globalAlpha = opacity * (accent || highlight ? 1 : .66 + v*.34);
        ctx.stroke();
      }
    }
    if (wheel && focus>reveal) {
      ctx.save();
      ctx.translate(w*.5,h*.48);
      ctx.scale(size,size);
      ctx.globalAlpha = focus-reveal;
      ctx.strokeStyle = dark;
      for (let i=0;i<60;i++) {
        ctx.rotate(Math.PI/30);
        ctx.lineWidth = i%5 ? .002 : .007;
        ctx.beginPath();
        ctx.moveTo(0,-.27);
        ctx.lineTo(0,i%5 ? -.254 : -.23);
        ctx.stroke();
      }
      ctx.lineWidth = .016;
      ctx.beginPath();
      ctx.moveTo(-.112,-.07);
      ctx.lineTo(0,0);
      ctx.lineTo(.178,-.109);
      ctx.stroke();
      ctx.rotate(focus*Math.PI*1.45);
      ctx.strokeStyle = signal;
      ctx.lineWidth = .007;
      ctx.beginPath();
      ctx.moveTo(0,.042);
      ctx.lineTo(0,-.25);
      ctx.stroke();
      ctx.fillStyle = signal;
      ctx.beginPath();
      ctx.arc(0,0,.018,0,Math.PI*2);
      ctx.fill();
      ctx.restore();
    }
    // Mark the exact two measured levels, independent of the stack perspective.
    if (levels && focus > reveal) {
      ctx.globalAlpha = focus-reveal;
      ctx.strokeStyle = signal;
      ctx.lineWidth = Math.max(2,thickness*2);
      ctx.beginPath();
      ctx.moveTo(.26*w,h*levels[0]);
      ctx.lineTo(.5*w,h*levels[0]);
      ctx.lineTo(.5*w,h*levels[1]);
      ctx.lineTo(.74*w,h*levels[1]);
      ctx.stroke();
      ctx.fillStyle=signal;
      levels.forEach((y,i)=>{
        ctx.beginPath();
        ctx.arc((.26+.48*i)*w,y*h,thickness*5,0,Math.PI*2);
        ctx.fill();
      });
    }
    ctx.globalAlpha = 1;
  };
}
