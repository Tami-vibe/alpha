// The Vite publisher supplies only the attributed public preview. Never import
// the country catalogs here, even for signed-in visitors.
export interface Reading { date:string; number:number; source:string; url:string; status:string }
declare const __PULSE_EXAMPLES__: {name:string; unit:string; values:Reading[]}[];
export const publicSeries = __PULSE_EXAMPLES__;

// Both observations must belong to the same series (market, units and method).
// Never bridge missing periods, compare two different releases or divide by zero.
export function latestComparison(name:string, cadence:'annual'|'monthly') {
  const series = publicSeries.find(item=>item.name===name);
  if (!series || series.values.length<2) return;
  const [previous,current]=series.values.slice(-2);
  if (previous.source!==current.source || previous.status!==current.status ||
      previous.url!==current.url || previous.number<=0 || current.number<0) return;
  if (cadence==='annual') {
    if (!/^\d{4}$/.test(previous.date) || String(Number(previous.date)+1)!==current.date) return;
  } else {
    const next = new Date(previous.date+'-01T00:00:00Z');
    next.setUTCMonth(next.getUTCMonth()+1);
    if (!Number.isFinite(next.getTime()) || next.toISOString().slice(0,7)!==current.date) return;
  }
  return {previous,current,unit:series.unit,fraction:(current.number-previous.number)/previous.number};
}
