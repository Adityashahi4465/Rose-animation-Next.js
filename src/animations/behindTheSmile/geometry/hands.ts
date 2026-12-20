import { CatmullRomCurve3, Vector3 } from 'three';
import { createTarget, gauss, put, randomSource } from './surface';

// Distance from centre, elevation, depth and soft tissue radius at each joint.
// Left hand seen from above, right palm turned toward the viewer.
type Joint = [number,number,number,number];
const dorsal: Joint[][] = [
  [[2.95,.48,-.17,.31],[2.05,.39,-.11,.237],[1.64,.33,-.04,.206],[1.24,.29,.02,.292],[.99,.255,.025,.269]],
  [[1.32,.42,.01,.146],[.94,.445,.07,.104],[.55,.409,.1,.083],[.285,.335,.11,.071],[.11,.296,.103,.064]],
  [[1.35,.296,.04,.143],[.96,.29,.096,.109],[.59,.168,.13,.087],[.451,-.075,.156,.075],[.374,-.232,.175,.061]],
  [[1.38,.18,.04,.134],[1.02,.117,.094,.098],[.741,-.025,.163,.08],[.641,-.252,.19,.072],[.535,-.387,.205,.058]],
  [[1.39,.113,.03,.115],[1.133,-.004,.074,.084],[.94,-.138,.124,.069],[.883,-.318,.158,.056],[.79,-.405,.17,.049]],
  [[1.38,.26,-.08,.149],[1.02,.216,-.127,.127],[.711,.194,-.15,.094],[.404,.143,-.14,.073],[.302,.055,-.13,.062]]
];
const palm: Joint[][] = [
  [[2.97,.23,-.19,.337],[2.03,.19,-.09,.249],[1.69,.155,-.06,.219],[1.28,.102,.01,.337],[1.09,.055,.002,.295]],
  [[1.40,.254,0,.154],[.982,.25,.059,.118],[.607,.289,.042,.087],[.343,.285,.086,.072],[.184,.248,.135,.062]],
  [[1.36,.124,.04,.159],[.969,.122,.091,.119],[.582,.026,.105,.092],[.286,-.103,.162,.078],[.133,-.204,.221,.067]],
  [[1.39,.047,.056,.15],[1.01,-.047,.105,.114],[.728,-.18,.146,.085],[.537,-.331,.233,.073],[.451,-.382,.35,.059]],
  [[1.41,-.063,.04,.137],[1.09,-.176,.096,.101],[.924,-.306,.169,.075],[.871,-.394,.28,.062],[.818,-.405,.409,.051]],
  [[1.526,.172,.027,.184],[1.26,.287,.092,.167],[1.075,.457,.136,.106],[.883,.512,.173,.093],[.722,.576,.20,.074]]
];

