'use strict';
/* ギリギリコメット : GLSL */
(function () {
  const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
`;
  // sq：pow(負の数,2.) は結果が不定なので、二乗は必ずこれを使う
  const NOISE = `
float sq(float x){ return x*x; }
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+vec2(1.,1.)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(17.3,9.1); a*=.5; } return s; }
float stars(vec3 d,float k){ vec3 p=d*k; vec3 i=floor(p),f=fract(p)-.5; float h=h31(i);
  vec3 q=(vec3(h31(i+1.3),h31(i+2.7),h31(i+4.1))-.5)*.6; float r=length(f-q);
  return step(.9,h)*(1.-smoothstep(0.,.1,r))*(.35+.65*h31(i+7.7)); }
`;
  const BEND = `
uniform vec2 uBend;
vec3 bendW(vec3 w){ float d=max(0.,-w.z); return vec3(w.xy+uBend*d*d,w.z); }
`;
  // 空：素材の色ではなく、光の変化を描く（#010）
  const SKY = `
uniform int uSky; uniform vec3 uSun; uniform float uTime,uMix,uDawn,uBeat,uRun,uCity; uniform vec3 uHue;
vec3 skyDawn(vec3 d){
  float y=max(d.y,0.), sd=max(dot(d,uSun),0.);
  vec3 hor=vec3(1.15,.41,.16), mid=vec3(.39,.17,.39), top=vec3(.025,.09,.33);
  vec3 c=mix(hor,mid,smoothstep(.035,.29,y)); c=mix(c,top,smoothstep(.12,.56,y));
  float az=smoothstep(-.4,1.,dot(normalize(d.xz+vec2(1e-4)),normalize(uSun.xz+vec2(1e-4))));
  c=mix(c*vec3(.40,.50,.88),c,az);
  vec2 uv=d.xz/(y+.16)*vec2(1.65,4.1)+vec2(uTime*.014,uRun*.001);
  float n=fbm(uv);
  float cl=smoothstep(.44,.59,n)*smoothstep(.025,.2,y)*(1.-smoothstep(.55,.95,y));
  vec3 cc=mix(vec3(.14,.073,.23),vec3(.83,.23,.19),pow(sd,5.));
  cc+=vec3(1.35,.66,.32)*(1.-smoothstep(.48,.64,n))*az;
  c=mix(c,cc,cl*.84);
  c+=vec3(1.3,.46,.13)*pow(sd,12.)*.19;
  c+=vec3(2.2,1.1,.48)*pow(sd,105.)*.33;
  c+=vec3(3.8,2.9,1.45)*smoothstep(.9977,.9981,sd);
  return c;
}
vec3 skyFall(vec3 d){
  float e=-d.z;
  vec3 day=mix(vec3(.42,.62,.84),vec3(.06,.24,.66),smoothstep(0.,.9,-e));
  vec2 uv=d.xy/max(e,.07);
  float n=fbm(uv*2.1+uTime*vec2(.012,.02)), n2=fbm(uv*5.2+n*2.2);
  float cloud=n*.65+n2*.45;
  vec3 cl=mix(vec3(.035,.14,.41),vec3(.49,.61,.83),smoothstep(.39,.69,cloud));
  cl+=vec3(.30,.19,.12)*smoothstep(.56,.7,cloud)*(1.-smoothstep(.7,.78,cloud));
  day=mix(day,cl,smoothstep(.03,.34,e));
  vec3 ngt=mix(vec3(.80,.24,.46),vec3(.035,.045,.19),smoothstep(-.02,.5,-e));
  vec2 g=uv*uCity; vec2 a=abs(fract(g)-.5), b=abs(fract(g*.2)-.5);
  float road=smoothstep(.42,.5,max(a.x,a.y)), big=smoothstep(.455,.5,max(b.x,b.y));
  vec2 block=g*9., spots=abs(fract(block)-.5);
  float hw=h21(floor(block)), win=step(.68,hw)*(1.-smoothstep(.12,.41,length(spots)));
  vec3 c=vec3(.013,.016,.064)+vec3(.41,.21,.35)*road*.39+vec3(.85,.42,.18)*big*.58
        +mix(vec3(.81,.48,.24),vec3(.18,.56,.95),step(.6,h21(floor(g*1.5))))*win*.54;
  float lanes=1.-smoothstep(.008,.024,abs(a.y-.456));
  float lights=smoothstep(.79,.97,sin((g.x-uTime*.19*sign(fract(g.y)-.5))*21.+h21(floor(g))*125.));
  c+=vec3(.85,.42,.18)*lanes*lights*.65;
  ngt=mix(ngt,c,smoothstep(.06,.46,e));
  return mix(day,ngt,uMix);
}
vec3 skyDark(vec3 d){
  float flow=vn(d.xy*4.+vec2(0.,uTime*.05));
  float band=exp(-sq((d.x+.38*d.y+.09*flow)*5.));
  vec3 c=vec3(.002,.004,.012)+vec3(.008,.02,.052)*pow(max(-d.z,0.),8.);
  return c+vec3(.009,.024,.044)*band*flow+vec3(.04,.18,.32)*stars(d,36.);
}
vec3 skyBeat(vec3 d){
  float a=atan(d.y,d.x), z=max(-d.z,0.);
  float ray=pow(max(.5+.5*cos(a*10.+uTime*.35),0.),10.)+.6*pow(max(.5+.5*cos(a*7.-uTime*.22+1.),0.),16.);
  vec3 c=mix(vec3(.018,.004,.05),vec3(.10,.012,.13),pow(z,3.));
  c+=uHue*ray*(.05+.16*uBeat)*pow(z,2.);
  float streak=smoothstep(.93,1.,cos(a*52.+uTime*.16));
  c+=uHue*streak*.14*pow(z,3.)*(.3+.7*uBeat);
  c+=mix(uHue,vec3(1.),.4)*pow(z,60.)*(.28+1.18*uBeat);
  return c+vec3(.6,.7,1.)*stars(d,70.)*.5;
}
uniform sampler2D tNeptune,tGalaxy;
uniform float uNeptune;
vec3 skyNight(vec3 d){
  vec3 c=mix(vec3(.05,.075,.21),vec3(.008,.012,.045),smoothstep(0.,.7,abs(d.y)));
  float band=exp(-sq(dot(d,normalize(vec3(.5,.62,.35)))*2.6));
  float n=fbm(d.xy*3.6+d.z*1.7);
  c+=band*mix(vec3(.12,.07,.26),vec3(.34,.26,.34),n)*smoothstep(.22,.85,n)*1.1;
  c+=(stars(d,60.)*vec3(1.7,1.8,2.2)+stars(d.yzx,104.)*vec3(1.5,1.25,1.))*(1.+band);
  // オーロラの奥に天の川と海王星。視線から円盤を求めるので画角が変わっても球形を保つ。
  vec2 uvSky=vec2(atan(d.x,-d.z)/6.283185+.5,.51-asin(clamp(d.y,-1.,1.))*.43);
  vec3 sky=texture(tGalaxy,uvSky).rgb;
  c+=sky*sky*vec3(.54,.77,1.15);
  vec2 delta=d.xy/max(.1,-d.z)-vec2(-.585,.217);
  vec2 disk=mat2(.928,-.37,.37,.928)*delta/.21;
  float radius=length(disk);
  if(uNeptune>.5 && d.z<0. && radius<1.36){
    vec3 local=vec3(disk,sqrt(max(0.,1.-radius*radius)));
    vec2 uv=vec2(atan(local.x,local.z)/6.283185+.43+uTime*.0017,.5-asin(clamp(local.y,-1.,1.))/3.14159);
    vec3 map=texture(tNeptune,uv).rgb;
    float l=max(0.,dot(local,normalize(vec3(.94,.54,.06))));
    vec3 haze=vec3(.07,.3,.65)*exp(-abs(radius-1.)*17.);
    vec3 sphere=vec3(.01,.027,.105)+map*map*(.06+l*1.22);
    c=mix(c,sphere,1.-smoothstep(.99,1.01,radius))+haze*(.18+l);
  }
  float w=.30+.16*vn(vec2(d.x*2.5+uTime*.07,1.));
  float au=exp(-sq((d.y-w)*6.5))*(.35+.65*vn(vec2(d.x*24.+uTime*.35,3.)));
  float thread=vn(vec2(d.x*95.+uTime*.8,d.y*1.3+uTime*.16));
  c+=mix(vec3(.04,.85,.62),vec3(.46,.18,.92),clamp((d.y-.2)*3.2,0.,1.))*au*(.33+.41*thread)*smoothstep(-.2,.7,-d.z);
  if(d.y<.03){
    vec2 uv=d.xz/(max(-d.y,0.)+.05)*.55+vec2(0.,-uRun*.004);
    float m=fbm(uv*1.3);
    vec3 s=mix(vec3(.018,.026,.085),vec3(.21,.26,.50),smoothstep(.3,.8,m));
    c=mix(c,s,1.-smoothstep(-.07,.03,d.y));
  }
  return c;
}
vec3 skyCol(vec3 d){
  if(uSky==0) return skyDawn(d);
  if(uSky==1) return skyFall(d);
  if(uSky==2) return skyDark(d);
  if(uSky==3) return skyBeat(d);
  vec3 c=skyNight(d);
  if(uDawn>.001) c=mix(c,skyDawn(vec3(d.x,abs(d.y),d.z)),uDawn);
  return c;
}
`;
  const FSQ = HEAD + `
