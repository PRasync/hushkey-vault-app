import { SHORE_DATA_URI } from "./shoreData";

export interface SceneState {
  night: number;
  lamp: number;
  rough: number;
  gold: number;
  storm: number;
  aur: number;
  paused: boolean;
}

export interface SceneController {
  update: (next: Partial<SceneState>) => void;
  destroy: () => void;
}

const VS = `#version 300 es
in vec2 a;
void main(){gl_Position=vec4(a,0.,1.);}`;

const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D pd,pn,sd,sn,sh;
uniform float cut;
uniform vec2 R,O,M;
uniform float wetn;
uniform vec4 B;
uniform vec3 bolt;
uniform float D,Z,T,N,L,rough,gold,storm,aur,fb,fi,rr,flash,ang,boost,shade;
uniform vec3 tint;
uniform float tam;
const vec2 S=vec2(1672.,941.),LP=vec2(1264.,178.);
const float H=597.;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*n2(p);p=p*2.03+17.;a*=.5;}return v;}
float lum(vec3 c){return dot(c,vec3(.3,.59,.11));}
vec3 pl(vec2 p,float l){vec2 v=p/S;return mix(textureLod(pd,v,l).rgb,textureLod(pn,v,l).rgb,N);}
vec3 crisp(vec2 p){vec3 c=pl(p,0.);return max(c+(c-pl(p,1.9))*.3,0.);}
vec4 isl(vec2 p,float l){vec2 v=(p-vec2(784.,90.))/vec2(888.,600.);vec2 e=step(vec2(0.),v)*step(v,vec2(1.));if(e.x*e.y<.5)return vec4(0.);vec4 a=textureLod(sd,v,l),b=textureLod(sn,v,l);return mix(a,b,N);}
vec3 grade(vec3 c,vec2 p){float y=clamp(p.y/H,0.,1.5);
 float dusk=4.*N*(1.-N);vec3 g=mix(vec3(.62,.46,.78),vec3(1.12,.62,.42),smoothstep(.1,1.,y));float a=max(gold*.62,dusk*.55);vec3 w=lum(c)*g*1.16+c*.14;c=mix(c,w,a);c+=vec3(.2,.07,0.)*a*exp(-abs(p.y-H)/120.)*.55;return c;}
const vec3 HZ=vec3(.125,.158,.21);
vec3 roof(vec2 p){float q=H-p.y+44.;vec2 w=vec2((p.x-820.)/q,640./q);vec2 u=vec2(w.x*1.45-T*.012,w.y*1.3+T*.05);float a=fbm(u),b=fbm(u*2.3+a*1.9+vec2(-T*.028,T*.02)),n=smoothstep(.3,.86,a*.6+b*.58);
 vec3 c=mix(vec3(.018,.027,.045),vec3(.25,.305,.39),pow(n,1.8));c=mix(c,vec3(.34,.4,.49),pow(max(b-a*.35-.2,0.),2.)*1.1);
 float g=exp(-pow((p.x-bolt.x)/380.,2.))*(.3+.7*exp(-p.y/420.));vec3 fc=c+flash*vec3(.5,.6,.9)*(.14+n*.95)*g+flash*vec3(.05,.065,.1);c=mix(fc,1.-exp(-fc*1.25),smoothstep(.45,1.,lum(fc)));c=min(c,vec3(.8,.86,.98));
 return mix(c,HZ,smoothstep(230.,0.,H-p.y)*.86);}
float strike(vec2 p){float y=p.y,z=bolt.z,x=bolt.x+(n2(vec2(y*.011,z))-.5)*210.*(.25+y/H)+(n2(vec2(y*.05,z+3.))-.5)*42.+(n2(vec2(y*.21,z+9.))-.5)*9.,d=abs(p.x-x),v=(exp(-d/1.15)*1.5+exp(-d/9.)*.3)*smoothstep(20.,90.,y);
 for(int i=0;i<2;i++){float f=float(i),y0=170.+f*130.+60.*h(vec2(z,f)),s=f<.5?1.:-1.;if(y>y0){float x2=x+s*(y-y0)*.62+(n2(vec2(y*.06,z+20.+f*7.))-.5)*46.*min(1.,(y-y0)/40.),e=abs(p.x-x2);v+=(exp(-e/.8)*.85+exp(-e/6.)*.14)*exp(-(y-y0)/85.);}}return v;}
