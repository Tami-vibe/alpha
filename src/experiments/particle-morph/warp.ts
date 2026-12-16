/** Integral of a smooth velocity ramp: accelerate, brake, then cruise. World units. */
export function warpTravel(progress:number):number {
  const t=Math.max(0,Math.min(1,progress));
  const slow=2,fast=520,cruise=12,acceleration=.5,deceleration=.25;
  const integral=(u:number)=>u*u*u-.5*u*u*u*u;
  if(t<=acceleration)return slow*t+(fast-slow)*acceleration*integral(t/acceleration);
  const first=acceleration*(slow+fast)*.5,s=t-acceleration;
  if(s<=deceleration)return first+fast*s-(fast-cruise)*deceleration*integral(s/deceleration);
  return first+deceleration*(fast+cruise)*.5+cruise*(s-deceleration);
}
export function smoothRange(a:number,b:number,value:number):number {
  const t=Math.max(0,Math.min(1,(value-a)/(b-a)));return t*t*(3-2*t);
}
