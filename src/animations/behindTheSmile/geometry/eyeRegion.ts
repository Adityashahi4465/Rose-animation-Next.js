import { CatmullRomCurve3, Color, Vector3 } from 'three';
import { createTarget, gauss as g, normalAt, put, randomSource, type V3 } from './surface';
import { eyeU, eyeX, lid, globe, skinZ, browY } from './sculpt';
export { skinZ } from './sculpt';

const skin=(x:number,y:number):V3=>[x,y,skinZ(x,y)];
const sat=(x:number)=>Math.max(0,Math.min(1,x));

export function buildEyeRegion(count:number){
  const target=createTarget(count), rnd=randomSource(7429);
  const c=new Color(), rose=new Color('#ae4469'), purple=new Color('#663eb1');
  const gold=new Color('#d5813a');
  const locks:CatmullRomCurve3[]=[], brows:CatmullRomCurve3[]=[], lashes:CatmullRomCurve3[]=[];
  const v=new Vector3();
  for(const s of [-1,1]){
    for(let k=0;k<1800;k++){
      const cluster=k%36, phase=cluster*.87, j=(rnd()-.5)*.045;
      const a=1.72+.22*Math.cos(phase)+j, z=.32+.09*Math.sin(phase);
      const sweep=cluster<9, wisp=cluster===10 || (s<0&&cluster===13);
      const path=sweep?[
        [.22,1.38+j,.35],[.84,1.27-.035*cluster+j,.43],
        [1.48,.88-.045*cluster+j,.46],[a+.25,.12+j,.28]
      ]:wisp?[[.14,1.53,.33],[s<0?.82:.53,.86,.49],[s<0?1.48:1.23,.52,.54],[s<0?1.21:1.62,-.39,.39]]:
        [[a-.53,1.51,.19],[a-.13,.95,z],[a,.35,z+.08],
          [a+.074*Math.sin(phase),-.23,z],[a+.32,-.93+.23*Math.sin(phase),.07]];
      locks.push(new CatmullRomCurve3(path.map(([x,y,d],i)=>new Vector3(
        s*(x+j*i+.036*Math.sin(phase+i)),y+.09*s,d+j))));
    }
    for(let k=0;k<560;k++){
      const t=rnd(), x=s*(.32+1.22*t+.075*(rnd()-.5)), y=browY(t,s)+(rnd()-.5)*(.135-.09*t)*(.55+.45*sat(t*6));
      const dx=s*(.038+.111*t), dy=(.074-.15*t*t)*(.65+rnd()*.56);
      brows.push(new CatmullRomCurve3([0,.46,1].map(f=>{
        const a=x+dx*f,b=y+dy*f+.014*Math.sin(f*Math.PI);
        return new Vector3(a,b,skinZ(a,b)+.011);
      })));
    }
    for(let k=0;k<230;k++){
      const up=k<155,t=.065+.93*rnd(),x=eyeX(t,s),y=lid(t,s,up);
      const len=(up?.145:.045)*(.46+.54*Math.sin(t*2.5))*(.37+.82*rnd());
      const dx=s*len*(t*1.35-.45+.56*rnd()),z=globe(t,y)+.022;
      lashes.push(new CatmullRomCurve3([new Vector3(x,y,z),
        new Vector3(x+dx*.33,y+len*(up?.16:-.43),z+.068),
        new Vector3(x+dx,y+len*(up?1:-1),z+.102)]));
    }
  }
  let sample=0;
  for(let i=0;i<count;i++){
    const pick=rnd(),s=rnd()<.5?-1:1;
    if(pick<.605){
      let x,y,a,weight;
      do{
        // Progressive low-discrepancy coverage survives adaptive draw ranges.
        sample++;
        x=((sample*.754877666%1)-.5)*4.46+(rnd()-.5)*.004;
        y=(sample*.569840291%1)*2.24-.86+(rnd()-.5)*.004;
        a=Math.abs(x);
        const edge=(a/2.04)**4+((y-.24)/1.13)**4+.093*Math.sin(9*x+4*y)+.06*Math.sin(16*y-5*x);
        weight=sat((1.06-edge)*1.68)*sat((y+.8+.08*Math.cos(6*x))/.43);
      }while(rnd()>weight);
      const t=eyeU(x),side=Math.sign(x),top=lid(t,side,true),low=lid(t,side,false);
      if(t>0&&t<1&&y<top&&y>low){i--;continue}
      const d=Math.max(y-top,low-y), socket=g(a-.89,.37);
      const crease=g(d-.135,.0016)*socket;
      const shade=(.14+.86*weight)*(.98-.54*socket*g(y-.18,.19)-.23*crease)
        *(.35+.65*g(a,.98))*(.74+.34*rnd());
      const p=skin(x,y), scatter=(1-weight)**3*.35;
      put(target,i,[x+scatter*(rnd()-.5),y+scatter*(rnd()-.5),p[2]+scatter*rnd()],
        normalAt(skin,x,y),'#FFD194',0,side,d,weight);
      c.set('#eb955f').lerp(rose,.72*socket*g(d,.018)).lerp(purple,.65*sat(a-1.02))
        .multiplyScalar(shade).toArray(target.color,i*3);
    }else if(pick<.78){
      const t=rnd(), x=eyeX(t,s), high=lid(t,s,true),low=lid(t,s,false);
      const wet=pick>.761, f=wet?rnd()*(.012+.044*g(t-.48,.066)):rnd(), y=low+(high-low)*f;
      const dx=x-s*.865+.027,dy=y-.019,r=Math.hypot(dx,dy)/.223;
      const angle=Math.atan2(dy,dx), duct=t<.079;
      const shade=(.17+.83*sat((high-y)*8))*(.33+.67*Math.sin(t*Math.PI));
      let kind=1;
      c.set(duct?'#ad4659':'#bbc5d4').lerp(rose,.46*Math.pow(Math.abs(2*t-1),3)).multiplyScalar(.34*shade);
      if(r<1){
        kind=2;
        const warp=angle+.021*Math.sin(17*angle+4*r)+.01*Math.sin(angle*41-r*5);
        const fiber=.53+.22*Math.sin(warp*103)+.15*Math.sin(187*warp+r*9)+.10*Math.cos(46*warp);
        c.set('#237888').lerp(gold,sat(1.53-r*1.37+.32*Math.sin(angle*11)))
          .multiplyScalar((.085+fiber**2*.98)*shade*(.13+.87*sat((high-y)*5))*sat((1-r)*6)*sat((r-.39)*16));
        if(r<.414){kind=3;c.set('#070617')}
      }
      if(wet&&!duct){kind=8;c.set('#a8e2ff').multiplyScalar((.08+1.7*rnd()**9)*(.23+.77*g(t-.48,.087)))}
      if(Math.hypot(dx+.073,(dy-.054)*1.4)<.021||Math.hypot(dx-.067,dy+.061)<.007){
        kind=9;c.set('#fff1e6').multiplyScalar(3);
      }
      put(target,i,[x,y,globe(t,y)+(wet?.058:.012*sat(1-r))],[t-.43,y,1],
        '#ffffff',kind,s,f,high-low);
      c.toArray(target.color,i*3);
    }else{
      const kind=pick<.819?5:pick<.852?6:7;
      const list=kind===5?brows:kind===6?lashes:locks;
      const k=kind===7&&rnd()<.46 ? (s<0?0:1800)+Math.floor(rnd()*36) : Math.floor(rnd()*list.length);
      const curve=list[k],f=rnd();
      curve.getPoint(f,v);
      const t=eyeU(curve.points[0].x),side=Math.sign(v.x);
      const delta=kind===6?(k%230<155?-.84:.16)*(lid(t,side,true)-lid(t,side,false)):0;
      const hue=kind===7?['#7845ff','#432362','#27346d','#ec4899','#683747','#ffd194'][k%17<5?k%5:k%43===0?5:1]:kind===5?'#532337':'#1c0b1e';
      put(target,i,[v.x,v.y,v.z],[0,0,1],hue,kind,side,f,delta,
        kind===7?.26+1.1*Math.sin(6*f+k%36)**8:.46);
    }
  }
  return target;
}


