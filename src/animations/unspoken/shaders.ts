const vertBody=`
 float s=seed; float f=smoothstep(0.,1.,clamp(morph*1.23-s*.23,0.,1.));
 vec3 p=mix(positionA,positionB,f); vec3 n=normalize(mix(normalA,normalB,f)+vec3(.0001)); vec3 c=mix(colorA,colorB,f);
 float burst=sin(f*3.14159265); float a=6.2831853*s+time*.6; p+=vec3(cos(a),sin(a*1.7),sin(a)) * burst * (.12+.52*s); p+=n*sin(time*1.8+s*100.)*.005;
 if(kind>2.5&&kind<3.5){p.z+=abs(p.x)*sin(time*3.)*.20*f;}
 if(kind>3.5&&kind<4.5){p*=1.+.018*sin(time*4.5)*f;}
 if(effect>.5){float life=fract(positionA.x+time*(.08+.09*positionA.z));float angle=positionA.y*6.2831853+time*.29;float r=.5+positionA.z*1.65+life*.4;float alpha=sin(life*3.14159265);p=vec3(cos(angle)*r,(life-.5)*3.45,sin(angle)*r);c=mix(vec3(.13,.17,.4),vec3(1.,.35,.18),positionA.z)*alpha*.46;
 if(kind<.5 && seed<.61){float tail=positionA.x*.78;float head=fract(time/7.2)*1.95-.05;float h=head-tail;float v=clamp(h,0.,1.);angle=v*6.2831853*2.35+time*.55; r=.16+.10*v+.85*smoothstep(.48,.98,v);r+=(positionA.z-.5)*.11;p=vec3(cos(angle)*r,-1.8+3.48*v,sin(angle)*r);c=mix(vec3(.015,.72,.16),vec3(.48,1.,.59),1.-positionA.x)*smoothstep(0.,.045,h)*(1.-smoothstep(.95,1.,h))*(1.-positionA.x)*1.4*smoothstep(.65,.95,morph);}
 if(kind>5.5&&kind<6.5){if(seed<.11){float a=positionA.y*6.2831853+time*1.2;float b=acos(2.*positionA.z-1.);float r=.025+.20*pow(positionA.x,2.);p=vec3(cos(a)*sin(b)*r,.09+cos(b)*r,sin(a)*sin(b)*r);c=vec3(1.,.64,.30)*(.45+.75*sin(positionA.x*3.14159265))*smoothstep(.52,1.,morph);}}
 }
 vec4 mv=VIEW*vec4(p,1.);vec4 clip=PROJ*mv;
 vec2 delta=clip.xy/clip.w-pointer;delta.x*=aspect;float push=(1.-smoothstep(0.,.22,length(delta)))*pointerStrength*.09;clip.xy+=normalize(delta+vec2(.0001))*push*clip.w/vec2(aspect,1.);
 gl_Position=clip;vec3 vn=normalize(mat3(VIEW)*n);float dif=abs(dot(vn,normalize(vec3(.45,.68,.8))));float rim=pow(1.-abs(dot(vn,normalize(-mv.xyz))),2.);float shade=.26+.81*dif+.37*rim;float tw=.79+.21*sin(time*2.1+s*83.);
 vColor=c*(effect>.5?1.:shade*tw*(.72+s*.55));vSeed=s;vEffect=effect;
 gl_PointSize=clamp((effect>.5?(1.0+2.4*pow(s,9.)):(.75+1.05*s+1.4*pow(s,30.)))*pixelRatio*6.6/max(.5,-mv.z)*sizeScale,1.,11.);
`;
const fragBody=`vec2 q=gl_PointCoord-.5;float d=length(q)*2.;if(d>1.)discard;float core=exp(-d*d*3.8);float edge=1.-smoothstep(.67,1.,d);float boost=vEffect>.5?1.45:1.18;vec3 c=vColor*(.34+.66*core)*boost; if(vEffect<.5&&vSeed>.992)c=mix(c,vec3(1.,.92,.82),.48);OUT=vec4(c,edge*(vEffect>.5?.68:1.));`;
const attr=`ATTR vec3 positionA;ATTR vec3 positionB;ATTR vec3 normalA;ATTR vec3 normalB;ATTR vec3 colorA;ATTR vec3 colorB;ATTR float seed;uniform float morph,time,pixelRatio,kind,effect,sizeScale,aspect,pointerStrength;uniform vec2 pointer;VARY vec3 vColor;VARY float vSeed,vEffect;`;
export const vertexShader=attr.replaceAll('ATTR','attribute').replaceAll('VARY','varying')+'void main(){'+vertBody.replaceAll('VIEW','modelViewMatrix').replaceAll('PROJ','projectionMatrix')+'}';
export const fragmentShader='varying vec3 vColor;varying float vSeed,vEffect;void main(){'+fragBody.replaceAll('OUT','gl_FragColor')+'}';