out vec2 vUv;
void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); vUv=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

  const SH = GK.SH = {};
  SH.sky = [FSQ, HEAD + NOISE + SKY + `
in vec2 vUv; out vec4 o; uniform vec3 uR,uU,uF; uniform vec2 uTan;
void main(){ vec2 n=vUv*2.-1.; o=vec4(min(skyCol(normalize(uF+uR*n.x*uTan.x+uU*n.y*uTan.y)),vec3(20.)),1.); }`];

  // ───────── インスタンス描画（地形・障害物・星・自機） ─────────
  SH.solid = [HEAD + BEND + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
layout(location=2) in vec4 i0; layout(location=3) in vec4 i1; layout(location=4) in vec4 i2;
layout(location=5) in vec4 iC; layout(location=6) in vec4 iE;
uniform mat4 uVP; uniform float uS0,uMirror,uTime;
out vec3 vW,vU,vN,vL; flat out vec3 vS; flat out vec4 vC; flat out vec4 vE;
void main(){
  vec4 p=vec4(aP,1.);
  vec3 w=vec3(dot(i0,p),dot(i1,p),dot(i2,p)+uS0);
  vec3 cx=vec3(i0.x,i1.x,i2.x), cy=vec3(i0.y,i1.y,i2.y), cz=vec3(i0.z,i1.z,i2.z);
  vec3 s2=max(vec3(dot(cx,cx),dot(cy,cy),dot(cz,cz)),vec3(1e-8));
  vS=sqrt(s2); vL=aP*vS;
  vec3 q=aN/s2;
  vec3 n=vec3(dot(i0.xyz,q),dot(i1.xyz,q),dot(i2.xyz,q));
  if(uMirror>.5){ w.y=-w.y; n.y=-n.y; w.x+=sin(w.y*1.3+uTime*1.8+i0.w)*min(max(-w.y,0.),7.)*.04; }
  vN=n; vU=w; vW=bendW(w); vC=iC; vE=iE;
  gl_Position=uVP*vec4(vW,1.);
}`, HEAD + NOISE + `
in vec3 vW,vU,vN,vL; flat in vec3 vS; flat in vec4 vC; flat in vec4 vE;
uniform vec3 uEye,uSun,uSunC,uSkyC,uGndC,uFog,uFogSun,uRim,uEdge,uUp,uCometC;
uniform vec4 uComet,uHit,uMark,uNext; uniform float uFogD,uTime,uBeat,uS0,uMirror,uAura,uNight,uSlack;
uniform int uMode,uKind; uniform sampler2D tRock; uniform float uRock;
uniform vec4 uPulse[6]; uniform vec3 uPulseA[6];
out vec4 o;
void main(){
  if(uMirror>.5&&vU.y>0.) discard;
  if(uMirror<.5&&vU.z>1.6&&vU.z<uEye.z){         // 自機とカメラの間に入った物は、網目にして透かす（#035）
    float k=vU.z/uEye.z;
    float q=distance(vU.xy,mix(uComet.xy,uEye.xy,k));
    if(vE.w>.5&&vE.x!=5.&&q<.9+1.9*(1.-k)) discard;   // 通りすぎた障害物が自機に重なると「当たった」ように見えるので、消す
    if(q<.5+(vE.w>.5?3.4:2.)*(1.-k)&&mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)<.5) discard;
  }
  vec3 N=normalize(vN), V=normalize(uEye-vW);
  vec3 ws=vec3(vU.xy,vU.z-uS0);
  int pat=int(vE.x+.5); float seed=vE.y, emi=vC.a; vec3 base=vC.rgb, col=vec3(0.);
  float dist=length(vW-uEye), nv=clamp(abs(dot(N,V)),0.,1.), fr=pow(1.-nv,3.);
  float ed=9.; if(uKind==0){ vec3 e=.5*vS-abs(vL); ed=max(min(e.x,e.y),min(max(e.x,e.y),e.z)); }
  float fw=max(fwidth(ed),1e-4), cq=ws.y*.75, fq=max(fwidth(cq),1e-4);   // 微分は分岐の外で取る
  float hd=distance(vU.xy,uComet.xy), ha=fwidth(hd)*1.2+.02;
  bool hits=vE.w>.5&&pat!=5&&uMirror<.5;        // 当たる物
  bool self=true;
  if(pat==2){                                   // くだけるもの：面で光る宝石
    float fac=.22+.78*abs(dot(N,vec3(.38,.72,.58)));
    float pul=.82+.18*sin(uTime*5.+seed*40.);
    vec3 H=normalize(V+normalize(vec3(.3,.9,.4)));
    col=base*(fac*.8+fr*1.5)*(pul+emi)+vec3(1.4)*pow(max(dot(N,H),0.),40.);
    vec3 cut=vL/max(vS,vec3(.0001));
    float edge=1.-smoothstep(.02,.04,abs(cut.y-.073));
    float refl=sin(dot(reflect(-V,N),vec3(4.,7.,6.))+uTime);
    col+=vec3(.57,1.,.91)*(.4*edge+.51*smoothstep(.68,1.,refl)*(.3+nv));
    col+=base*exp(-abs(cut.y+.18)*7.)*.46;
    if(uKind==0) col+=base*2.*(1.-smoothstep(.04,.1+fw,ed));
  } else if(pat==4){                            // 星
    vec3 pos=vL/max(vS,vec3(.0001));
    float glint=pow(max(dot(N,normalize(V+vec3(-.55,.8,.35))),0.),32.);
    float bevel=smoothstep(.068,.122,abs(pos.z));
    float shine=1.-smoothstep(.012,.087,abs(pos.x-.4*pos.y-.8*sin(uTime*2.35+seed)));
    col=base*(.28+.91*nv+emi)*mix(vec3(1.,.39,.17),vec3(1.,1.17,.87),.5+.5*N.y);
    col*=.69+.43*bevel;
    col+=vec3(1.45,1.17,.73)*(glint+.56*shine)+base*.65*smoothstep(.17,.21,abs(pos.z));
  } else if(pat==5){                            // 大きな目
    vec3 q=normalize(vL/vS); float a=atan(q.y,q.x), pd=length(q.xy*vec2(1.7,.72)), ir=length(q.xy);
    col=vec3(.10,.13,.20)*(.4+.6*nv);
    if(q.z>0.){
      float iris=1.-smoothstep(.60,.64,ir);
      vec3 ic=mix(base*1.9,base*vec3(.8,.35,.12),smoothstep(.1,.6,ir))*(.65+.55*vn(vec2(a*9.,ir*5.)));
      col=mix(col,ic*(1.+emi),iris);
      col=mix(col,vec3(.002),1.-smoothstep(.19,.23,pd));
      col+=vec3(2.2)*(1.-smoothstep(.05,.10,length(q.xy-vec2(-.2,.26))));
    }
    float lid=smoothstep(vE.w,vE.w+.03,abs(q.y));
    col=mix(col,vec3(.010,.012,.03)+vec3(.10,.14,.3)*fr,lid);
  } else if(pat==6){                            // 自機
    col=base*(.42+1.0*nv)*(1.+emi)+vec3(1.,.86,.62)*fr*1.1;
  } else if(pat==7){ col=base+vec3(1.5)*pow(max(dot(N,normalize(V+vec3(.3,.7,.2))),0.),60.); }
  else if(pat==8){ col=base*(1.+emi); }
  else if(pat==10){ if(dot(N,V)>0.) discard; col=base; }   // ふちどり：ひとまわり大きい形の、裏側だけを塗る
  else self=false;

  if(!self){
    float hemi=dot(N,uUp)*.5+.5;
    if(uMode==1){                               // 闇：光の波が触れたところだけ見える
      float cl=(1.-smoothstep(0.,fq*1.7,abs(fract(cq-.5)-.5)))*(1.-smoothstep(.12,.45,fq));
      vec3 g=ws*2.6; vec3 fg=fract(g)-.5; float dt=step(.62,h31(floor(g)))*(1.-smoothstep(.12,.46,length(fg)));
      float e1=uKind==0?1.-smoothstep(.03,.075+fw*1.5,ed):smoothstep(.35,.9,fr);
      float ln=max(e1,max(cl*.28,dt*.52*(1.-smoothstep(30.,105.,dist))));
      float fill=.05+.13*nv; vec3 pc=vec3(0.);
      for(int i=0;i<6;i++){
        float r=uPulse[i].w; if(r<=0.) continue;
        float d=distance(vU,uPulse[i].xyz), x=r-d;
        float a=uPulseA[i].x*(exp(-x*x*.03)*1.7+(x>0.?exp(-x/uPulseA[i].y):0.)*.6)*exp(-d*.0055);
        pc+=a*mix(vec3(.32,.78,1.),vec3(1.,.55,.22),uPulseA[i].z);
      }
      float da=distance(vU,uComet.xyz), au=exp(-da*da/(uAura*uAura));
      bool inside=uFog.r>uFog.b;
      vec3 echo=inside?vec3(.96,.31,.16):vec3(.2,.73,1.);
      float vein=vn(ws.xy*.23+ws.z*.12);
      float gleam=exp(-sq((vein-.5)*15.))*(.3+.7*fr);
      col=(pc*(ln*1.25+fill+gleam*.35)+echo*au*(ln*.65+fill*.84+gleam*.13))*mix(vec3(1.),base*2.,.5);
      col+=echo*(.012+.058*fr)*smoothstep(.06,.68,vein)*(hits?1.:.38);
      col+=base*emi*(.3+fr);
    } else if(uMode==2){                        // 拍：輪郭が鳴る
      float el=uKind==0?1.-smoothstep(.05,.11+fw*1.5,ed):smoothstep(.12,.75,fr);
      float gl=uKind==0?exp(-ed*2.1):fr;
      col=vec3(.012,.005,.03)+base*.045*(N.y*.5+.5)
         +base*el*(.75+emi)*(.6+1.15*uBeat)+base*gl*.26*(.45+uBeat);
      float pl=uComet.w/(1.+dot(uComet.xyz-vU,uComet.xyz-vU)*.06);
      float track=fract(ws.z*.085+uTime*.7);
      float beatLine=smoothstep(.78,.97,track)*(1.-smoothstep(.97,1.,track));
      col+=base*(uCometC*pl*.35+beatLine*(.11+.32*uBeat)+fr*.13);
    } else {
      vec3 ex=vec3(0.);
      if(pat==11 && uRock>.5){
        // 隕石の表面は水星の地図を使い、物体の回転に追従させる。
        vec3 local=normalize(vL/vS);
        vec2 uv=vec2(atan(local.x,local.z)/6.283185+.5+seed,.5-asin(clamp(local.y,-1.,1.))/3.14159);
        float craters=texture(tRock,uv).r;
        float grit=vn(local.xy*24.+local.z*15.);
        base*=.29+craters*1.26+grit*.34;
        ex+=vec3(.04,.11,.3)*craters*craters*(.25+nv);
        if(emi>.2){
          float lava=fbm(local.xz*3.8+local.y*4.4+seed*15.);
          float seam=abs(lava+.035*grit-.51);
          float crack=1.-smoothstep(.01,.055,seam);
          base*=.25+.42*grit;
          ex+=vec3(1.44,.14,.013)*(.35+.72*crack+.39*fr);
          ex+=vec3(1.6,.81,.09)*exp(-seam*67.);
        }
      } else if(pat==1){                        // ビル
        if(abs(N.z)<.6){
          float ac=abs(N.x)>abs(N.y)?vL.y:vL.x; vec2 g=vec2(ws.z/4.4,ac/2.7)+seed*17.; vec2 id=floor(g), f=fract(g);
          vec2 w=clamp(fwidth(g),vec2(.006),vec2(.3));
          vec2 pane=1.-smoothstep(vec2(.28,.24)-w,vec2(.28,.24)+w,abs(f-.5));
          float win=pane.x*pane.y, r=h21(id+floor(seed*91.));
          float near=exp(-dist*.011);
          vec3 wc=mix(vec3(1.,.66,.32),vec3(.36,.76,1.15),step(.86,r));
          ex=wc*mix(.038,win*step(.56,r)*(.19+.55*h21(id+7.)),near)*uNight;
          ex+=vec3(.18,.26,.8)*uNight*near*smoothstep(.958,1.,f.x)*.18;
          float ledge=smoothstep(.94,1.,fract(g.x*.25));
          base*=mix(1.,.29,win*near)*(.8+.2*step(.12,f.y));
          ex+=vec3(.052,.13,.24)*(1.-uNight)*win*near+vec3(.16,.33,.62)*near*ledge*(.24+uNight*.42);
        } else ex=uEdge*.12*uNight;
      } else if(pat==9){                        // 浮島：上の面だけ色が変わる
        float up=dot(N,uUp); float k=vn(ws.xy*.7+ws.z*.3);
        base=mix(vec3(.34,.25,.24)*(.7+.6*k),base*(.8+.4*k),smoothstep(.15,.5,up));
      } else if(pat==3){                        // 注意の縞
        float st=step(.5,fract((vL.x+vL.y+vL.z)*.22)); base=mix(base,vec3(.03,.03,.05),st);
      } else {
        float h=dot(ws,uUp), warp=vn(ws.xz*.12+seed*30.);
        float beds=vn(vec2(h*.67+warp*2.6,seed*30.));
        base*=.66+.63*beds;
        if(uUp.y>.5&&uFog.r>uFog.b){
          // 朝の峡谷。層理の縁、低い霞、水面からの青い照り返し。
          float vein=1.-smoothstep(.016,.061,abs(beds-.51));
          float wet=exp(-abs(h)*.24);
          float chip=vn(ws.xz*1.85+vec2(h*1.75,h*.39));
          float cracks=vn(vec2(ws.x+ws.z,h*.087)+warp*3.);
          base*=.66+.34*chip+.25*smoothstep(.2,.51,cracks);
          ex+=vec3(.046,.021,.009)*smoothstep(.76,.91,chip)*smoothstep(.3,.78,beds);
          ex+=vec3(.015,.067,.12)*wet*pow(.5+.5*sin(h*3.3+chip+uTime*2.+warp*27.),5.);
          base=mix(base*vec3(.82,1.1,1.55),base*vec3(1.32,.87,.74),smoothstep(2.,38.,h+warp*9.));
          ex+=vec3(.018,.088,.14)*wet*(.4+warp)+vec3(.048,.021,.019)*vein;
          ex+=vec3(.034,.021,.081)*(1.-smoothstep(8.,29.,h));
        }
      }
      float ndl=max(dot(N,uSun),0.), wrap=max(dot(N,uSun)*.5+.5,0.);
      vec3 amb=mix(uGndC,uSkyC,hemi)*(.75+.25*wrap);
      float back=pow(max(dot(-V,uSun),0.),4.);
      col=base*(amb+uSunC*ndl)+ex;
      col+=uRim*fr*(.18+1.5*back)*(.35+.65*wrap);
      if(uKind==0){ float el=1.-smoothstep(.02,.08+fw*1.3,ed); col+=uEdge*el*(.18+ndl+back*.8)*exp(-dist*.009); }
      vec3 L=uComet.xyz-vU; float d2=dot(L,L);
      float pl=uComet.w/(1.+d2*.05)*(.35+.65*max(dot(N,L/sqrt(d2+.01)),0.));
      col+=(base*1.4+.05)*uCometC*pl;
      col+=base*emi;
    }
  }
  col=mix(col,vec3(3.2),clamp(vE.z,0.,1.));
  float f=1.-exp(-pow(dist*uFogD,1.6)); if(self) f*=.75;
  vec3 fc=mix(uFog,uFogSun,pow(max(dot(-V,uSun),0.),6.));
  if(hits) f*=.72;                              // 当たる物は、空気にかすませすぎない（#030）
  col=mix(col,fc,f);
  if(hits){                                     // このまま進むと当たる所を赤、ギリギリになる所をオレンジに光らせる。判定と同じ寸法で描く
    float ah=-vU.z, k=(1.-smoothstep(uHit.w*.6,uHit.w,ah))*smoothstep(-1.2,-.2,ah), h=max(uHit.x-(vE.w>1.5&&vE.w<2.5?uSlack:0.),.3); if(vE.w>2.5) k=0.;   // 3：動く物は、いまの位置と当たる位置がちがうので描かない
    float am=1.-smoothstep(h+uHit.y-ha,h+uHit.y+ha,hd), rd=(1.-smoothstep(h-ha,h+ha,hd))*uHit.z;
    float ln=1.-smoothstep(.05,.05+ha,abs(hd-h-uHit.y));
    col=mix(col,vec3(2.1,.5,.03),k*max(am*.55,ln*.9)*(1.-rd)); col=mix(col,vec3(2.7,.04,.09),k*rd*.92);
    float own=uNext.w*step(abs(vE.y-uNext.x),1e-6);   // つぎに当たる・ギリギリになる障害物は、遠くからでも分かるように丸ごと染める
    col=mix(col,uNext.y>.5?vec3(.85,0.,.05)*(.55+.6*nv):vec3(1.3,.26,.01),own*(uNext.y>.5?.98:.72+.12*pow(1.-nv,1.4))*(1.-k*max(am,rd)));
    col=mix(col,vec3(3.2,.25,.2),uMark.w*(1.-smoothstep(.8,3.2,distance(vU,uMark.xyz))));   // ぶつかった所
  }
  float alpha=1.;
  if(uMirror>.5){
    float ripple=sin(vU.y*4.+vn(vU.xz*.24+uTime*.6)*5.);
    alpha=(.39+.065*ripple)*(1.-.5*f);
  }
  o=vec4(min(col,vec3(24.)),alpha);
}`];

  // 見出しの背後は暗く保ち、地球と展示中の星に光を集める。
  SH.showcase = [FSQ, HEAD + NOISE + `
