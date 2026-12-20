import { gauss as g } from './surface';

// Transverse sections from medial canthus to temple. Cubic Hermite
// interpolation keeps the first derivative continuous across landmarks.
function section(a: number[], t: number) {
  const s = Math.max(0, Math.min(1,t))*(a.length-1);
  const i = Math.min(a.length-2,Math.floor(s)), f=s-i;
  const b=a[i], c=a[i+1], m=(c-(a[i-1]??b))/2, n=((a[i+2]??c)-b)/2;
  return b+f*(m+f*(3*(c-b)-2*m-n+f*(2*(b-c)+m+n)));
}
const upper=[-.048,.022,.102,.15,.157,.139,.101,.059,.018];
const lower=[-.048,-.051,-.087,-.115,-.126,-.121,-.093,-.042,.018];
const brow=[.555,.585,.61,.647,.672,.68,.638,.552,.45];
export const browY=(t:number,s:number)=>section(brow,t)+.022*s*(1-t);
export const eyeU=(x:number)=>(Math.abs(x)-.385)/1.035;
export const eyeX=(t:number,s:number)=>s*(.385+1.035*t);
export function lid(t:number,s:number,up:boolean){
  return section(up?upper:lower,t)+.012*s*(1-t)+.008*s*Math.sin(t*5);
}
export function globe(t:number,y:number){
  return .315-.141*((t-.455)*2)**2-.65*y*y-.105*t;
}
export function skinZ(x:number,y:number){
  const a=Math.abs(x), s=Math.tanh(x*10), t=eyeU(x);
  const h=y-.017*s*g(a-.9,.42);
  const dome=.23-.082*x*x-.066*(y-.84)**2-.19*g(a-1.93,.122);
  const bridge=(.40-.21*Math.tanh((h+.06)*2.4))*g(a,.078+.038*g(h+.5,.15))*g(h+.24,.73);
  const orbit=g(a-.91,.43);
  const ridge=.129*orbit*g(h-.526+.085*(a-1),.065);
  const socket=-.105*orbit*g(h-.17,.107)-.06*g(a-.395,.034)*g(h-.09,.07);
  const cheek=.18*g(a-1.04,.51)*g(h+.455,.125)+.049*g(a-.56,.15)*g(h+.51,.19);
  const base=dome+bridge+ridge+socket+cheek;
  const u=Math.min(1,Math.max(0,t)), top=lid(u,s,true), bottom=lid(u,s,false);
  const d=Math.max(0,y-top,bottom-y), up=y>top;
  const span=Math.sin(Math.PI*u), outside=(t-u)*1.035;
  const fold=.066+.094*span;
  const contact=globe(t,up?top:bottom)+.012;
  const relief=up ? .023*g(d-.055,.003)-.037*g(d-fold,.0012)
    : .013*g(d-.034,.0014)-.014*g(d-.108,.002);
  const blend=g(outside,.027)*g(d,.038+(up?.017:-.007)*span);
  return base+(contact-base+relief*span*(2-span))*blend;
}
export function surfaceZ(x:number,y:number){
  const t=eyeU(x), s=Math.sign(x);
  return t>=0&&t<=1&&y<=lid(t,s,true)&&y>=lid(t,s,false)?globe(t,y):skinZ(x,y);
}


