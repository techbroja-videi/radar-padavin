// 3D Zemlja: dan in noč, Sonce in Luna po dejanskem času, zadnja radarska slika sveta.
// Smeri Sonca in Lune so izračunane, razdalje in velikosti pa niso v merilu.
window.Zemlja=(()=>{
 const R=Math.PI/180,T3='https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js',TX='https://cdn.jsdelivr.net/npm/three-globe@2.31.0/example/img/';
 const n180=a=>((a+180)%360+360)%360-180,s=a=>Math.sin(a*R),c=a=>Math.cos(a*R);
 // točka na Zemlji, nad katero je telo v zenitu
 const sub=(la,be,d,jd)=>{const e=23.439-4e-7*d,ra=Math.atan2(s(la)*c(e)-Math.tan(be*R)*s(e),c(la))/R,de=Math.asin(s(be)*c(e)+c(be)*s(e)*s(la))/R;return{lat:de,lng:n180(ra-(280.46061837+360.98564736629*d))}};
 function sky(t){const d=t/864e5+2440587.5-2451545,g=357.529+.98560028*d,q=280.459+.98564736*d,ls=q+1.915*s(g)+.02*s(2*g);
  const L=218.316+13.176396*d,M=134.963+13.064993*d,F=93.272+13.22935*d,D=297.85+12.190749*d,lm=L+6.289*s(M)+1.274*s(2*D-M)+.658*s(2*D)-.186*s(g)-.214*s(2*M)-.114*s(2*F),bm=5.128*s(F)+.281*s(M+F)+.278*s(M-F)+.173*s(2*D-F);
  const el=Math.acos(c(bm)*c(lm-ls))/R;return{sun:sub(ls,0,d),moon:sub(lm,bm,d),lit:(1-c(el))/2,wax:n180(lm-ls)>0}}
 const vec=(p,r=1)=>[r*c(p.lat)*c(p.lng),r*s(p.lat),-r*c(p.lat)*s(p.lng)];
 const DIR=['severu','severovzhodu','vzhodu','jugovzhodu','jugu','jugozahodu','zahodu','severozahodu'];
 const altaz=(p,o)=>{const h=(p.lng-o.lng),a=Math.asin(s(p.lat)*s(o.lat)+c(p.lat)*c(o.lat)*c(h))/R,z=(Math.atan2(-c(o.lat)*s(h),s(o.lat)*c(p.lat)-c(o.lat)*s(p.lat)*c(h))/R+720)%360;return{alt:Math.round(a),dir:DIR[Math.round(z/45)%8]}};
 const pos=(p,o)=>{const a=altaz(p,o);return a.alt>=0?`${a.alt}° nad obzorjem, na ${a.dir}`:`${-a.alt}° pod obzorjem`};
 const phase=k=>k.lit<.03?'mlaj':k.lit>.97?'polna luna':`${Math.round(k.lit*100)} % osvetljena, ${k.wax?'raste':'pojema'}`;
 let live=null;
 async function open(o){if(live)return;live={};document.body.classList.add('z3');const el=document.createElement('div');el.id='z3';el.innerHTML='<canvas></canvas><div class="zu" aria-hidden="true"></div><p class="zl">Nalagam Zemljo …</p><button class="zx">Nazaj na zemljevid</button><div class="zc"><b class="zt"></b><span class="zs"></span><span class="zm"></span><input type="range" min="-24" max="24" step="0.25" value="0" aria-label="Premik časa"><div class="zb"><button data-g="ure" aria-pressed="false">Ura</button><button data-g="sun">Sonce</button><button data-g="moon">Luna</button><button data-g="me">Moj kraj</button><button data-g="now">Zdaj</button></div></div>';document.body.appendChild(el);
  const Q=x=>el.querySelector(x),cv=Q('canvas');let stop=false,rend=null;
  const close=p=>{if(stop)return;stop=true;removeEventListener('resize',size);if(rend){rend.dispose();rend.forceContextLoss()}el.remove();document.body.classList.remove('z3');live=null;o.exit(p)};
  let size=()=>{};live.close=()=>close();Q('.zx').onclick=()=>close();
  let T;try{T=await import(T3)}catch{close();o.fail();return}if(stop)return;
  try{rend=new T.WebGLRenderer({canvas:cv,antialias:true,powerPreference:'low-power'})}catch{close();o.fail();return}
  rend.setPixelRatio(Math.min(2,devicePixelRatio||1));cv.addEventListener('webglcontextlost',()=>{if(!stop){close();o.fail()}});
  const sc=new T.Scene,cam=new T.PerspectiveCamera(45,1,.1,300),v3=a=>new T.Vector3(...a),ld=new T.TextureLoader;ld.setCrossOrigin('anonymous');
  // zvezde, gostejše ob Rimski cesti
  {const n=5200,p=new Float32Array(n*3),k=new Float32Array(n*3),z=new Float32Array(n),ax=v3([.4,.75,.52]).normalize();let i=0;while(i<n){const v=new T.Vector3().randomDirection(),b=Math.abs(v.dot(ax));if(Math.random()>.35+.65*Math.exp(-b*b*30))continue;v.multiplyScalar(120).toArray(p,i*3);const h=Math.random(),m=Math.pow(Math.random(),5);k.set(h<.2?[1,.84,.68]:h<.45?[.72,.83,1]:[1,1,1],i*3);z[i]=1.5+m*3.6;i++}
   const g=new T.BufferGeometry;g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('k',new T.BufferAttribute(k,3));g.setAttribute('z',new T.BufferAttribute(z,1));
   sc.add(new T.Points(g,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{r:{value:rend.getPixelRatio()}},vertexShader:'attribute vec3 k;attribute float z;uniform float r;varying vec3 c;void main(){c=k*min(1.,.35+z*.28);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_PointSize=z*r;}',fragmentShader:'varying vec3 c;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(c,smoothstep(.5,.15,d));}'})))}
  // Zemlja
  const px=(r,g,b,a=255)=>{const t=new T.DataTexture(new Uint8Array([r,g,b,a]),1,1);t.needsUpdate=true;return t};
  const U={day:{value:px(24,60,120)},night:{value:px(0,0,0)},rain:{value:px(0,0,0,0)},zone:{value:px(0,0,0,0)},zo:{value:0},sun:{value:v3([1,0,0])}};
  const VS='varying vec2 u;varying vec3 n;varying vec3 w;void main(){u=uv;n=normalize(position);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
  sc.add(new T.Mesh(new T.SphereGeometry(1,96,64),new T.ShaderMaterial({uniforms:U,vertexShader:VS,fragmentShader:`uniform sampler2D day,night,rain,zone;uniform float zo;uniform vec3 sun;varying vec2 u;varying vec3 n;varying vec3 w;void main(){float d=dot(n,sun),k=smoothstep(-.12,.2,d);vec3 e=normalize(cameraPosition-w);vec3 a=texture2D(day,u).rgb;float sea=smoothstep(.02,.16,a.b-a.r);vec3 h=normalize(sun+e);
   vec3 c=a*(.12+1.25*max(d,0.))+vec3(1.,.9,.7)*pow(max(dot(n,h),0.),60.)*.35*sea*k;vec3 q=texture2D(night,u).rgb*1.5+a*vec3(.05,.07,.13);c=mix(q,c,k);c+=vec3(.9,.35,.1)*smoothstep(.16,0.,abs(d-.02))*.13;
   vec4 z=texture2D(zone,u);c=mix(c,z.rgb,z.a*zo*(.6+.4*k));vec4 r=texture2D(rain,u);c=mix(c,r.rgb*(.45+.55*k),r.a*.85);float f=pow(1.-max(dot(n,e),0.),3.);c+=vec3(.25,.55,1.)*f*(.12+.75*k);gl_FragColor=vec4(c,1.);}`})));
  sc.add(new T.Mesh(new T.SphereGeometry(1.13,64,48),new T.ShaderMaterial({uniforms:{sun:U.sun},transparent:true,depthWrite:false,side:T.BackSide,blending:T.AdditiveBlending,vertexShader:VS,fragmentShader:'uniform vec3 sun;varying vec3 n;varying vec3 w;void main(){vec3 e=normalize(cameraPosition-w);float f=pow(clamp(-dot(n,e)*1.9,0.,1.),3.);gl_FragColor=vec4(vec3(.25,.55,1.)*f*(.12+.88*smoothstep(-.3,.4,dot(n,sun))),1.);}'})));
  const tex=(f,k)=>ld.load(TX+f,t=>{if(stop)return;t.colorSpace=T.NoColorSpace;t.anisotropy=4;U[k].value=t;if(k==='day')Q('.zl').hidden=true},undefined,()=>{if(k==='day'&&!stop){U.day.value=plain();Q('.zl').hidden=true}});
  const plain=()=>{const a=document.createElement('canvas');a.width=2048;a.height=1024;const x=a.getContext('2d');x.fillStyle='#12356e';x.fillRect(0,0,2048,1024);x.fillStyle='#4f8a4a';x.strokeStyle='#d8e6c8';for(const q of DRZAVE.split('~')){x.beginPath();q.trim().split(';').forEach((p,i)=>{const[l,b]=p.split(',');x[i?'lineTo':'moveTo']((+l+180)/360*2048,(90-b)/180*1024)});x.fill();x.stroke()}return new T.CanvasTexture(a)};
  tex('earth-blue-marble.jpg','day');tex('earth-night.jpg','night');
  // radar: 16 ploščic v Mercatorju prevedemo v enakomerno mrežo
  (async()=>{try{const d=await(await fetch('https://api.rainviewer.com/public/weather-maps.json')).json(),b=d.host+d.radar.past.at(-1).path,m=document.createElement('canvas');m.width=m.height=2048;const x=m.getContext('2d',{willReadFrequently:true});
   await Promise.all(Array.from({length:16},(_,i)=>new Promise(r=>{const g=new Image;g.crossOrigin='anonymous';g.onload=()=>{const X=(i%4)*512,Y=(i>>2)*512;x.drawImage(g,X,Y,512,512);const q=x.getImageData(X,Y,512,512);SvetBarve(new Uint32Array(q.data.buffer),512);x.putImageData(q,X,Y);r()};g.onerror=r;g.src=`${b}/512/2/${i%4}/${i>>2}/2/1_0.png`})));
   if(stop)return;const a=document.createElement('canvas');a.width=2048;a.height=1024;const y=a.getContext('2d');for(let j=0;j<1024;j++){const la=90-(j+.5)/1024*180;if(Math.abs(la)>85)continue;const v=(1-Math.log(Math.tan(Math.PI/4+la*R/2))/Math.PI)/2*2048;y.drawImage(m,0,v,2048,1,0,j,2048,1)}
   const t=new T.CanvasTexture(a);t.colorSpace=T.NoColorSpace;t.premultiplyAlpha=false;U.rain.value=t}catch{}})();
  // Sonce in Luna
  const disc=(f,n=256)=>{const a=document.createElement('canvas');a.width=a.height=n;f(a.getContext('2d'),n);return new T.CanvasTexture(a)};
  const sun=new T.Sprite(new T.SpriteMaterial({blending:T.AdditiveBlending,depthWrite:false,transparent:true,map:disc((x,n)=>{const g=x.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);g.addColorStop(0,'#fff');g.addColorStop(.13,'#fffbe6');g.addColorStop(.17,'rgba(255,220,130,.75)');g.addColorStop(.36,'rgba(255,170,60,.22)');g.addColorStop(1,'rgba(255,140,30,0)');x.fillStyle=g;x.fillRect(0,0,n,n)})}));sun.scale.setScalar(17);sc.add(sun);
  const moonT=disc((x,n)=>{x.fillStyle='#bdbbb5';x.fillRect(0,0,n,n);let q=7;const r=()=>(q=q*16807%2147483647)/2147483647;for(let i=0;i<14;i++){x.fillStyle=`rgba(95,95,100,${.12+r()*.2})`;x.beginPath();x.ellipse(r()*n,n*.2+r()*n*.55,8+r()*26,6+r()*18,r()*3,0,7);x.fill()}for(let i=0;i<130;i++){const a=r()*n,b=r()*n,s=1+r()*r()*7;x.fillStyle='rgba(235,233,225,.4)';x.beginPath();x.arc(a,b,s,0,7);x.fill();x.fillStyle='rgba(110,108,105,.45)';x.beginPath();x.arc(a+s*.2,b+s*.2,s*.72,0,7);x.fill()}});
  const moon=new T.Mesh(new T.SphereGeometry(.42,40,28),new T.ShaderMaterial({uniforms:{m:{value:moonT},sun:U.sun},vertexShader:'varying vec2 u;varying vec3 n;void main(){u=uv;n=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform sampler2D m;uniform vec3 sun;varying vec2 u;varying vec3 n;void main(){gl_FragColor=vec4(texture2D(m,u).rgb*(.07+1.15*max(dot(n,sun),0.)),1.);}'}));sc.add(moon);
  const me=new T.Mesh(new T.SphereGeometry(.014,16,12),new T.MeshBasicMaterial({color:0xffd21f}));me.position.copy(v3(vec(o.place,1.004)));sc.add(me);const ring=new T.Mesh(new T.RingGeometry(.024,.031,40),new T.MeshBasicMaterial({color:0xffffff,side:T.DoubleSide,transparent:true}));ring.position.copy(v3(vec(o.place,1.006)));ring.lookAt(v3(vec(o.place,3)));sc.add(ring);
  // časovni pasovi: meje na krogli in lokalni čas v večjih mestih
  let zon=false,tags=[];const zu=Q('.zu'),zb=Q('[data-g=ure]'),keep=v=>{try{if(v===undefined)return localStorage.getItem('radar-z3ure')!=='0';localStorage.setItem('radar-z3ure',v?1:0)}catch{return true}};
  const tagT=()=>{const t=Date.now()+off*36e5;for(const g of tags){const a=Ure.at(g.p,t);g.e.className=a.n?'noc':'';g.e.firstChild.textContent=a.h;g.e.lastChild.textContent=[g.p.n,a.y].filter(Boolean).join(', ')}};
  const zones=async v=>{zon=v;zb.setAttribute('aria-pressed',v);zu.hidden=!v;U.zo.value=v?1:0;if(!v||tags.length)return;try{await Ure.load()}catch{if(!stop){zones(false);zb.hidden=true}return}if(stop)return;
   const t=new T.CanvasTexture(Ure.globe());t.colorSpace=T.NoColorSpace;t.premultiplyAlpha=false;t.anisotropy=4;U.zone.value=t;tags=Ure.towns.map(p=>{const e=document.createElement('div');e.innerHTML='<b></b><span></span>';e.style.visibility='hidden';zu.appendChild(e);return{p,e,v:v3(vec(p,1.005)),on:false}});tagT()};
  const tagP=()=>{if(!zon||!tags.length)return;const w=innerWidth,h=innerHeight,dir=cam.position.clone().normalize(),got=[],lim=1/cam.position.length()+.12;for(const g of [...tags].sort((a,b)=>b.on-a.on)){let ok=g.v.dot(dir)>lim,x,y;if(ok){const q=g.v.clone().project(cam);x=(q.x+1)/2*w;y=(1-q.y)/2*h;ok=x>30&&x<w-30&&!got.some(p=>Math.abs(p[0]-x)<84&&Math.abs(p[1]-y)<42)}if(ok){got.push([x,y]);g.e.style.transform=`translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)`}if(ok!==g.on||!g.s){g.s=1;g.on=ok;g.e.style.visibility=ok?'visible':'hidden'}}};
  // čas in položaj
  let off=0,K=null;const SUN=60,MOON=9;
  const time=()=>{const t=Date.now()+off*36e5;K=sky(t);U.sun.value.set(...vec(K.sun));sun.position.set(...vec(K.sun,SUN));moon.position.set(...vec(K.moon,MOON));moon.lookAt(0,0,0);const d=new Date(t);
   Q('.zt').textContent=`${o.place.n}, ${off?d.toLocaleDateString('sl',{weekday:'short',day:'numeric',month:'numeric'})+' ':''}${d.toLocaleTimeString('sl',{hour:'2-digit',minute:'2-digit'})}`;Q('.zs').textContent='Sonce: '+pos(o.place,K.sun);Q('.zm').textContent=`Luna: ${pos(o.place,K.moon)}, ${phase(K)}`;Q('[data-g=now]').hidden=!off;tagT()};
  Q('input').oninput=e=>{off=+e.target.value;time()};time();const iv=setInterval(()=>stop?clearInterval(iv):time(),3e4);
  if(keep())zones(true);
  // kamera: kroži okrog Zemlje
  let fitD=4,C={lat:Math.max(-70,Math.min(70,o.center.lat)),lng:o.center.lng,d:2},G=null,vx=0,vy=0;
  size=()=>{const w=innerWidth,h=innerHeight;rend.setSize(w,h,false);cam.aspect=w/h;cam.setViewOffset(w,h,0,w<900?70:30,w,h);cam.updateProjectionMatrix();const f=Math.tan(22.5*R);fitD=1/Math.sin(Math.atan(f*Math.min(w/h*.86,.66)));G={...(G||C),d:G?.d>fitD*1.05?G.d:fitD}};addEventListener('resize',size);size();
  const pt=new Map;let pd=0,moved=0,td=0;const L=e=>[e.clientX,e.clientY];
  cv.onpointerdown=e=>{try{cv.setPointerCapture(e.pointerId)}catch{}pt.set(e.pointerId,L(e));vx=vy=0;if(pt.size===1){moved=0;td=performance.now();G={...C}}pd=0};
  cv.onpointermove=e=>{const a=pt.get(e.pointerId);if(!a)return;const b=L(e);pt.set(e.pointerId,b);if(pt.size>1){moved=99;const[p,q]=[...pt.values()],d=Math.hypot(p[0]-q[0],p[1]-q[1]);if(pd)zoom(pd/d);pd=d;return}const dx=b[0]-a[0],dy=b[1]-a[1];moved+=Math.abs(dx)+Math.abs(dy);const k=.32*Math.min(1.2,C.d/fitD);vx=-dx*k;vy=dy*k;turn(vx,vy)};
  const up=e=>{if(!pt.delete(e.pointerId))return;pd=0;if(!pt.size&&moved<8&&performance.now()-td<400){const r=new T.Raycaster,w=cv.clientWidth,h=cv.clientHeight;r.setFromCamera(new T.Vector2(e.clientX/w*2-1,1-e.clientY/h*2),cam);const x=r.ray.intersectSphere(new T.Sphere(new T.Vector3,1),new T.Vector3);if(x)close({lat:Math.asin(x.y)/R,lng:Math.atan2(-x.z,x.x)/R,z:5})}};cv.onpointerup=cv.onpointercancel=up;
  const turn=(a,b)=>{C.lng=n180(C.lng+a);C.lat=Math.max(-85,Math.min(85,C.lat+b));G={...C,d:G.d}},zoom=k=>{G.d=Math.min(fitD*2.2,G.d*k);C.d=G.d;if(G.d<fitD*.55)close({lat:C.lat,lng:C.lng,z:3})};
  cv.addEventListener('wheel',e=>{e.preventDefault();zoom(Math.exp(Math.max(-60,Math.min(60,e.deltaY))*.002))},{passive:false});
  const face=(p,k)=>{const la=-p.lat+(-p.lat>50?-k:k);G={lat:Math.max(-80,Math.min(80,la)),lng:n180(p.lng+180),d:fitD*1.25};vx=vy=0};
  el.querySelector('.zb').onclick=e=>{const g=e.target.dataset.g;if(g==='ure'){keep(!zon);zones(!zon)}if(g==='sun')face(K.sun,15);if(g==='moon')face(K.moon,26);if(g==='me')G={lat:Math.max(-70,Math.min(70,o.place.lat)),lng:o.place.lng,d:fitD};if(g==='now'){off=0;Q('input').value=0;time()}};
  let lt=0;const loop=t=>{if(stop)return;requestAnimationFrame(loop);if(document.hidden)return;const dt=Math.min(.05,(t-lt)/1e3);lt=t;if(!pt.size&&(Math.abs(vx)>.02||Math.abs(vy)>.02)){turn(vx,vy);vx*=Math.exp(-dt*3.2);vy*=Math.exp(-dt*3.2)}
   const k=1-Math.exp(-dt*4.5);C.lng=n180(C.lng+n180(G.lng-C.lng)*k);C.lat+=(G.lat-C.lat)*k;C.d+=(G.d-C.d)*k;cam.position.set(...vec(C,C.d));cam.lookAt(0,0,0);ring.material.opacity=.45+.45*Math.sin(t/400);rend.render(sc,cam);tagP()};requestAnimationFrame(loop);
  live.dbg=()=>({K,C,off,G})}
 return{open,sky,altaz,close:()=>live?.close?.(),on:()=>!!live,dbg:()=>live?.dbg?.()}})();
