import { createTarget, gauss as g, normalAt, put, randomSource, type AnatomyTarget, type V3 } from './surface';

const clamp=(n:number)=>Math.max(0,Math.min(1,n));
const width=.84;

// Two separate inner margins form a dark, slightly parted mouth. Across the
// outer border the vermilion rolls smoothly into the surrounding skin.
function margins(x:number){
  const t=x/width, a=Math.abs(t), taper=clamp(1-t*t);
  const seam=.008*t-.034*t*t+.014*g(a-.42,.033)-.016*g(t,.021);
  const gap=.029*taper**1.7;
  const bow=(.178+.048*g(a-.26,.023)-.014*g(t,.012))*taper**1.34;
  const pad=(.223+.019*g(a-.31,.062))*taper**1.57;
  return {top:seam+gap,bottom:seam-gap,bow,pad,t};
}

function surface(x:number,y:number):V3{
  const {top,bottom,bow,pad,t}=margins(x);
  const a=Math.abs(t), upper=y>=top, height=upper?bow:pad;
  const distance=upper?y-top:bottom-y;
  const f=clamp(distance/(height+.0001));
  const roll=distance-height;
  const volume=clamp(1-t*t)**.83;
  const arch=.167-.121*t*t-.046*y*y;
  const philtrum=.033*g(a-.198,.009)*g(y-.3,.039);
  const chinFold=-.049*g(y+.331,.004)*g(t,.334);
  const corner=-.049*g(a-.97,.016)*g(y+.028,.006);
  const pillows=upper?.045*g(t,.041):.026*g(a-.34,.066);
  const projection=(upper?.151:.183)+pillows;
  const profile=upper?(.71+.34*Math.sin(f*3.22)-.38*f*f):
    (.82+.245*Math.sin(f*3.96)-.43*f*f);
  const grooves=.00125*Math.sin(132*t+3*Math.sin(23*t)+2*Math.sin(5*f+t*13))
    *Math.sin(Math.PI*f)*volume;
  const lip=projection*profile*volume*g(Math.max(0,roll),upper?.005:.003);
  return [x,y,arch+lip+grooves+philtrum+chinFold+corner];
}

export function buildLips(count:number,hands:AnatomyTarget){
  const target=createTarget(count), rnd=randomSource(71231);
  let sample=0;
  for(let i=0;i<count;i++){
    const j=i*3,k=i*4;
    // Preserve the index fingertips from the previous pose. Keep palms and
    // other fingers outside the macro crop as the smile forms.
    if(hands.detail[k+2]===1 && Math.abs(hands.position[j])<.91){
      const side=hands.detail[k+1], x=Math.abs(hands.position[j]);
      target.position.set([side*((side<0?.934:.875)+x*.84),hands.position[j+1]-(side<0?.342:.251)-.43*x,.226+hands.position[j+2]*.44],j);
      target.color.set(hands.color.subarray(j,j+3),j);
      target.normal.set(hands.normal.subarray(j,j+3),j);
      target.detail.set([11,side,1,x],k);
      continue;
    }
    let x,y,weight;
    do{
      sample++;
      x=((sample*.754877666%1)-.5)*2.77+(rnd()-.5)*.002;
      y=((sample*.569840291%1)-.5)*1.29+(rnd()-.5)*.002;
      const edge=(x/1.29)**2+(y/.611)**2+.068*Math.sin(13*x+6*y)+.034*Math.sin(31*y-9*x);
      weight=clamp((1.04-edge)*1.72);
    }while(rnd()>weight);
    const {top,bottom,bow,pad,t}=margins(x);
    const upper=y>=top, side=Math.sign(x);
    if(y<top&&y>bottom){
      put(target,i,[x,y,.139-.127*t*t],[0,0,1],'#2c091c',14,side,t,0,.36);
      continue;
    }
    const f=(upper?y-top:bottom-y)/((upper?bow:pad)+.0001);
    const p=surface(x,y), scatter=.23*(1-weight)**3;
    const lip=f<1,shade=lip?(.15+.85*clamp(4*f))*(1-.62*Math.abs(t)**3):weight*.69;
    put(target,i,[x+(rnd()-.5)*scatter,y+(rnd()-.5)*scatter,p[2]],normalAt(surface,x,y),
      lip?(upper?'#be395f':'#ea536b'):'#df865e',lip?13:15,side,t,lip?f:weight,shade*(.71+.5*rnd()));
  }
  return target;
}