// Rasterise the front envelope of the overlapping tissue volumes once.
// The smooth maximum joins the thenar pad, knuckles and finger webs.
function envelope(paths: Joint[][]){
  const scale=320, width=920, height=534;
  const depth=new Float32Array(width*height).fill(-2);
  const digit=new Uint8Array(depth.length), along=new Float32Array(depth.length);
  const nail=new Float32Array(depth.length);
  const point=new Vector3();
  const layer=depth.slice(), progress=new Float32Array(depth.length), bed=new Float32Array(depth.length);
  paths.forEach((joints,k)=>{
    layer.fill(-2);
    const curve=new CatmullRomCurve3(joints.map(([x,y,z])=>new Vector3(x,y,z)));
    const steps=k===0?180:140;
    for(let h=0;h<=steps;h++){
      const t=h/steps, u=t*(joints.length-1), j=Math.min(joints.length-2,Math.floor(u));
      curve.getPoint(t,point);
      const r=joints[j][3]+(joints[j+1][3]-joints[j][3])*(u-j);
      const cx=point.x*scale, cy=(point.y+.66)*scale, radius=r*scale;
      const tangent=curve.getTangent(t);
      for(let y=Math.max(0,Math.ceil(cy-radius));y<=Math.min(height-1,cy+radius);y++){
        const dy=(y-cy)/radius;
        for(let x=Math.max(0,Math.ceil(cx-radius));x<=Math.min(width-1,cx+radius);x++){
          const dx=(x-cx)/radius, q=1-dx*dx-dy*dy;
          if(q<=0)continue;
          const idx=y*width+x;
          const z=point.z+r*Math.sqrt(q)*(k?.89:.62);
          if(z<=layer[idx])continue;
          layer[idx]=z;
          progress[idx]=t;
          const lateral=(dx*tangent.y-dy*tangent.x);
          bed[idx]=paths===dorsal&&k>0&&k<5&&t>.84&&
            (lateral/.69)**4+((t-.935+Math.min(0,dx)*-.064)/.099)**4<1?1:0;
        }
      }
    }
    for(let i=0;i<depth.length;i++){
      const z=layer[i],prev=depth[i];
      if(z<-1)continue;
      const radius=.012+(digit[i]===0||k===5?.13:0)*Math.max(0,1-progress[i]*2.3);
      const overlap=Math.max(0,1-Math.abs(z-prev)/radius);
      depth[i]=Math.max(z,prev)+radius*.25*overlap*overlap;
      if(z>prev){
        digit[i]=k;
        along[i]=progress[i];
        nail[i]=bed[i];
      }
    }
  });
  for(let i=0;i<depth.length;i++){
    if(depth[i]<-1)continue;
    const x=i%width/scale,y=Math.floor(i/width)/scale-.66,t=along[i];
    if(digit[i]){
      depth[i]+=.004*gauss(t-.49,.003)-.0015*gauss(t-.53,.0003)-.001*gauss(t-.78,.0004)+.002*nail[i];
    }else if(paths===palm){
      depth[i]-=.006*gauss(x-1.2-.24*y,.0006)+.004*gauss(x-1.46+.91*y*y,.0007);
    }else{
      depth[i]+=.004*Math.cos(41*y-7*x)*gauss(x-1.28,.066);
    }
  }
  // Soften intersections while preserving occlusion between overlapping digits.
  const filtered=depth.slice();
  for(let pass=0;pass<7;pass++){
    for(let i=width+1;i<depth.length-width-1;i++){
      if(depth[i]<-1)continue;
      let sum=0, count=0;
      for(let row=-width;row<=width;row+=width){
        for(let j=i+row-1;j<=i+row+1;j++){
          if(Math.abs(depth[i]-depth[j])<.035){sum+=depth[j];count++}
        }
      }
      filtered[i]=sum/count;
    }
    depth.set(filtered);
  }
  return {width,scale,depth,digit,along,nail};
}

export function buildHands(count:number){
  const target=createTarget(count), random=randomSource(8821);
  const fields=[envelope(dorsal),envelope(palm)];
  for(let i=0;i<count;i++){
    const side=random()<.5?-1:1;
    const {width,scale,depth,digit,along,nail}=fields[side<0?0:1];
    let j,x,fade;
    do{
      j=Math.floor(random()*depth.length);
      x=j%width/scale;
      fade=Math.min(1,(2.78-x)/.84);
    }while(depth[j]<-1||random()>fade);
    const y=Math.floor(j/width)/scale-.66;
    const nx=(depth[j-4]-depth[j+4])*scale*.125*side, ny=(depth[j-width*4]-depth[j+width*4])*scale*.125;
    const l=Math.hypot(nx,ny,1), scatter=.0032+.39*(1-fade)**2;
    put(target,i,[side*x+(random()-.5)*scatter,y+(random()-.5)*scatter,depth[j]],
      [nx/l,ny/l,1/l],nail[j]?'#ffc6ba':'#e58b62',nail[j]?12:10,side,digit[j],along[j],
      fade*(.68+.32*random()));
  }
  return target;
}







