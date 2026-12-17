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
  initializeApproachMotion(study, spendingField(rows.map(r => r.number)));
} else {
  // Incomplete pairs must never imply a comparison.
  const copies = study.querySelectorAll('.approach-copy');
  copies[2].remove();
  copies[3].remove();
  study.querySelector('figure')!.hidden = true;
}

// One continuous surface separates into two point clouds and then two stacks.
// The opening is an illustration. Only the stack heights encode the estimates.
function spendingField(values:number[]) {
  const random = randomSource(174);
  const steps = 106, depth = 72;
  const high = Math.max(...values);
  const levels = values.map(n => .825-.505*n/high);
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
      return {
        u, v, side,
        helixX:radius*Math.cos(angle), helixZ:radius*Math.sin(angle),
        helixY:(v-.5)*.83 + (random()-.5)*.061,
        px:.5 + pageX*.26 + pageY*.145,
        py:.75-v*.35+pageY*.088-pageX*.052,
        x:.26 + side*.48 + Math.cos(a)*.166,
        y:.825 - Math.floor(z/2)/(depth/2-1)*.505*values[side]/high,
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
        const sx = (.07 + u*.835 + .115*(v-.5))*w;
        const sy = burst===1 ? 0 : h*.48 + spread*(.143+surface + (v-.5)*.43 + .13*Math.sin(u*5+v*3.5));
        const cloudX = (.5+p.helixX*cos+p.helixZ*sin)*w;
        const cloudY = .5*h + spread*(p.helixY + .25*p.helixZ);
        const x = (sx*(1-burst)+cloudX*burst)*(1-collect) + (p.x*(1-reveal)+p.px*reveal)*w*collect;
        const y = (sy*(1-burst)+cloudY*burst)*(1-collect)
          + ((p.y*h + p.z*spread*(.07-.058*focus))*(1-reveal)+p.py*h*reveal)*collect;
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
    // Mark the exact two measured levels, independent of the stack perspective.
    if (focus > reveal) {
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