vec3 sky(vec2 p){vec2 sun=vec2(434.,mix(455.,300.,N));vec3 c=vec3(0.);
 if(storm<.985){float k=smoothstep(H,430.,p.y)*smoothstep(80.,280.,distance(p,sun));c=crisp(p+vec2(sin(T*.018)*22.*k,0.));
 if(N>.02){float s=h(floor(p/2.)),w=.5+.5*sin(T*(.7+s*1.9)+s*40.);c+=c*step(.72,lum(c))*(w-.6)*.55*N*step(60.,distance(p,vec2(434.,300.)))*step(80.,distance(p,vec2(434.,455.)));}
 if(aur>.01){vec3 ac=vec3(0.);for(int i=0;i<3;i++){float f=float(i),x=p.x*.0021+f*1.7,b=250.+f*62.+150.*(fbm(vec2(x*1.3+T*.022,f+T*.013))-.5)+40.*sin(x*2.6+T*.06);float d=b-p.y,r=.35+.65*n2(vec2(p.x*.021+f*9.+T*.09,T*.12));float I=smoothstep(-6.,26.,d)*exp(-max(d,0.)/(110.+50.*f))*r;ac+=I*mix(vec3(.16,1.,.62),vec3(.55,.28,1.),smoothstep(10.,230.,d));}c+=ac*aur*.56*(1.-smoothstep(.3,.75,lum(c)));}}
 if(storm>.01){vec3 s=roof(p);if(flash>.01)s+=strike(p)*flash*vec3(.86,.93,1.)*1.1;c=mix(c,s,storm);}
 return c;}