in vec2 vUv; out vec4 o;
uniform vec4 uHero; uniform float uTime,uArrival; uniform int uScene; uniform vec3 uAccent;
uniform sampler2D tSky,tEarth,tCloud;
vec3 heavens(vec2 q,float t){
  vec2 uv=vec2(.39+.25*q.x+.105*q.y-.00044*t,.52-.24*q.y+.12*q.x);
  vec3 sky=texture(tSky,uv).rgb;
  vec3 c=vec3(.0016,.0034,.007)+sky*sky*vec3(.54,.68,.92);
  vec2 grid=q*33., id=floor(grid);
  vec2 st=fract(grid)-.2-.6*vec2(h21(id+6.),h21(id+2.));
  float h=h21(id), a=smoothstep(.68,1.,h)*(.72+.28*sin(.97*t+h*104.));
  c+=a*mix(vec3(.42,.58,.82),vec3(1.,.84,.64),h21(id+4.))*(exp(-dot(st,st)*1450.)+.021*exp(-dot(st,st)*46.));
  return c;
}
// 地平線をまたぐ斜光。雲と地表を別の速さで動かす。
vec3 earth(vec2 q,float t,vec3 sky,float asp){
  bool tall=asp<=1.;
  float radius=tall?max(.91,2.14*asp):1.56;
  vec2 center=vec2(.52*asp,(tall?.117:.072)-radius);
  vec2 d=q-center;
  float r=length(d), h=r-radius;
  vec2 sun=vec2(-.205*asp,sqrt(max(.01,radius*radius-sq(.205*asp))));
  vec2 v=d-sun;
  float s=length(v);
  vec3 air=mix(vec3(.048,.28,.82),vec3(.84,.42,.16),exp(-s*6.));
  vec3 c=sky*(.2+.8*smoothstep(.03,.4,h));
  if(h>0.){
    c+=air*(.24*exp(-63.*h)+.047*exp(-12.*h));
  }else{
    vec3 n=vec3(d/radius,sqrt(max(0.,1.-sq(r/radius))));
    vec2 j=mat2(.87,.493,-.493,.87)*n.xy;
    vec2 uv=vec2(atan(j.x,n.z)/6.28318+.9+.0013*t,.5-asin(clamp(j.y,-1.,1.))/3.14159);
    vec3 ground=texture(tEarth,uv).rgb;
    float cloud=texture(tCloud,uv+vec2(.0008*t,.0)).r;
    float light=max(0.,dot(n,normalize(vec3(sun/radius,-1.3))));
    vec3 blue=vec3(.005,.024,.06)+ground*ground*vec3(.37,.72,1.1);
    vec3 sea=blue+smoothstep(.02,.94,cloud)*vec3(.54,.71,.87);
    sea*=.014+.92*light*light;
    sea+=vec3(.002,.003,.008)+vec3(.009,.047,.14)*pow(1.-n.z,3.);
    c=sea+air*pow(1.-n.z,9.)*.54;
  }
  c+=mix(vec3(.39,1.14,2.1),vec3(2.2,1.28,.69),exp(-s*5.))*exp(-abs(h)*296.);
  c+=vec3(.25,.105,.046)*exp(-s*6.)+vec3(1.95,.75,.23)*exp(-s*34.);
  c+=vec3(6.,4.,2.)*exp(-s*115.)+vec3(.41,.24,.075)*exp(-abs(v.y)*430.-abs(v.x)*7.);
  return c;
}
// 彗星の尾。細い光の筋と、少し曲がって広がる塵の層を分ける。
vec3 trail(vec2 p,float t){
  vec2 v=mat2(.832,-.555,.555,.832)*p;
  float r=length(p), x=max(0.,v.x), y=v.y;
  vec3 hue=mix(vec3(1.35,.78,.36),uAccent,.24);
  vec3 c=hue*(.038*exp(-r*10.)+.54*exp(-r*88.));
  float a=exp(-x*3.8)*smoothstep(-.003,.003,v.x);
  float noise=vn(vec2(x*16.-t*1.25,y*295.));
  float band=y+.17*x*x;
  c+=hue*a*exp(-sq(band/(.003+x*.051)))*(.32+.73*noise);
  c+=vec3(.48,.72,1.)*a*exp(-sq(y/(.0016+.025*x)))*(.45+.45*noise);
  c+=hue*a*1.68*exp(-abs(band)*1130.);
  return c+vec3(8.,6.,4.)*exp(-r*396.);
}
void main(){
  vec2 p=(vUv*2.-1.-uHero.xy)/uHero.zw;
  float t=uTime,r=length(p),asp=uHero.w/uHero.z;
  vec2 q=(vUv-.5)*vec2(asp,1.);
  if(uScene==1){
    vec3 c=earth(q,t,heavens(q,t),asp);
    vec2 delta=p*uHero.w*.5+vec2(.021,.014)*sin(t*.31)-vec2(.26,.173)*pow(1.-uArrival,3.);
    c+=trail(delta,t);
    float shade=asp<=1.?smoothstep(.32,.58,vUv.y):smoothstep(.08,.73,vUv.x);
    shade*=smoothstep(.018,.142,vUv.y);
    o=vec4(c*(.22+.78*shade),1.);
  }else if(uScene==2 || uScene==4){
    vec3 c=heavens(q*1.08,t);
    float k=asp<=1.?vUv.y:1.-vUv.x;
    c*=.26+.74*smoothstep(.27,.63,k);
    c+=vec3(.006,.016,.025)*exp(-sq(length(q-vec2(-.15*asp,.1))*2.1));
    if(uScene==2){
      c+=mix(vec3(.22,.29,.38),uAccent,.33)*(.055+.065*(1.-uArrival))*exp(-.67*r*r);
    }
    o=vec4(c,1.);
  }else{
    float a=.35*smoothstep(.92,3.,r);
    o=vec4(vec3(.009,.008,.045)*a+exp(-r*r*1.8)*(.54*uAccent+.08),a);
  }
}`];

  // 1本の頂点バッファから通常形と6個までの形状キーを合成する。
  const keys = Array.from({ length: 6 }, (_, i) => i);
  SH.star = [HEAD + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec3 aColor;
${keys.map(i => `layout(location=${3+i*2}) in vec3 dp${i}; layout(location=${4+i*2}) in vec3 dn${i};`).join('\n')}
uniform float uWeights[6], uMirror, uRound;
uniform mat4 uVP; uniform vec3 uScale,uPos,uAngles,uMove,uFlex; uniform vec4 uRot,uHero;
out vec3 vColor,vN,vView;
vec3 turn(vec3 v,vec4 q){ return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v); }
mat3 basis(vec3 a){
  vec3 c=cos(a),s=sin(a);
  return mat3(c.z*c.y,s.z*c.y,-s.y,
              c.z*s.y*s.x-s.z*c.x,s.z*s.y*s.x+c.z*c.x,c.y*s.x,
              c.z*s.y*c.x+s.z*s.x,s.z*s.y*c.x-c.z*s.x,c.y*c.x);
}
uniform vec3 uEye;
void main(){
  vec3 p=aP,n=aN;
  ${keys.map(i => `p+=dp${i}*uWeights[${i}]; n+=dn${i}*uWeights[${i}]*(127./63.);`).join('\n')}
  vec4 q=normalize(uRot);
  mat3 R=basis(uAngles);
  vec3 scale=mix(uScale,vec3(pow(uScale.x*uScale.y*uScale.z,1./3.)),uRound);
  vec3 local=turn(p*(32767./16383.),q)+uMove, normal=turn(n,q)/scale;
  // 先端が風を受けて後ろへ流れる。曲面の傾きに合わせて法線も動かす。
  vec3 body=local*scale;
  float bend=uFlex.y+local.x*uFlex.z;
  body.y+=bend*local.x*local.x;
  body.z-=uFlex.x*dot(local.xy,local.xy);
  normal.x-=(2.*bend+local.x*uFlex.z)*local.x*normal.y/scale.x;
  normal.xy+=2.*uFlex.x*local.xy*normal.z/scale.xy;
  vec3 w=R*body+uPos;
  vN=R*normal; vColor=aColor;
  vView=uEye-w;
  if(uHero.z>0.){
    gl_Position=vec4(uHero.xy+w.xy*uHero.zw,-w.z*.2,1.);
    vView=vec3(0.,0.,1.);
  }else{
    if(uMirror>.5) w.y=-w.y;
    gl_Position=uVP*vec4(w,1.);
  }
}`, HEAD + `
in vec3 vColor,vN,vView; out vec4 o;
uniform vec4 uBase,uMat,uTint; uniform vec3 uEmit,uRim,uSkyC,uSun;
uniform float uMirror,uFlash,uPower,uLocked,uStudio;
void main(){
  vec3 N=normalize(vN), V=normalize(vView);
  float facing=clamp(dot(N,V),0.,1.), edge=pow(1.-facing,3.);
  vec3 c=uBase.rgb*vColor;
  if(uStudio>.5){
    // 選択画面は上方からの主光と青い反射光で立体を見せる。
    vec3 L=normalize(vec3(-.72,.77,.42));
    float f=dot(N,L),key=smoothstep(-.29,1.,f);
    vec3 base=mix(c,uTint.rgb*dot(c,vec3(.34,.55,.11))*1.4,uTint.a);
    vec3 light=vec3(.125,.15,.19)+key*vec3(.81,.76,.66);
    c=base*light;
    if(uMat.x>=0.){
      float gloss=pow(max(dot(N,normalize(L+V)),0.),mix(95.,16.,uMat.x));
      c+=vec3(1.,.91,.77)*gloss*(.10+.12*uMat.y+.09*uMat.z);
      c+=vec3(.13,.24,.37)*pow(max(dot(N,normalize(vec3(.78,-.5,-.34))),0.),3.);
      c+=vec3(.41,.56,.69)*edge*(.35+.65*key);
      c+=uEmit*.21;
    }else c=base*(.35+light*.47);
    c=mix(c,vec3(dot(c,vec3(.22,.67,.11))),.13);
  }else if(uMat.x>=0.){
    // 柔らかな主光と色のついた反射光。暗い面でも顔・背中の印はつぶさない。
    vec3 L=normalize(vec3(-.52,.84,.68)+V*.33+uSun*.18);
    float key=smoothstep(-.48,.95,dot(N,L)), metal=uMat.y;
    vec3 hemi=mix(vec3(.59,.36,.47),vec3(1.,.96,.91),N.y*.5+.5);
    vec3 albedo=mix(c,uTint.rgb*dot(c,vec3(.34,.55,.11))*1.4,uTint.a);
    c=albedo*(hemi*(.47+.27*key)+.48*key+uSkyC*.13)*(1.-.32*metal);
    float hl=max(dot(N,normalize(L+V)),0.);
    float gloss=pow(hl,mix(160.,12.,uMat.x))*(.12+.28*uMat.z+.35*metal)+pow(hl,200.)*uMat.w;
    c+=mix(vec3(1.,.94,.82),albedo,metal)*gloss;
    c+=edge*(.16+min(uRim,vec3(1.))*.38+uPower*.28)*(.4+.6*key);
    c+=uEmit*.75+albedo*uPower*.35;
  }
  c=mix(c,vec3(1.8,.76,.52),uFlash*.58);
  c=mix(c,vec3(.018,.024,.031)+vec3(.12,.14,.16)*dot(c,vec3(.25,.6,.15)),uLocked);
  o=vec4(c,uBase.a*(uMirror>.5?.42:1.));
}`];

  // ───────── 水面：太陽の道と、かすめたしぶき ─────────
  SH.water = [HEAD + BEND + `
layout(location=0) in vec2 aP; uniform mat4 uVP; out vec3 vW,vU;
void main(){ vU=vec3(aP.x,0.,aP.y); vW=bendW(vU); gl_Position=uVP*vec4(vW,1.); }`, HEAD + NOISE + SKY + `
in vec3 vW,vU; out vec4 o; uniform vec3 uEye,uFog,uFogSun,uCometC; uniform vec4 uComet; uniform float uFogD;
void main(){
  vec2 q=vec2(vU.x,vU.z-uRun); float dist=length(vW-uEye), t=uTime;
  vec2 g=vec2(0.);
  g+=vec2(.8,.6)*.10*cos(dot(q,vec2(.8,.6))*.55+t*1.1);
  g+=vec2(-.5,.86)*.09*cos(dot(q,vec2(-.5,.86))*.95+t*1.5);
  g+=vec2(.96,-.28)*.08*cos(dot(q,vec2(.96,-.28))*1.9+t*2.1);
  float e=.12; vec2 nq=q*1.7+t*vec2(.6,.9);
  float n0=vn(nq); g+=vec2(vn(nq+vec2(e,0.))-n0,vn(nq+vec2(0.,e))-n0)/e*.16;
  g/=1.+dist*.018;
  vec3 N=normalize(vec3(-g.x,1.,-g.y)), V=normalize(uEye-vW);
  vec3 R=reflect(-V,N); R.y=abs(R.y)+.01; R=normalize(R);
  float F=.04+.96*pow(1.-clamp(dot(N,V),0.,1.),4.);
  vec3 sk=min(skyDawn(R),vec3(5.));
  vec3 deep=mix(vec3(.008,.049,.126),vec3(.014,.151,.19),.5+.5*sin(n0*2.+g.x*4.));
  vec3 c=mix(deep,sk,clamp(F*.91+.046,0.,1.));
  float sp=pow(max(dot(R,uSun),0.),370.);
  float sparkle=smoothstep(.75,.96,n0)*smoothstep(.1,.19,length(g))*(1.-smoothstep(14.,56.,dist));
  c+=vec3(1.12,.64,.37)*sp+vec3(.42,.41,.34)*sparkle;
  vec3 L=uComet.xyz-vU; float d2=dot(L,L);
  c+=uCometC*uComet.w*(.30/(1.+d2*.10)+.55*pow(max(dot(R,normalize(L)),0.),70.));
  float f=1.-exp(-pow(dist*uFogD*.85,1.6));
  c=mix(c,min(skyDawn(normalize(vec3(-V.x,.004,-V.z))),vec3(3.)),f);   // 遠くは空に溶かす
  o=vec4(c,1.);
}`];

  // ───────── くじら：体の中に夜空がある ─────────
  SH.whale = [HEAD + BEND + `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN;
uniform mat4 uVP; uniform vec4 uWPos,uWA; uniform int uWMode; uniform float uWRoll;
out vec3 vW,vN,vO;
void main(){
  float k=uWPos.w, cr=cos(uWRoll), sr=sin(uWRoll);
  vec3 a=aP*k; vec3 n=aN; vO=aP;
  a.xy=vec2(a.x*cr-a.y*sr,a.x*sr+a.y*cr); n.xy=vec2(n.x*cr-n.y*sr,n.x*sr+n.y*cr);
  vec3 w;
  if(uWMode==0){                                 // まっすぐ泳ぐ（uWA: 向き, 振れ, 位相）
    float u=aP.z*.01, A=uWA.y*u*u*k;
    w=vec3(a.x*uWA.x+A*.35*sin(u*3.-uWA.z*.6),a.y+A*sin(u*5.-uWA.z),a.z*uWA.x)+uWPos.xyz;
    vN=vec3(n.x*uWA.x,n.y,n.z*uWA.x);
  } else {                                       // 弧をえがいて跳ぶ（uWA: 半径, 鼻先の角度）
    float th=uWA.y+a.z/uWA.x; vec3 er=vec3(cos(th),sin(th),0.), et=vec3(-sin(th),cos(th),0.);
    w=uWPos.xyz+(uWA.x+a.y)*er+vec3(0.,0.,a.x);
    vN=n.y*er+n.x*vec3(0.,0.,1.)+n.z*et;
  }
  vW=bendW(w); gl_Position=uVP*vec4(vW,1.);
}`, HEAD + NOISE + `
in vec3 vW,vN,vO; out vec4 o;
uniform sampler2D tSky; uniform vec3 uEye,uFog,uFogSun,uSun,uWCol; uniform float uFogD,uTime,uWGlow,uWHeart,uWFlash,uWMouth;
void main(){                                     // 水面より下は、水面の奥行きが隠してくれる
  vec3 N=normalize(vN), V=normalize(uEye-vW), d=-V; float nv=clamp(abs(dot(N,V)),0.,1.), fr=pow(1.-nv,2.4), dist=length(vW-uEye);
  vec3 c=vec3(.010,.012,.042);
  float m=fbm(d.xy*3.2+vec2(uTime*.02,d.z*2.));
  c+=mix(vec3(.12,.05,.34),vec3(.02,.22,.44),m)*smoothstep(.34,.85,m)*.85;
  vec2 firmament=vec2(atan(d.x,-d.z)*.35+.53,.5-asin(clamp(d.y,-1.,1.))*.5);
  vec3 space=texture(tSky,firmament).rgb;
  c+=space*space*vec3(1.5,2.2,3.5)+stars(d,48.)*vec3(1.9,2.,2.6);
  float reef=fbm(vO.xz*.18+vO.y*.1+uTime*.025);
  c+=vec3(.023,.22,.36)*smoothstep(.35,.8,reef)*(.4+fr);
  float belly=smoothstep(.05,.6,-N.y)*smoothstep(6.,14.,vO.z)*(1.-smoothstep(44.,56.,vO.z));
  float groove=sin(vO.x*2.55/(.63+.4*sin(.046*vO.z))+.08*vO.y);
  c+=uWCol*belly*(.071+.21*smoothstep(.58,.99,groove));
  c+=vec3(.12,.48,.71)*smoothstep(.72,.98,reef)*(.38+.62*nv);
  float dt=step(.965,h21(floor(vO.xz*.9)))*(1.-smoothstep(.1,.4,length(fract(vO.xz*.9)-.5)));
  c+=uWCol*dt*1.6*(.4+uWGlow);
  float hb=exp(-sq((vO.z*.01-uWHeart)*8.)); c+=uWCol*hb*(.35+1.4*fr)*uWGlow;
  float stripe=sin(vO.z*.52+vO.y*.95+sin(vO.x*.48+uTime*.7));
  c+=mix(vec3(.013,.035,.17),vec3(.05,.29,.41),m)*smoothstep(.12,.91,stripe)*nv;
  c+=uWCol*fr*(.54+uWGlow*.43);
  // 開く口：のどの奥ほど暗く、上あごのひげ板が光る
  vec2 mq=(vO.xy-vec2(0.,-1.4))/vec2(7.4,.4+5.4*uWMouth); float mr=length(mq), mw=fwidth(mr)*1.5+.01;
  float mf=step(vO.z,22.)*step(.01,uWMouth), mi=(1.-smoothstep(1.-mw,1.,mr))*mf;
  vec3 mc=mix(vec3(.004,.002,.008),vec3(.9,.12,.16),mr*mr)*(.45+.55*uWGlow);
  mc+=vec3(1.1,.95,.8)*smoothstep(.5,.9,sin(vO.x*4.2))*smoothstep(.3,.95,mr)*step(0.,mq.y)*.7;
  c=mix(c,mc,mi); c+=uWCol*exp(-abs(mr-1.)*9.)*mf*uWMouth*.9;
  c=mix(c,vec3(3.),uWFlash*(.3+.7*fr));
  float f=1.-exp(-pow(dist*uFogD*.54,1.6));
  c=mix(c,mix(uFog,uFogSun,pow(max(dot(d,uSun),0.),6.)),f*.92);
  o=vec4(c,1.);
}`];

  // ───────── 雲の層 ─────────
  SH.cloud = [HEAD + BEND + `
layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec4 uCP; out vec2 vQ; out float vZ;
void main(){ vec3 w=vec3(aP*230.,uCP.x); vQ=aP*230.; vZ=-uCP.x; gl_Position=uVP*vec4(bendW(w),1.); }`, HEAD + NOISE + `
in vec2 vQ; in float vZ; out vec4 o; uniform vec4 uCP; uniform vec3 uCC,uCS; uniform float uTime;
void main(){
  vec2 q=vQ*.026+uCP.y*vec2(3.1,7.7);
  float n=fbm(q+uTime*.01), m=fbm(q*2.7+n*1.6);
  float a=smoothstep(uCP.w,uCP.w+.26,n*.72+m*.4);
  a*=uCP.z*smoothstep(1.,30.,vZ)*(1.-smoothstep(420.,600.,vZ));
  vec3 c=mix(uCS,uCC,smoothstep(.3,.85,m*.8+n*.3));
  o=vec4(c*a,a);
}`];

  // ───────── しっぽ ─────────
  SH.ribbon = [HEAD + BEND + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aC; layout(location=2) in float aE;
uniform mat4 uVP; uniform float uMirror; out vec4 vC; out float vE;
void main(){ vec3 p=aP; if(uMirror>.5) p.y=-p.y; vC=aC; vE=aE; gl_Position=uVP*vec4(bendW(p),1.); }`, HEAD + `
in vec4 vC; in float vE; out vec4 o; uniform float uMirror;
void main(){ float e=1.-abs(vE); float m=smoothstep(0.,.55,e), core=smoothstep(.55,1.,e);
  o=vec4(vC.rgb*(m*.8+core*1.1),vC.a*m)*(uMirror>.5?.4:1.); }`];

  // ───────── 粒：a=0 で加算、a=1 で不透明。暗い色も混ぜられる（#016） ─────────
  SH.part = [HEAD + BEND + `
layout(location=0) in vec2 aQ; layout(location=1) in vec4 iP; layout(location=2) in vec4 iC; layout(location=3) in vec4 iV; layout(location=4) in vec2 iT;
uniform mat4 uVP; uniform float uS0; uniform vec3 uCR,uCU,uEye; out vec2 vQ; out vec4 vC; flat out vec2 vT;
void main(){
  vec3 w=bendW(vec3(iP.xy,iP.z+uS0)); vQ=aQ; vC=iC; vT=iT;
  float st=length(iV.xyz);
  if(st>.001){ vec3 a=iV.xyz/st; vec3 b=cross(a,uEye-w); float lb=length(b); b=lb>1e-4?b/lb:uCU; w+=a*aQ.x*st+b*aQ.y*iP.w; }
  else { float c=cos(iV.w), s=sin(iV.w); vec2 q=vec2(aQ.x*c-aQ.y*s,aQ.x*s+aQ.y*c)*iP.w; w+=uCR*q.x+uCU*q.y; }
  gl_Position=uVP*vec4(w,1.);
}`, HEAD + NOISE + `
in vec2 vQ; in vec4 vC; flat in vec2 vT; out vec4 o;
void main(){
  int t=int(vT.x+.5); float r=length(vQ), m=0.; vec3 add=vec3(0.);
  if(t==0) m=pow(max(1.-r,0.),2.2);
  else if(t==1){ m=max(1.-abs(vQ.x)-abs(vQ.y),0.); m=smoothstep(0.,.35,m); }
  else if(t==2){ float n=fbm(vQ*1.9+vT.y*19.); m=smoothstep(0.,.55,(1.-r)*.9+(n-.5)*.9)*smoothstep(0.,.25,1.-r); }
  else if(t==3) m=smoothstep(.72,.86,r)*(1.-smoothstep(.9,1.,r));
  else if(t==4){ float a=atan(vQ.x,vQ.y); float k=.62+.38*cos(a*5.); m=1.-smoothstep(k*.72,k*.86,r); }
  else if(t==5) m=step(abs(vQ.x),.9)*step(abs(vQ.y),.55);
  else m=exp(-vQ.y*vQ.y*7.)*(1.-smoothstep(.6,1.,abs(vQ.x)));
  if(m<=.002) discard;
  o=vec4(vC.rgb*m,vC.a*m);
}`];

  // ───────── 光の粒でできた漢字 ─────────
  SH.glyph = [HEAD + BEND + `
layout(location=0) in vec3 aP; layout(location=1) in vec4 aR;
uniform mat4 uVP; uniform vec4 uGP; uniform float uGT,uGA,uTime,uPix; out float vA; out float vK;
void main(){
  float s=uGP.w, t=max(uGT,0.);
  vec3 p=aP*s+.10*sin(uTime*2.+aR.xyz*31.);
  p+=(aR.xyz-.5)*(1.-uGA)*s*1.6;
  vec3 dir=normalize(aR.xyz-.5+vec3(aP.xy*1.6,.02));
  p+=dir*(t*40.)/(1.+t*1.3)*(.25+aR.w); p.z-=t*34.*aR.w*aR.x; p.y-=t*t*2.5;
  gl_Position=uVP*vec4(bendW(uGP.xyz+p),1.);
  gl_PointSize=clamp(uPix*(.16+.26*aR.w)/max(gl_Position.w,.1),1.,38.);
  vA=uGA*exp(-t*1.5); vK=aR.w;
}`, HEAD + `
in float vA; in float vK; out vec4 o; uniform vec3 uGC;
void main(){ float r=length(gl_PointCoord-.5)*2.; float m=1.-smoothstep(.35,1.,r); if(m*vA<.004) discard;
  o=vec4(mix(uGC,vec3(1.6),vK*.45)*m*vA*1.7,m*vA*.35); }`];

  // ───────── ため具合の輪：自機のそばに置く（#252） ─────────
  SH.gauge = [HEAD + BEND + `
layout(location=0) in vec2 aP; uniform mat4 uVP; uniform vec4 uQ; uniform vec3 uCR,uCU; out vec2 vQ;
void main(){ vQ=aP; vec3 w=bendW(uQ.xyz)+(uCR*aP.x+uCU*aP.y)*uQ.w; gl_Position=uVP*vec4(w,1.); }`, HEAD + `
in vec2 vQ; out vec4 o; uniform vec4 uV; uniform vec3 uC;
void main(){
  // 自機の下の弧。輪で囲むと、当たり判定に見えてしまう
  float r=length(vQ), a=(atan(vQ.x,-vQ.y)+1.05)/2.1; if(a<0.||a>1.) discard;
  float w=max(fwidth(r)*1.3,1e-4); float band=smoothstep(.78-w,.78,r)*(1.-smoothstep(.86,.86+w,r));
  float border=smoothstep(.74-w,.74,r)*(1.-smoothstep(.9,.9+w,r));
  float on=step(a,uV.x), tick=1.-smoothstep(.012,.022,abs(a-uV.y));
  vec3 c=mix(uC,vec3(1.8,1.24,.32),smoothstep(.96,1.,uV.x)*(.5+.5*sin(uV.w*10.)));
  float fg=band*on;
  float hr=(r-.82)*9., halo=exp(-hr*hr)*on*.13*uV.x;
  vec3 rgb=vec3(.018,.021,.052)*border+c*(fg+halo)+vec3(1.)*band*tick*.7;
  float al=max(border*.82,fg);
  o=vec4(rgb,al)*uV.z;
}`];

  // ───────── 惑星：集めた分だけ、かけらが埋まっていく。1枚の板の上で、球・輪・月を計算で描く ─────────
  // uK: 大地, 輪, 月, 核（0〜1）　uM: 時刻, 拍, 濃さ, 新しいかけらの光
  SH.planet = [HEAD + `
layout(location=0) in vec2 aP; uniform vec4 uB; out vec2 vQ;
void main(){ vQ=aP*1.95; gl_Position=vec4(uB.xy+aP*uB.zw,0.,1.); }`, HEAD + NOISE + `
in vec2 vQ; out vec4 o; uniform int uT; uniform vec4 uK,uM; uniform vec3 uC;
vec4 over(vec4 a,vec4 b){ return b+a*(1.-b.a); }
uniform sampler2D tMap,tCloud; uniform float uMapOn,uCloudOn,uChart;
vec3 skin(vec3 p,float lat,float t){
  vec2 uv=vec2(atan(p.x,p.z)/6.283185+.5,.5-lat/3.14159);
  vec3 surface=texture(tMap,uv).rgb;
  if(uT==1 && uCloudOn>.5){
    float cloud=texture(tCloud,uv+vec2(.018*t,0.)).r;
    surface=mix(surface,vec3(.97,1.,1.),cloud*.88);
  }
  return mix(uC*.8,surface*1.26,uMapOn);
}
void main(){
  vec2 q=vQ; float r=length(q), t=uM.x, w=fwidth(r)*1.2+1e-4; vec3 L=normalize(vec3(-.55,.6,.62)); vec4 c=vec4(0.);
  float tilt=.38-.14*float(uT);
  float ca=cos(tilt), sa=sin(tilt); vec2 e=vec2(q.x*ca+q.y*sa,(-q.x*sa+q.y*ca)/.27); float er=length(e), ew=fwidth(er)*1.2+1e-4;
  // 輪：くだいた宝石の割合だけ、ぐるっとつながる。足りない所は、うすい線で見せておく
  float band=smoothstep(1.34-ew,1.34,er)*(1.-smoothstep(1.76,1.76+ew,er)), aa=fract(atan(e.x,-e.y)/6.28318+.5), on=step(aa,uK.y)*step(.0001,uK.y);
  float gap=smoothstep(.0,.03,abs(er-1.56)), ln=1.-smoothstep(.0,ew*1.6,abs(er-1.55));
  vec3 rc=mix(vec3(.30,1.,.72),vec3(.85,1.,.94),.5+.5*sin(er*46.))*(.55+.45*smoothstep(-1.6,1.6,-q.x+q.y));
  vec4 ring=vec4(rc,1.)*band*gap*on*.92+vec4(vec3(.6),.6)*ln*(1.-on)*.32; bool front=e.y<0.;
  if(uChart>.5){
    // 獲得済みの輪だけを浮かべ、地形を隠すガイドはリザルトだけに出す。
    float dens=(.38+.22*vn(vec2(er*218.,float(uT)))+.12*sin(er*69.))*gap*band*on;
    ring=vec4(vec3(.83,.77,.69)*(.66-.25*q.x),1.)*dens;
    L=normalize(vec3(-.81,.57,.22));
  }
  // 月
  float ma=t*.55+2.2; vec2 mp=vec2(cos(ma)*1.62,sin(ma)*.5); mp=vec2(mp.x*ca+mp.y*sa,mp.x*sa*.4+mp.y*ca)*1.; float md=length(q-mp); bool mf=sin(ma)<0.; vec4 moon=vec4(0.);
  if(uK.z>.5){ vec2 mq=(q-mp)/.21; float z=sqrt(max(1.-dot(mq,mq),0.)); float l=.2+.9*max(dot(vec3(mq,z),L),0.); moon=vec4(vec3(1.,.93,.78)*l*(.8+.3*vn(mq*3.+5.)),1.)*(1.-smoothstep(.21-w,.21,md)); }
  if(!front) c=over(c,ring); if(!mf) c=over(c,moon);
  float halo=exp(-max(r-1.,0.)*7.)*step(1.,r)*.30*uK.x*uK.w*(1.-uChart); c+=vec4(uC*halo,halo*.4)*(1.-c.a);
  float speed=mix(.22,.038,uChart);
  if(r<1.+w){
    vec3 n=vec3(q,sqrt(max(1.-r*r,0.))); float cx=cos(.32), sx=sin(.32), cy=cos(t*speed), sy=sin(t*speed);
    vec3 p=vec3(n.x,n.y*cx-n.z*sx,n.y*sx+n.z*cx); p=vec3(p.x*cy-p.z*sy,p.y,p.x*sy+p.z*cy);
    float lat=asin(clamp(p.y,-1.,1.)); vec2 g=vec2(atan(p.x,p.z)/6.28318*18.+9.,lat/3.14159*10.+5.), id=floor(g), f=abs(fract(g)-.5);
    float h=h21(id+float(uT)*7.3+.5)*.995, have=step(h,uK.x)*step(.0001,uK.x), lit=.13+.95*max(dot(n,L),0.), fr=pow(1.-n.z,3.);
    vec2 gw=vec2(.022/max(cos(lat),.12)*.9,.014)*2.+.012; float line=max(smoothstep(.5-gw.x,.5,f.x),smoothstep(.5-gw.y,.5,f.y));
    vec3 s=skin(p,lat,t)*lit+uC*fr*.55; s=mix(s,s*.72,line*step(uK.x,.999)*.6); s+=vec3(1.,.9,.6)*uM.w*exp(-max(uK.x-h,0.)*26.);
    float core=uK.w*exp(-r*r*11.); vec4 gh=vec4(uC*(line*.13+.02+fr*.19)+mix(uC,vec3(1.),.45)*core*.16+s*(.64+.11*uK.w),.98);
    vec4 surface=mix(gh,vec4(s,1.),have);
    if(uChart>.5){
      float light=dot(n,L), day=smoothstep(-.14,.88,light);
      vec3 air=mix(vec3(.56,.76,1.),vec3(1.,.56,.33),float(uT==0 || uT==3));
      vec3 rock=skin(p,lat,t*.21)*(.07+day*(.86+.12*uK.x));
      rock+=air*fr*max(.04,light)*.59;
      surface=vec4(rock+vec3(.006,.011,.023),1.);
    }
    c=over(c,surface*(1.-smoothstep(1.-w,1.+w*.2,r)));
  }
  if(front) c=over(c,ring); if(mf) c=over(c,moon);
  o=c*uM.z;
}`];

  // ───────── 仕上げ（#213 最終出力が画質を決める） ─────────
  SH.down = [FSQ, HEAD + `
in vec2 vUv; out vec4 o; uniform sampler2D tA; uniform vec2 uPx; uniform float uFirst;
vec3 s(vec2 d){ vec3 v=min(texture(tA,vUv+d*uPx).rgb,vec3(22.)); return any(isnan(v))?vec3(0.):v; }   // 1画素の異常値を画面に広げない
void main(){
  vec3 c=s(vec2(0.))*.25+(s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.125
        +(s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,-2.))+s(vec2(0.,2.)))*.0625;
  if(uFirst>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(1.,2.6,l); }
  o=vec4(c,1.);
}`];
  SH.up = [FSQ, HEAD + `
