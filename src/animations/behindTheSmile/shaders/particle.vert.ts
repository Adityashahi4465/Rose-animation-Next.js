import { particleFlowGLSL } from '../effects/particleFlow';

export const particleVertex = `
precision highp float;
attribute vec3 color;
attribute vec3 handPosition;
attribute vec3 handNormal;
attribute vec3 handColor;
attribute vec3 lipPosition;
attribute vec3 lipNormal;
attribute vec3 lipColor;
attribute vec4 eyeDetail;
attribute vec4 handDetail;
attribute vec4 lipDetail;
attribute float seed;
uniform float uTime, uFrom, uTo, uMorph, uAssembly, uBlink, uSmile;
uniform float uOpacity, uSize, uViewport, uTears, uGesture;
varying vec3 vColor;
varying float vAlpha, vGlow;
${particleFlowGLSL}
void target(float id, out vec3 p, out vec3 n, out vec3 c, out vec4 d) {
  p = position; n = normal; c = color; d = eyeDetail;
  if (id > 0.5 && id < 1.5) { p = handPosition; n = handNormal; c = handColor; d = handDetail; }
  if (id > 1.5) { p = lipPosition; n = lipNormal; c = lipColor; d = lipDetail; }
  if ((d.x>=1. && d.x<=3.) || d.x==8. || d.x==9.) {
    float blink=clamp(uBlink+.006*sin(14.*uTime+p.x),0.,1.);
    float gap=min(1.-d.z-.84*blink,d.z-.16*blink);
    if(d.x==8.)gap=1.;
    if(gap<0.){
      float fullness=sin(3.14159*d.z)*smoothstep(.0,.24,d.w);
      vec3 lidTone=mix(vec3(.052,.012,.08),vec3(.34,.12,.084),fullness);
      c=mix(vec3(.018,.004,.022),lidTone,smoothstep(.0,.12,-gap));
      n=normalize(vec3(n.x*1.45,d.z-.48,1.));
      d.x=4.; p.z+=.019+.018*fullness;
    }else if(d.x==2.||d.x==3.||d.x==9.) p.x+=.005*sin(uTime*1.7);
  }
  if(d.x==6.) p.y+=(d.w-(d.w<0.?.157*d.z:0.))*uBlink;
  if(d.x==7.) p.x+=.037*d.z*sin(uTime*.82+p.y*2.+d.y);
  if (d.x >= 10.0 && d.x <= 12.0) {
    if(d.x==11.){
      p.x-=d.y*.164*smoothstep(.0,.48,uSmile);
      p.y+=uSmile*.121;
    }else{
      float pulse=sin(uTime*uGesture+d.y*.74);
      float a=.034*pulse;
      vec2 pivot=vec2(d.y*1.7,.26);
      mat2 rot=mat2(cos(a),sin(a),-sin(a),cos(a));
      p.xy=pivot+rot*(p.xy-pivot);
      n.xy=rot*n.xy;
      float reach=smoothstep(.28,1.,d.w)*step(.5,d.z);
      p.x+=d.y*(.038*pulse+.027*reach*sin(uTime*uGesture+d.z));
      p.z+=.061*reach*pulse;
      p.y+=.046*reach*sin(uTime*uGesture+d.z*.65);
    }
  }
  if (d.x >= 13.0 && d.x <= 15.0) {
    float corners = pow(min(1.,abs(d.z)), 2.4)*exp(-6.*p.y*p.y);
    p.y += uSmile * ((0.119+.014*d.y) * corners - 0.007);
    p.x *= 1.0 + uSmile * 0.025;
    n.y -= uSmile * corners * 0.15;
  }
}
void main() {
  vec3 a, an, ac, b, bn, bc; vec4 ad, bd;
  target(uFrom, a, an, ac, ad); target(uTo, b, bn, bc, bd);
  // Wider organic stagger + silky quintic ease so particles sweep in flowing waves.
  float t = clamp((uMorph - seed * .28) / .72, 0., 1.);
  float travel = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  float disperse = uFrom==uTo ? 0. : sin(travel * 3.14159265);
  float assembleArc = sin(uAssembly * 3.14159265);
  float flight = max(disperse, assembleArc * 0.85);
  vec3 cloud = vec3(sin(seed * 123.4), cos(seed * 293.8), sin(seed * 631.1)) * (2.6 + seed * 2.4);
  vec3 p = mix(a, b, travel);
  // 3D vortex ribbon swirl mid-flight (zero effect once settled)
  float swirlAng = disperse * (1.85 + seed * 1.45) + (1.0 - uAssembly) * (1.4 + seed * 1.2);
  float cs = cos(swirlAng), sn = sin(swirlAng);
  p.xz = mat2(cs, -sn, sn, cs) * p.xz;
  p += (cloud * 0.42 + flow(p * 0.85 + seed * 9.0, uTime * 1.1) * 0.92) * disperse;
  vec3 openCloud = cloud + flow(cloud * 0.7, uTime) * 0.65;
  p = mix(openCloud, p, uAssembly);
  p += 0.002 * sin(uTime * 1.4 + p.y * 2.0) * uAssembly;
  vec3 n = normalize(mix(an, bn, travel));
  vec3 c = mix(ac, bc, travel);
  vec4 detail = travel < 0.5 ? ad : bd;
  vec3 key = normalize(vec3(-0.65, 0.9, 0.65));
  float diffuse = max(0.0, dot(n, key));
  float rim = pow(1.0 - max(0.0, dot(n, vec3(0.,0.,1.))), 2.8);
  float spec = pow(max(0.0, dot(n, normalize(key + vec3(0.,0.,1.)))), 35.0);
  vec3 lit = c * (0.055 + 1.1 * diffuse) + vec3(0.045, 0.08, 0.12) * rim;
  lit += vec3(1.0, 0.80, 0.64) * spec * 0.10;
  vGlow=0.;
  float fine=1.;
  float flash=pow(.5+.5*sin(seed*7321.+uTime*1.8),8.);
  if(detail.x==0.){
    float w=detail.w;
    float grazing=pow(abs(n.x),1.5);
    vec3 bounce=mix(vec3(.052,.014,.19),vec3(.022,.086,.19),smoothstep(-.4,.7,p.x));
    lit=c*(.055+1.16*diffuse*diffuse)+w*bounce*(.09+.9*grazing+.28*(1.-diffuse));
    lit+=w*vec3(.33,.16,.074)*spec;
    lit*=.55+.45*w;
    if(seed>.975){
      vGlow=flash*1.8;
      lit+=mix(vec3(.28,.13,1.),vec3(1.,.62,.27),diffuse)*(.21+vGlow);
    }
  }else if(detail.x==1. || detail.x==2. || detail.x==3.){
    lit=c+vec3(.007,.016,.032)*pow(detail.z,4.);
    fine=.75;
  }else if(detail.x==4.){
    lit=c*(.27+.62*diffuse)+vec3(.036,.009,.073)*(1.-diffuse);
  }else if(detail.x==5.||detail.x==6.||detail.x==7.){
    lit=c; fine=(detail.x==7.?.59:detail.x==6.?.52:.68)*(1.-.57*detail.z);
    if(detail.x==7.)lit*=.68+flash*.55;
  }else if(detail.x==8.||detail.x==9.){
    lit=c*(detail.x==8.?.78+uTears:1.);vGlow=.85;fine=.62;
  }
  if(detail.x>=10. && detail.x<=12.){
    float edge=pow(max(0.,1.-abs(n.z)),1.3);
    vec3 cool=mix(vec3(.18,.055,.52),vec3(.032,.27,.52),smoothstep(-1.,1.,p.x));
    float w=1.-smoothstep(1.75,2.8,abs(p.x));
    lit=c*(.046+.8*diffuse*diffuse)+w*cool*(.14+.89*edge);
    lit+=w*spec*vec3(.36,.19,.084);
    if(seed>.949){
      vGlow=flash*2.;
      lit+=mix(cool*1.7,vec3(1.,.54,.21),diffuse)*(.38+vGlow);
    }
    if(seed>.996){lit+=flash*vec3(1.46,1.05,.8);}
    fine=seed>.996?.92:.55;
  }
  if(detail.x==11.){
    float fade=(1.-smoothstep(.12,.85,detail.w))*(1.-smoothstep(.65,1.,uSmile));
    lit*=.52*fade;
    fine*=fade;
    if(seed>fade)fine=0.;
  }
  if(detail.x==13.||detail.x==15.){
    bool skin=detail.x==15.;
    float w=skin?detail.w:1.;
    vec3 bounce=mix(vec3(.052,.014,.19),vec3(.022,.086,.19),smoothstep(-.4,.7,p.x));
    lit=c*(.055+1.16*diffuse*diffuse)+w*bounce*(.09+.9*pow(abs(n.x),1.5)+.28*(1.-diffuse));
    lit+=w*vec3(.33,.16,.074)*spec;
    if(!skin){
      lit+=c*.18+vec3(.7,.33,.24)*spec*spec;
      lit*=.28+.72*smoothstep(.0,.28,detail.w);
    }
    if(seed>(skin?.973:.937)){
      vGlow=flash*2.;
      lit+=mix(vec3(.34,.094,.78),vec3(1.,.58,.22),diffuse)*(.24+vGlow);
    }
    fine=skin?.69:.55;
  }
  if(detail.x==14.){lit=c;fine=.52;}
  // Luminous stardust flare strictly during mid-flight transitions (settles cleanly to exact sculpture color)
  vec3 flightTint = mix(vec3(0.68, 0.34, 1.0), vec3(1.0, 0.78, 0.46), seed);
  float flightGlow = flight * (0.42 + 0.58 * flash);
  lit = mix(lit, lit * 0.65 + flightTint * (0.95 + 0.65 * flash), flight * 0.68);
  vGlow = max(vGlow, flightGlow * 1.4);
  vColor = lit;
  vAlpha = step(.001,fine) * uOpacity * (0.94 + seed * 0.06);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float flightSize = 1.0 + flight * (0.48 + 0.35 * seed);
  gl_PointSize = clamp(uSize * uViewport / -mv.z * (0.88 + seed * 0.26) * fine * flightSize, 1.0, 10.5);
}
`;