const float CH=3.3,FO=1000.;
float GA=1.;
vec3 swell(vec2 P,int n,float dz){vec3 r=vec3(0.);float k=.46,a=1.,A=mix(.19,.4,rough)*(1.+storm*.75);for(int i=0;i<n;i++){float f=float(i),g=-1.12+(.2+.085*f)*sin(f*2.41+.6);vec2 d=vec2(cos(g),sin(g));float x=dot(d,P)*k-T*.62*sqrt(9.8*k)+f*1.93,e=exp(sin(x)-1.),c=e*cos(x),w=a*smoothstep(1.1,4.5,6.283/(k*dz));r+=vec3((e-.46),c*k*d)*w;P-=d*c*a*.34/k*.9;k*=1.36;a*=.765;}return r*A*GA;}
vec3 env(vec2 d){float e=clamp(d.y,0.,1.4);vec2 q=vec2(820.+d.x*FO*.8,H-14.-e*430.);vec3 c=pl(vec2(clamp(q.x,20.,1652.),max(q.y,20.)),5.);if(storm>.01)c=mix(c,mix(HZ*1.25,vec3(.05,.068,.1),smoothstep(0.,.7,e))+flash*vec3(.3,.36,.52)*exp(-pow((q.x-bolt.x)/420.,2.)),storm);if(aur>.01)c+=vec3(.05,.42,.28)*aur*smoothstep(0.,.35,e)*smoothstep(1.3,.5,e);return c;}
float shore(vec2 p){vec2 v=(p-vec2(740.,560.))/vec2(932.,220.);return (textureLod(sh,clamp(v,vec2(.002),vec2(.998)),0.).r*255.-64.)*.5+max(0.,-v.x)*932.+max(0.,v.y-1.)*220.*3.;}
float tide(float x){float z=CH*FO/66.,g=GA;GA=.62+.76*n2(vec2((x-820.)/FO*z,z)*vec2(.055,.085)+vec2(T*.03,T*.1));vec2 P=vec2((x-820.)/FO*z,z);float t=clamp(swell(P,6,.35).x*FO/z*.95,-8.,13.);GA=g;return t;}
float lace(vec2 p){float a=n2(p),b=n2(p*2.1+4.7),c=n2(p*4.3+9.1);return 1.-abs(a*.55+b*.3+c*.15-.5)*2.;}
vec3 sea(vec2 p){float dy=max(p.y-H,.6),d=clamp(dy/344.,0.,1.),A=mix(.19,.4,rough)*(1.+storm*.75)*2.;
 float zf=CH*FO/dy,dz=zf/dy,z0=(CH-A*.95)*FO/dy,z1=(CH+A*.5)*FO/dy,sx=(p.x-820.)/FO,zz=zf;GA=.62+.76*n2(vec2(sx*zf,zf)*vec2(.055,.085)+vec2(T*.03,T*.1));
 if(dy>9.){float pz=z0,pd=1.;zz=z1;for(int i=1;i<=9;i++){float z=mix(z0,z1,float(i)/9.),y=CH-z*dy/FO,g=y-swell(vec2(sx*z,z),4,dz).x;if(g<0.){zz=mix(pz,z,pd/(pd-g));break;}pz=z;pd=g;}}
 vec2 P=vec2(sx*zz,zz);dz=zz/dy;vec3 w=swell(P,11,dz);vec2 rip=vec2(n2(P*vec2(5.,2.2)+T*vec2(.5,.9))-n2(P*vec2(5.,2.2)+T*vec2(.5,.9)+vec2(.35,0.)),n2(P*vec2(4.,2.6)-T*.7)-n2(P*vec2(4.,2.6)-T*.7+vec2(0.,.35)))*.22*smoothstep(.22,.05,dz);
 {vec2 e=P*vec2(15.,6.)+vec2(T*1.3,T*1.7);float b=n2(e);rip+=vec2(b-n2(e+vec2(.4,0.)),b-n2(e+vec2(0.,.4)))*.2*smoothstep(.07,.02,dz);}vec2 gr=w.yz+rip;vec3 n=normalize(vec3(-gr.x,1.,-gr.y)),V=normalize(vec3(-sx,dy/FO,-1.)),R0=reflect(-V,n);R0.y=abs(R0.y);
 float nv=max(dot(n,V),0.),F=min(.03+.97*pow(1.-nv,5.),mix(.6,.3,sqrt(d))),hh=clamp(w.x/A+.42,0.,1.);
 vec3 pal=pl(vec2(p.x,H+40.+dy*.9),6.);
 vec3 deep=mix(vec3(.02,.22,.52),vec3(.006,.022,.075),N),mid=mix(vec3(.10,.50,.82),vec3(.028,.085,.21),N),lit=mix(vec3(.38,.88,.86),vec3(.11,.25,.47),N);
 deep=mix(deep,pal*.6,.22);mid=mix(mid,pal,.25);
 vec3 rf=env(vec2(R0.x/max(R0.z,.35)*.7+sx,R0.y/max(R0.z,.25)*.8));rf=mix(rf,rf*vec3(.7,.93,1.13),(1.-N)*smoothstep(520.,1000.,p.x)*(1.-gold)*.8);
 vec2 mp=vec2(p.x+gr.x*70.,1322.-p.y*1.-abs(gr.y)*60.);vec4 im=isl(mp,2.2);float ia=im.a*smoothstep(650.,676.,p.y)*exp(-(p.y-660.)/150.);rf=mix(rf,im.rgb*mix(.9,.7,N),ia*.7);F=mix(F,max(F,.34),ia);
 vec3 c=mix(deep,mid,smoothstep(.12,.95,hh*.75+gr.y*.95+.12));float back=smoothstep(.4,.95,hh)*smoothstep(-.02,.3,gr.y);c=mix(c,lit,back*mix(.8,.5,N)*(1.-storm*.6));c=mix(c,rf,F);
 vec3 sd=normalize(vec3((434.-820.)/FO,(H-mix(455.,300.,N))/FO,1.));float sp=max(dot(R0,sd),0.),nz=n2(P*vec2(9.,3.4)+T*vec2(1.1,1.6))*.6+.4*n2(p*vec2(.23,.5)+T*vec2(.8,-1.3)),gl0=(pow(sp,70.)*.2+smoothstep(.9835,.9965,sp+(nz-.55)*.022)*(.35+.85*smoothstep(.35,.7,n2(p*vec2(.34,.62)+T*vec2(1.,-1.6)))))*(1.-storm*.94);c+=gl0*mix(vec3(.95,.8,.6),vec3(.8,.9,1.),N)*mix(.62,.9,d);
 float tw=smoothstep(.74,.93,nz)*smoothstep(.3,.9,hh)*(1.-storm);c+=tw*mix(vec3(.5,.52,.5),vec3(.16,.2,.28),N)*(.35+.65*d);
 float fz=clamp(dz*3.2,0.,1.),fn=lace(P*vec2(1.5,1.1)+vec2(T*.12,T*.32)),cap=smoothstep(mix(.99,.8,rough*.7+storm*.5),1.03,hh+.2*(n2(P*2.3+T*.4)-.5))*smoothstep(.4,.6,fn*.75+.3*n2(P*vec2(7.,4.))+hh*.14-.1),old=smoothstep(.8,.97,fn)*smoothstep(.5,.9,hh)*(.16+.3*rough+.4*storm);
 float foam=clamp(cap*1.15+old*(1.-fz),0.,1.);
 float s=shore(p);if(s<70.){float td=tide(p.x),q=n2(vec2(p.x*.045,p.y*.5)+vec2(T*.07,-T*.1))*.55+n2(vec2(p.x*.17,p.y*1.3)+vec2(-T*.05,T*.13))*.45,e=s+td*.9;float fr0=smoothstep(647.,659.,p.y);c*=mix(1.,.72,smoothstep(34.,0.,e)*fr0);
  float ln=fr0*smoothstep(7.+13.*storm,1.,e)*smoothstep(.3,.62,q+.1*rough),dr=smoothstep(1.5,.2,abs(e-15.-6.*sin(p.x*.021+T*.3)-q*12.))*smoothstep(.46,.66,q)*.5*fr0;foam=max(foam,max(ln*.72,dr)*(.75+.25*storm));}
 vec3 fc=mix(vec3(.97,.99,1.),vec3(.36,.45,.6),N)*(.86+.14*nz);fc=mix(fc,fc*vec3(1.04,.97,.9),(1.-N)*smoothstep(700.,300.,p.x)*.8);if(storm>.01)fc=mix(fc,vec3(.42,.5,.6),storm);c=mix(c,fc,foam);
 vec3 far=crisp(vec2(p.x+sin(p.y*.4+T*.5)*.8,max(p.y,H+2.)));{float m=smoothstep(925.,950.,p.x)*smoothstep(1090.,1060.,p.x);if(m>0.)far=mix(far,crisp(vec2(p.x-130.,max(p.y,H+2.))),m);}if(storm>.01)far=mix(far,vec3(lum(far))*vec3(.5,.62,.8)*.8,storm);float tf=n2(vec2(p.x*.16,p.y*.6)+vec2(T*.7,-T*.9));far+=smoothstep(.62,.95,lum(far))*smoothstep(.6,.92,tf)*.3;c=mix(far,c,smoothstep(10.,34.,dy));
 if(storm>.01){vec2 g=vec2(p.x/(4.+9.*d),dy/(1.6+3.6*d));float f=floor(T*13.);vec2 id=floor(g),u=fract(g)-.5;c+=step(.955,h(id+f*.371))*smoothstep(.5,.08,length(u*vec2(1.,1.5)))*vec3(.26,.32,.4)*(.35+.65*d)*storm*wetn;c+=flash*storm*vec3(.2,.26,.4)*(lum(c)*.8+.08)*exp(-pow((p.x-bolt.x)/520.,2.));c=mix(c,HZ,exp(-dy/40.)*.82*storm);}
 float rx=(p.x-LP.x+gr.x*60.)/(20.+d*150.);c+=vec3(1.,.66,.3)*exp(-rx*rx)*smoothstep(664.,700.,p.y)*exp(-d*2.2)*L*N*.5*smoothstep(.35,.75,nz*.6+hh*.5);return c;}