in vec2 vUv; out vec4 o; uniform sampler2D tA; uniform vec2 uPx; uniform float uK;
void main(){ vec3 c=vec3(0.);
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){ float w=(x==0?2.:1.)*(y==0?2.:1.)/16.; c+=texture(tA,vUv+vec2(float(x),float(y))*uPx).rgb*w; }
  o=vec4(c*uK,1.); }`];
  SH.rays = [FSQ, HEAD + `
in vec2 vUv; out vec4 o; uniform sampler2D tA; uniform vec2 uC;
void main(){ vec2 d=(uC-vUv)/30.; vec2 p=vUv; vec3 c=vec3(0.); float w=1.,sum=0.;
  for(int i=0;i<30;i++){ c+=min(texture(tA,p).rgb,vec3(6.))*w; sum+=w; w*=.95; p+=d; } o=vec4(c/sum,1.); }`];
  SH.post = [FSQ, HEAD + `
in vec2 vUv; out vec4 o; uniform sampler2D tS,tB,tR;
uniform float uEx,uBloom,uRay,uBlur,uCA,uVig,uFlash,uInv,uSat,uTime,uDim,uAsp; uniform vec3 uFlashC; uniform vec2 uCen;
void main(){
  vec2 d=vUv-uCen; float r2=dot(d*vec2(uAsp,1.),d*vec2(uAsp,1.)); vec3 c;
  if(uBlur>.002){
    c=vec3(0.); float k=uBlur*smoothstep(.01,.45,r2);
    for(int i=0;i<10;i++){ c+=min(texture(tS,uCen+d*(1.-k*float(i)*.1)).rgb,vec3(12.)); } c*=.1;
  } else c=texture(tS,vUv).rgb;
  if(uCA>.0005){ vec2 q=d*uCA*r2*4.; c.r=mix(c.r,texture(tS,vUv-q).r,.8); c.b=mix(c.b,texture(tS,vUv+q).b,.8); }
  c+=texture(tB,vUv).rgb*uBloom+texture(tR,vUv).rgb*uRay;
  c*=uEx;
  c*=1.-uVig*smoothstep(.12,.95,r2);
  c=clamp((c*(2.51*c+.03))/(c*(2.43*c+.59)+.14),0.,1.);
  c=mix(vec3(dot(c,vec3(.25,.62,.13))),c,uSat);
  c=mix(c,(1.-c)*vec3(.92,.9,1.),uInv);
  c=mix(c,uFlashC,uFlash);
  c*=1.-uDim;
  c=pow(max(c,0.),vec3(1./2.2));
  c+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.018;
  o=vec4(c,1.);
}`];
})();
