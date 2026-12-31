// Ocena gibanja padavin iz zaporednih radarskih slik (deluje v brskalniku in v Node).
// Vhod: k = razredi jakosti (0 = suho), slika W×H, meje s,w,n,e v stopinjah.
const Gibanje=(()=>{
 const F=4; // ena celica = 4×4 slikovne pike, približno 2 km
 function small(f){if(f.sm)return f.sm;const w=f.W/F|0,h=f.H/F|0,o=new Float32Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let a=0;for(let j=0;j<F;j++)for(let i=0;i<F;i++)a+=f.k[(y*F+j)*f.W+x*F+i];o[y*w+x]=a/(F*F)}return f.sm={w,h,o}}
 const cell=(f,p)=>[(p.lng-f.w)/(f.e-f.w)*f.W/F,(f.n-p.lat)/(f.n-f.s)*f.H/F];
 // premik (celic na minuto) v okolici točke, iz slik a (starejša) in b (novejša)
 function match(a,b,cx,cy,R,M){const A=small(a),B=small(b),w=A.w,h=A.h;let best=-1,bx=0,by=0,zero=0;const x0=Math.max(0,cx-R|0),x1=Math.min(w-1,cx+R|0),y0=Math.max(0,cy-R|0),y1=Math.min(h-1,cy+R|0);let n=0;
  for(let y=y0;y<=y1;y+=2)for(let x=x0;x<=x1;x+=2)if(B.o[y*w+x]>.3)n++;if(n<25)return null;
  const sc=(dx,dy)=>{let s=0,p=0,q=0,U=0,V=0,N=0;for(let y=y0;y<=y1;y+=2)for(let x=x0;x<=x1;x+=2){const X=x-dx,Y=y-dy;if(X<0||Y<0||X>=w||Y>=h)continue;const u=B.o[y*w+x],v=A.o[Y*w+X];s+=u*v;p+=u*u;q+=v*v;U+=u;V+=v;N++}p-=U*U/N;q-=V*V/N;s-=U*V/N;return p>0&&q>0&&N>60?s/Math.sqrt(p*q):0};
  for(let dy=-M;dy<=M;dy++)for(let dx=-M;dx<=M;dx++){if(dx*dx+dy*dy>M*M)continue;const c=sc(dx,dy)-0;if(c>best)best=c,bx=dx,by=dy}
  return{dx:bx,dy:by,c:best}}
 function motion(fr,p){const b=fr.at(-1),t=+b.t,[cx,cy]=cell(b,p),v=[];
  for(const m of[20,30]){const a=fr.find(f=>Math.abs(t-f.t-m*6e4)<61e3);if(!a)continue;const r=match(a,b,cx,cy,70,Math.ceil(m*.75));if(r&&r.c>.2)v.push([r.dx/m,r.dy/m,r.c])}
  if(!v.length)return null;const med=i=>v.map(x=>x[i]).sort((a,b)=>a-b)[v.length>>1];return{vx:med(0),vy:med(1),c:med(2)}}
 const wetAt=(B,x,y,r)=>{let n=0,a=0,m=0;for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i++){const X=Math.round(x)+i,Y=Math.round(y)+j;if(i*i+j*j>r*r+.5||X<0||Y<0||X>=B.w||Y>=B.h)continue;n++;const v=B.o[Y*B.w+X];if(v>.5)a++;m=Math.max(m,v)}return n?[a/n,m]:[0,0]};
 const DIRS=['s severa','s severovzhoda','z vzhoda','z jugovzhoda','z juga','z jugozahoda','z zahoda','s severozahoda'];
 // rezultat: {wet, start, end, dir, kmh, max}; start/end v minutah ali null
 function forecast(fr,p,H=75){const b=fr.at(-1);if(p.lng<b.w+.35||p.lng>b.e-.35||p.lat<b.s+.2||p.lat>b.n-.2)return null;const B=small(b),[cx,cy]=cell(b,p),now=wetAt(B,cx,cy,1)[0]>.3,m=motion(fr,p),out={wet:now,start:null,end:null,dir:'',kmh:0,max:0};if(!m)return out;
  const kx=(b.e-b.w)*Math.cos(p.lat*Math.PI/180)*111.2/B.w,ky=(b.n-b.s)*111.2/B.h,sx=m.vx*kx,sy=m.vy*ky;out.kmh=Math.round(Math.hypot(sx,sy)*60);
  if(out.kmh>=6)out.dir=DIRS[Math.round(((Math.atan2(-sx,sy)*180/Math.PI+360)%360)/45)%8];
  let run=0;for(let t=5;t<=H;t+=5){const r=1+Math.round(t/30),[a,x]=wetAt(B,cx-m.vx*t,cy-m.vy*t,r),w=a>=.45;if(!now){if(w){if(out.start==null&&++run>=2)out.start=t-5;out.max=Math.max(out.max,x)}else if(out.start==null)run=0}else if(out.end==null){if(a<.3){if(++run>=3)out.end=t-10}else run=0}}
  return out}
 return{forecast,motion,small,wetAt,cell}})();
if(typeof module!=='undefined')module.exports=Gibanje;