float beam(vec2 v,float a){float c=cos(a),f=abs(c),s=sign(c);vec2 w=vec2(v.x*s,v.y+v.x*s*.03);float r=10.+w.x*(.105+.34*(1.-f));return step(0.,w.x)*pow(smoothstep(1.,0.,abs(w.y)/r),1.35)*exp(-w.x/(180.+720.*f))*smoothstep(.02,.3,f);}
float rain(vec2 c,float s,float sp,float k){float wind=.16+.07*sin(T*.31)+.05*sin(T*.83+k);vec2 p=vec2(c.x+c.y*wind,c.y)/vec2(s*8.,s*92.);float col=floor(p.x);p.y=p.y-T*sp*(.85+.3*h(vec2(col,k)))+h(vec2(col,k+4.))*31.;vec2 id=vec2(col,floor(p.y)),f=fract(p);float r=h(id+k),x=.14+.72*h(id.yx+k*3.1),w=.075+.05*r,n=.22+.55*h(id+k+7.7);return smoothstep(w,0.,abs(f.x-x))*smoothstep(0.,n,f.y)*smoothstep(n+.035,n,f.y)*step(.42,r)*(.35+.65*r);}
vec3 wet(vec2 c){vec3 o=vec3(0.);for(int i=0;i<2;i++){float f=float(i),s=f<.5?19.:37.;vec2 g=c/s+f*3.7,id=floor(g),q=fract(g);float r=h(id+f*11.);if(r>.76){vec2 m=vec2(h(id+1.3),h(id+2.9))*.6+.2;float li=fract(T*.03*(.5+r)+h(id+5.1)),R1=(.05+.12*h(id+7.))*smoothstep(0.,.12,li)*smoothstep(1.,.8,li);vec2 v=q-m;float k=smoothstep(R1,R1*.5,length(v*vec2(1.,.86)));o.xy-=v*s*k*3.;o.z+=k*(smoothstep(R1*.5,0.,length(v+R1*.36))*.42);}}
 for(int i=-1;i<2;i++){float sx=86.,col=floor(c.x/sx)+float(i),r=h(vec2(col,3.3));if(r>.4){float hh=R.y/D,a=fract(T*(.022+.03*h(vec2(col,8.1)))+r*7.);a+=.019*sin(a*46.);float Y=(a*1.5-.2)*hh,b=(col+.5)*sx+(r-.7)*40.;
  float xh=b+6.*sin(Y*.019+r*9.)+2.*sin(Y*.053),xt=b+6.*sin(c.y*.019+r*9.)+2.*sin(c.y*.053),R2=4.2+3.2*h(vec2(col,1.7));vec2 v=c-vec2(xh,Y);float k=smoothstep(R2,R2*.45,length(v*vec2(1.,.74)));o.xy-=v*k*2.4;o.z+=k*(smoothstep(R2*.45,0.,length(v+R2*.34))*.6);
  float tr=smoothstep(2.6,.6,abs(c.x-xt))*step(c.y,Y)*smoothstep(Y-210.,Y-6.,c.y);o.x-=(c.x-xt)*tr*1.7;o.z+=tr*.03;}}return o;}
