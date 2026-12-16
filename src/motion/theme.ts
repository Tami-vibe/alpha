/** Resolve CSS tokens once per active surface/theme; never inside the draw loop. */
export function readSignalPalette(element:Element){
  const style=getComputedStyle(element);
  const token=(name:string,fallback:string)=>style.getPropertyValue(name).trim()||fallback;
  const channels=style.color.match(/[\d.]+/g)?.slice(0,3).map(Number)??[0,0,0];
  const dark=channels.reduce((sum,value)=>sum+value,0)/3>150;
  return {dark,blue:token('--color-blue','#4776ff'),violet:token('--color-violet','#9b5cff'),red:token('--color-signal','#f24646'),ink:token('--color-ink','#111318')};
}