void main(){vec2 c=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/D,c0=c;
 vec2 b=abs(c-B.xy-B.zw*.5)-B.zw*.5+rr;float sd0=length(max(b,0.))+min(max(b.x,b.y),0.)-rr;float ins=smoothstep(.7,-.7,sd0)*step(1.,B.z),fr=mix(fb,fi,ins);vec3 k=vec3(0.),z=vec3(0.),wd=vec3(0.);if(cut>0.&&c.y>cut&&ins>.99){o=vec4(tint,1.);return;}if(storm>.01&&fr<.5){wd=wet(c)*storm*wetn;c+=wd.xy;}vec2 p=O+c/Z;
 if(fr<.995){vec2 ps=p+M*3.,pw=p+M*(4.+13.*clamp((p.y-H)/344.,0.,1.)),pi=p+M*9.;vec2 v=pi-LP;float w=smoothstep(H-1.,H+1.5,p.y);vec3 s=w<1.?sky(vec2(ps.x,min(ps.y,H-1.))):vec3(0.),e=w>0.?sea(pw):vec3(0.);{float g=smoothstep(570.,582.,p.y)*(1.-w)*smoothstep(915.,945.,p.x)*smoothstep(1070.,1045.,p.x)*(1.-storm);if(g>0.)s=mix(s,pl(vec2(p.x,572.),3.),g);}k=grade(mix(s,e,w),p);
  float st=L*mix(.62,1.08,N)*(1.+boost*2.4);vec3 warm=mix(vec3(1.,.93,.72),vec3(1.,.82,.52),N);float b1=beam(v,ang),b2=beam(v,ang+3.14159),dep=sin(ang);float back=dep>0.?b2:b1,front=dep>0.?b1:b2;float sc=(.36+lum(k)*.95);k=mix(k+back*warm*sc*st*.95*N,mix(k,warm*1.04,clamp(back*st*.95,0.,.9)),1.-N);
  vec4 i=isl(pi,0.);i.rgb=grade(i.rgb,vec2(p.x,p.y*.8));float lm=exp(-dot(v/vec2(36.,30.),v/vec2(36.,30.)));i.rgb=mix(i.rgb,i.rgb*mix(vec3(.5,.56,.64),vec3(.16,.2,.3),N),lm*(1.-L));i.rgb+=lm*warm*L*(.12+.3*boost);if(storm>.01){i.rgb=mix(i.rgb,mix(i.rgb,vec3(lum(i.rgb)),.42)*vec3(.74,.82,.92)+vec3(.012,.018,.028),storm*.8);i.rgb+=flash*vec3(.2,.25,.36)*lum(i.rgb)*2.;}if(pi.y>620.&&i.a>.01){float sr=shore(pi),td=tide(pi.x),lv=sr+td;if(sr>-34.){i.rgb*=mix(1.,.76,smoothstep(-13.,-3.,sr+4.));float q=n2(vec2(pi.x*.12,pi.y*.5)+T*.12);i.rgb+=mix(vec3(.5,.6,.66),vec3(.1,.14,.2),N)*(1.-storm*.5)*smoothstep(-3.2,-1.,lv)*smoothstep(.42,.66,q)*.55;i.a*=1.-smoothstep(-.9,.9,lv);}}k=mix(k,i.rgb,i.a);
  k=mix(k+front*warm*sc*st*.95*N,mix(k,warm*1.04,clamp(front*st*.95,0.,.9)),1.-N);float r=length(v);k+=warm*(exp(-r/34.)*.4+exp(-r/120.)*.14)*L*mix(.35,1.,N)*(1.+boost);float fl=pow(max(abs(dep),0.),26.);k+=warm*fl*(exp(-r/70.)*.75+exp(-abs(v.y)/5.)*exp(-abs(v.x)/210.)*.4)*st;
  if(storm>.01){float cu=.3+1.15*fbm(vec2(c0.x*.0028-T*.22,c0.y*.0011+T*.05)),lit=(b1+b2)*st;float rn=wetn*(rain(c0,.55,2.6,1.)*.55+rain(c0,1.,2.1,5.)*.75+rain(c0,1.9,1.75,9.));k+=rn*cu*storm*(vec3(.6,.7,.84)*(.17+flash*.45)+warm*lit*.85);k=mix(k,HZ*1.25,storm*.09*cu);k+=lit*warm*storm*.05*cu;k+=wd.z*(vec3(.75,.84,1.)*(.55+flash)+warm*lit);}
  k*=1.-shade*smoothstep(.42,1.,c.y*D/R.y)*.55;}
 if(fr>.005){vec2 t2=vec2(26.,0.);float l=4.6;z=pl(p,l)*.28+(pl(p+t2,l)+pl(p-t2,l)+pl(p+t2.yx,l)+pl(p-t2.yx,l))*.18;z=grade(z,p);if(storm>.01)z=mix(z,vec3(lum(z))*vec3(.7,.82,1.)*.7,storm*.7);if(aur>.01)z+=vec3(.02,.13,.1)*aur*exp(-max(p.y,0.)/420.);vec4 i=isl(p,3.5);z=mix(z,i.rgb,i.a*.8);z=mix(z,tint,tam);}
 k=mix(k,z,fr);k+=(h(c+T)-.5)*.012;o=vec4(k,1.);}`;

async function loadImageBitmap(src: string): Promise<ImageBitmap> {
  if (src.startsWith("data:")) {
    const [head, body] = src.split(",");
    const mime = head.slice(5, head.indexOf(";"));
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return createImageBitmap(new Blob([bytes], { type: mime }), { premultiplyAlpha: "none" });
  }
  const res = await fetch(src);
  if (!res.ok) throw new Error(`Failed to load ${src}`);
  const blob = await res.blob();
  return createImageBitmap(blob, { premultiplyAlpha: "none" });
}

export async function mountScene(
  canvas: HTMLCanvasElement,
  initial: SceneState,
  onReady?: () => void
): Promise<SceneController | null> {
  const gl = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    powerPreference: "low-power",
  });
  if (!gl) return null;

  const compile = (type: number, src: string) => {
    const shader = gl.createShader(type);
    if (!shader) throw new Error("Shader alloc failed");
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) || "Shader compile failed");
    }
    return shader;
  };

  const pr = gl.createProgram();
  if (!pr) return null;
  gl.attachShader(pr, compile(gl.VERTEX_SHADER, VS));
  gl.attachShader(pr, compile(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(pr) || "Program link failed");
  }
  gl.useProgram(pr);

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const a = gl.getAttribLocation(pr, "a");
  gl.enableVertexAttribArray(a);
  gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);

  const u: Record<string, WebGLUniformLocation | null> = {};
  const count = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(pr, i);
    if (info) u[info.name] = gl.getUniformLocation(pr, info.name);
  }

  const bitmaps = await Promise.all([
    loadImageBitmap("/painting/sky-and-sea-day.webp"),
    loadImageBitmap("/painting/sky-and-sea-night.webp"),
    loadImageBitmap("/painting/island-day.webp"),
    loadImageBitmap("/painting/island-night.webp"),
    loadImageBitmap(SHORE_DATA_URI),
  ]);

  let destroyed = false;
  if (destroyed) {
    bitmaps.forEach((b) => b.close());
    return null;
  }

  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  const texNames = ["pd", "pn", "sd", "sn", "sh"];
  bitmaps.forEach((bitmap, idx) => {
    gl.activeTexture(gl.TEXTURE0 + idx);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    gl.generateMipmap(gl.TEXTURE_2D);
    const wrap = idx < 2 ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.uniform1i(u[texNames[idx]], idx);
    bitmap.close();
  });

  const target: SceneState = { ...initial };
  const current = {
    night: initial.night,
    lamp: initial.lamp,
    rough: initial.rough,
    gold: initial.gold,
    storm: initial.storm,
    aur: initial.aur,
    flash: 0,
    boltX: 500,
    boltSeed: 1,
    mx: 0,
    my: 0,
  };
  const ptr = [0, 0];
  let t = 20;
  let ang = 2.4;
  let nextStrike = 5 + Math.random() * 9;
  let last = 0;
  let rafId = 0;
  let ready = true;

  const size = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, window.innerWidth < 800 ? 2 : 1.5);
    const m = Math.min(1, 2300 / (window.innerWidth * dpr));
    canvas.width = Math.round(window.innerWidth * dpr * m);
    canvas.height = Math.round(window.innerHeight * dpr * m);
  };

  const paint = () => {
    if (!ready) return;
    const w = canvas.width;
    const h = canvas.height;
    if (!w || !h) return;
    const iw = window.innerWidth;
    const ih = window.innerHeight;
    const z = Math.max(iw / 1672, ih / 941);
    const viewW = iw / z;
    // Keep the lighthouse (x=1264) visible on the right on desktop and centered on narrow phones
    const ox = iw < 640 ? Math.max(0, Math.min(1672 - viewW, 1264 - viewW * 0.5)) : Math.max(0, 1672 - viewW);
    const oy = Math.max(0, (941 - ih / z) * 0.35);

    gl.viewport(0, 0, w, h);
    const f = (k: string, ...v: number[]) => {
      const loc = u[k];
      if (!loc) return;
      if (v.length === 1) gl.uniform1f(loc, v[0]);
      else if (v.length === 2) gl.uniform2f(loc, v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(loc, v[0], v[1], v[2]);
      else if (v.length === 4) gl.uniform4f(loc, v[0], v[1], v[2], v[3]);
    };

    f("R", w, h);
    f("D", w / iw);
    f("O", ox, oy);
    f("Z", z);
    f("M", current.mx, current.my);
    f("wetn", target.paused ? 0 : 1);
    f("cut", 0);
    f("bolt", current.boltX, 0, current.boltSeed);
    f("B", 0, 0, 0, 0);
    f("rr", 0);
    f("T", t);
    f("N", current.night);
    f("L", current.lamp);
    f("rough", current.rough);
    f("gold", current.gold);
    f("storm", current.storm);
    f("aur", current.aur);
    f("fb", 0);
    f("fi", 0);
    f("flash", current.flash);
    f("ang", ang);
    f("boost", 0);
    f("shade", 0);
    const tn = current.night;
    f("tint", 0.955 * (1 - tn) + 0.034 * tn, 0.972 * (1 - tn) + 0.074 * tn, 0.99 * (1 - tn) + 0.142 * tn);
    f("tam", 0.74 * (1 - tn) + 0.7 * tn);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const loop = (ms: number) => {
    if (destroyed || !ready) return;
    const dt = Math.min(0.1, (ms - last) / 1000 || 0.016);
    last = ms;

    const e = 1 - Math.exp(-dt * 3.6);
    current.mx += (ptr[0] - current.mx) * e;
    current.my += (ptr[1] - current.my) * e;
    const skyRate = Math.min(1, dt * 4);
    current.night += (target.night - current.night) * skyRate;
    current.gold += (target.gold - current.gold) * skyRate;
    current.storm += (target.storm - current.storm) * skyRate;
    current.aur += (target.aur - current.aur) * skyRate;
    current.lamp += (target.lamp - current.lamp) * Math.min(1, dt * 9);
    current.rough += (target.rough - current.rough) * Math.min(1, dt * 2);
    current.flash *= Math.exp(-dt * 7);

    if (!target.paused) {
      t += dt;
      ang += dt * 0.42;
      if (current.storm > 0.5) {
        nextStrike -= dt;
        if (nextStrike <= 0) {
          current.flash = 0.45 + Math.random() * 0.45;
          current.boltX = 320 + Math.random() * 680;
          current.boltSeed = Math.random() * 100;
          nextStrike = 5 + Math.random() * 9;
        }
      }
    }

    paint();

    const settling =
      Math.abs(target.night - current.night) > 0.002 ||
      Math.abs(target.gold - current.gold) > 0.002 ||
      Math.abs(target.storm - current.storm) > 0.002 ||
      Math.abs(target.aur - current.aur) > 0.002 ||
      Math.abs(target.lamp - current.lamp) > 0.002 ||
      Math.abs(target.rough - current.rough) > 0.002 ||
      current.flash > 0.005;

    if (!target.paused || settling) {
      rafId = requestAnimationFrame(loop);
    } else {
      rafId = 0;
    }
  };

  const kick = () => {
    if (!destroyed && ready && !rafId) {
      last = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  };

  const onResize = () => {
    size();
    paint();
  };
  const onPointerMove = (e: PointerEvent) => {
    if (target.paused) return;
    ptr[0] = (e.clientX / window.innerWidth - 0.5) * 2;
    ptr[1] = (e.clientY / window.innerHeight - 0.5) * 1.1;
  };
  const onPointerLeave = () => {
    ptr[0] = 0;
    ptr[1] = 0;
  };
  const onContextLost = (e: Event) => {
    e.preventDefault();
    ready = false;
  };

  window.addEventListener("resize", onResize);
  const canHover = window.matchMedia?.("(hover: hover)").matches;
  if (canHover) {
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
  }
  canvas.addEventListener("webglcontextlost", onContextLost);

  size();
  paint();
  onReady?.();
  if (!target.paused) kick();

  return {
    update(next) {
      Object.assign(target, next);
      if (target.paused) {
        ptr[0] = 0;
        ptr[1] = 0;
      }
      kick();
    },
    destroy() {
      destroyed = true;
      ready = false;
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      if (canHover) {
        window.removeEventListener("pointermove", onPointerMove);
        document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      }
      canvas.removeEventListener("webglcontextlost", onContextLost);
    },
  };
}
