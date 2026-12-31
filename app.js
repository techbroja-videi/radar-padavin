{
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const API='https://vreme.arso.gov.si',ICO=API+'/app/common/images/svg/weather/',LJ='Europe/Ljubljana';
// Nastavitve in priljubljeni kraji ostanejo samo v tem brskalniku.
const mem=(k,v)=>{try{if(v===undefined)return JSON.parse(localStorage.getItem('radar-'+k));localStorage.setItem('radar-'+k,JSON.stringify(v))}catch{return null}};
const set=Object.assign({theme:'auto',op:78,fx:!matchMedia('(prefers-reduced-motion:reduce)').matches},mem('set')||{}),save=()=>mem('set',set);
const isDark=()=>document.documentElement.dataset.t==='dark';
const theme=()=>{document.documentElement.dataset.t=set.theme==='dark'||set.theme==='auto'&&matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'};theme();
// ARSO kraji: ime|država|širina|dolžina|pomembnost   Mesta: ime|država|širina|dolžina|glavno mesto
const ARSO=POSTAJE.split('~').map(r=>{r=r.split('|');return{n:KR[r[0]]||r[0].replace(/^Letališče /,''),q:r[0],c:r[1],lat:+r[2],lng:+r[3],z:+r[4],kam:+r[5]||0,arso:1}}).sort((a,b)=>b.z-a.z);
const CITY=(MESTA_1+"~"+MESTA_2).split('~').map((r,i)=>{r=r.split('|');return{n:SL[r[0]]||r[0],o:r[0],c:r[1],lat:+r[2],lng:+r[3],cap:+r[4],r:i-(+r[4]?600:0)}}).sort((a,b)=>a.r-b.r);
let reg;try{reg=new Intl.DisplayNames('sl',{type:'region'})}catch{}
const ctry=c=>{c=c==='BIH'?'BA':c;try{return reg.of(c)}catch{return c||''}};
const km=(a,b)=>{const r=Math.PI/180,x=(b.lng-a.lng)*r*Math.cos((a.lat+b.lat)/2*r),y=(b.lat-a.lat)*r;return 6371*Math.hypot(x,y)};
const near=(l,p)=>{let b,d=1e9;for(const x of l){const k=km(x,p);if(k<d)d=k,b=x}return[b,d]};
const getJ=async(u,ms=15000)=>{const c=new AbortController,t=setTimeout(()=>c.abort(),ms);try{const r=await fetch(u,{signal:c.signal});if(!r.ok)throw Error(r.status);return await r.json()}finally{clearTimeout(t)}};
const hm=(d,tz)=>d.toLocaleTimeString('sl',{hour:'2-digit',minute:'2-digit',timeZone:tz});
const num=(v,d=0)=>(v==null||v===''||isNaN(v))?null:+(+v).toFixed(d);
const deg=v=>v==null?'–':String(Math.round(v)).replace('-','−')+'°',mm=v=>String((+v).toFixed(1)).replace('.',',');
let tt;const toast=s=>{$('toast').textContent=s;$('toast').hidden=false;clearTimeout(tt);tt=setTimeout(()=>$('toast').hidden=true,6500)};
const phone=()=>innerWidth<900;

// --- zemljevid
const map=L.map('map',{zoomControl:false,zoomSnap:.5,minZoom:2,maxZoom:12,worldCopyJump:true,bounceAtZoomLimits:false,maxBounds:[[-85.05,-36000],[85.05,36000]],maxBoundsViscosity:1});
const minZ=()=>map.setMinZoom(Math.max(2,Math.ceil(Math.log2(innerHeight/256)*2)/2));minZ();map.on('resize',minZ);
map.attributionControl.setPrefix(false).setPosition('topright');
if(!phone())L.control.zoom({position:'bottomright'}).addTo(map);
// Podloga: OpenFreeMap (brez ključa). Brez WebGL: navadne ploščice OpenStreetMap.
let gl=null,dt0=0;
const osm=()=>L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:12,attribution:'© OpenStreetMap',className:'osm'}).addTo(map);
const styleFor=async()=>{const dk=isDark(),st=await getJ('https://tiles.openfreemap.org/styles/'+(dk?'dark':'positron'));
 for(const l of st.layers){if(l.type==='background')l.paint={'background-color':dk?'#1c2434':'#f3f2ec'};
  if(l.type==='fill'&&/water/.test(l.id))l.paint={...l.paint,'fill-color':dk?'#0f1625':'#c3d3e2'};
  if(/boundary/.test(l.id)&&l.type==='line')l.paint={...l.paint,'line-color':dk?'#8c9bbd':'#5d6b8c'};
  if(l.type==='symbol'){if(l['source-layer']==='place')l.paint={...l.paint,'text-opacity':0,'icon-opacity':0};else l.minzoom=Math.max(l.minzoom||0,9)}}
 return st};
// Osnova: obrisi držav so vedno narisani pod podrobno podlago, zato zemljevid ni nikoli prazen.
map.createPane('zem').style.zIndex=150;
const land=L.layerGroup().addTo(map),lr=L.canvas({pane:'zem',padding:.6}),drawLand=()=>{const d=isDark();land.clearLayers();for(const q of DRZAVE.split('~')){const p=q.trim().split(';').map(c=>{const[x,y]=c.split(',');return[+y,+x]});for(const o of[-360,0,360])L.polygon(o?p.map(a=>[a[0],a[1]+o]):p,{renderer:lr,pane:'zem',interactive:false,weight:.8,color:d?'#8c9bbd':'#5d6b8c',fillColor:d?'#1c2434':'#f3f2ec',fillOpacity:1}).addTo(land)}};drawLand();
// Podrobna podloga (WebGL). Telefon lahko sprosti grafični pomnilnik: takrat jo postavimo znova, po treh neuspehih preidemo na navadne ploščice.
const weak=(navigator.deviceMemory||8)<=3||(navigator.hardwareConcurrency||8)<=4; // šibkejša naprava: manj podrobnosti in delcev
let gb=null,gt=0,gn=0,busy=0;
const lostGl=()=>{const c=gl?.getCanvas?.();if(!c)return false;const x=c.getContext('webgl2')||c.getContext('webgl');return!x||x.isContextLost()};
// Knjižnica za podrobno podlago je velika, zato se naloži šele, ko je zemljevid že viden.
const addJs=u=>new Promise((ok,no)=>{const e=document.createElement('script');e.src=u;e.onload=ok;e.onerror=no;document.head.appendChild(e)});let glLib=null;
const loadGl=()=>glLib??=(async()=>{const c=document.createElement('link');c.rel='stylesheet';c.href='https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl.min.css';document.head.appendChild(c);await addJs('https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl.min.js');await addJs('https://cdn.jsdelivr.net/npm/@maplibre/maplibre-gl-leaflet@0.0.22/leaflet-maplibre-gl.js')})();
async function base(){if(busy)return;busy=1;try{const[st]=await Promise.all([styleFor(),loadGl()]);if(gb){try{gb.remove()}catch{}gb=gl=null}
  gb=L.maplibreGL({style:st,attributionControl:false,pixelRatio:Math.min(weak?1.5:2,devicePixelRatio||1),fadeDuration:weak?0:200,attribution:'© OpenStreetMap, OpenFreeMap'}).addTo(map);gl=gb.getMaplibreMap();
  gl.on('idle',()=>{gn=0;clearTimeout(dt0);dt0=setTimeout(dots,150)});gl.getCanvas().addEventListener('webglcontextlost',()=>again(400))}catch{if(gb){try{gb.remove()}catch{}gb=gl=null}osm()}busy=0}
function again(ms){clearTimeout(gt);gt=setTimeout(()=>{if(document.hidden||!gb||!lostGl())return;if(++gn>3){try{gb.remove()}catch{}gb=gl=null;osm()}else base()},ms)}
requestAnimationFrame(()=>setTimeout(base,0));document.addEventListener('visibilitychange',()=>{if(!document.hidden)again(300)});map.on('moveend',()=>again(200));
const reTheme=async()=>{const o=isDark();theme();if(o!==isDark()){drawLand();pokr.theme();if(gl)try{gl.setStyle(await styleFor())}catch{}}};
matchMedia('(prefers-color-scheme:dark)').addEventListener('change',reTheme);
const EU=[[36,-11],[61,31]],SI=[[45.4,13.35],[46.9,16.6]];
const pad=()=>phone()?{paddingTopLeft:[0,105],paddingBottomRight:[0,Math.min($('dock').offsetHeight||150,innerHeight*.45)]}:{paddingTopLeft:[400,0]};
const fit=(b,o={})=>map.fitBounds(b,{...pad(),...o});
fit(EU,{animate:false});

// --- radar
const SCALE=[[15,8,70,254],[18,0,120,254],[21,0,174,253],[24,0,220,254],[27,4,216,131],[30,66,235,66],[33,108,249,0],[36,184,250,0],[39,249,250,1],[42,254,198,0],[45,255,129,0],[48,254,64,5],[51,201,0,7],[54,159,0,0],[57,201,4,205]];
let mode='',frames=[],cur=0,playing=0,run=0;
const HAIL=[[1,250,225,0],[2,250,125,0],[3,250,0,0]];
// Obdelava radarskih slik ARSO teče v ločenih nitih (radar-delavec.js), da zemljevid med tem ne zastaja.
let wk=null,wi=0;const wq=new Map;
const workers=()=>{if(wk)return wk;wk=[];try{if(typeof OffscreenCanvas!=='undefined'&&typeof createImageBitmap==='function')for(let i=0;i<2;i++){const w=new Worker('radar-delavec.js');w.onmessage=e=>{const q=wq.get(e.data.id);wq.delete(e.data.id);if(q)e.data.err?q[1](Error(e.data.err)):q[0](e.data)};w.onerror=()=>{wk=[];for(const q of wq.values())q[1](Error('nit'));wq.clear()};wk.push(w)}}catch{wk=[]}return wk};
async function radarImg(u,bbox,S){const w=workers();if(w.length)try{return await new Promise((ok,no)=>{const id=++wi;wq.set(id,[ok,no]);w[id%w.length].postMessage({id,u,bbox,S})})}catch{}
 const im=new Image;im.crossOrigin='anonymous';im.src=u;await im.decode();const W=im.naturalWidth,H=im.naturalHeight,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);const o=x.createImageData(W,H),k=RadarObdelava(x.getImageData(0,0,W,H).data,o.data,W,H,bbox,S);x.putImageData(o,0,0);return{k,W,H,b:await new Promise(r=>c.toBlob(r))}}
// Že obdelane slike ostanejo v pomnilniku, zato se vsaka obdela samo enkrat.
const fcache=new Map;
const arsoFrame=f=>{let p=fcache.get(f.path);if(!p){const S=lay==='hail'?HAIL:SCALE,[so,w,n,e]=f.bbox.split(',').map(Number);p=radarImg(API+f.path,[so,w,n,e],S).then(q=>({t:new Date(f.valid),p:f.path,k:q.k,W:q.W,H:q.H,s:so,w,n,e,url:URL.createObjectURL(q.b)}));p.hail=lay==='hail';p.catch(()=>fcache.delete(f.path));fcache.set(f.path,p)}return p};
const evict=(li,hail)=>{const k=new Set(li.map(f=>f.path));for(const[u,p]of fcache)if(!k.has(u)&&p.hail===hail){fcache.delete(u);p.then(f=>{if(frames.includes(f))return;if(f.l)map.removeLayer(f.l);URL.revokeObjectURL(f.url)}).catch(()=>{})}};
const at=(f,p)=>{const X=(p.lng-f.w)/(f.e-f.w)*f.W|0,Y=(f.n-p.lat)/(f.n-f.s)*f.H|0;if(!f.k||X<0||Y<0||X>=f.W||Y>=f.H)return-1;let m=0;for(let a=-2;a<3;a++)for(let b=-2;b<3;b++)m=Math.max(m,f.k[(Y+a)*f.W+X+b]||0);return m};
// Svetovne ploščice v barvah ARSO. Kjer je na voljo slovenski radar, se svetovni na robu mehko umakne.
const paintTile=(c,clip)=>{const im=c._im;if(!im)return;const x=c.getContext('2d',{willReadFrequently:true});x.clearRect(0,0,256,256);x.drawImage(im,0,0,256,256);const d=x.getImageData(0,0,256,256);let fade=null;
 if(clip){const{x:tx,y:ty,z}=c._co,n=2**z,ln=X=>(tx+(X+.5)/256)/n*360-180,la=Y=>Math.atan(Math.sinh(Math.PI*(1-2*(ty+(Y+.5)/256)/n)))*180/Math.PI;if(ln(255)>clip.w&&ln(0)<clip.e&&la(0)>clip.s&&la(255)<clip.n){const fx=[],fy=[];for(let i=0;i<256;i++){const g=ln(i),t=la(i);fx.push(Math.min((g-clip.w)/.35,(clip.e-g)/.35));fy.push(Math.min((t-clip.s)/.25,(clip.n-t)/.25))}fade=(X,Y)=>Math.min(1,fx[X],fy[Y])}}
 SvetBarve(new Uint32Array(d.data.buffer),256,fade);x.putImageData(d,0,0)};
const World=L.GridLayer.extend({createTile(co,done){const c=document.createElement('canvas'),im=new Image;c.width=c.height=256;c._co=co;im.crossOrigin='anonymous';im.onload=()=>{c._im=im;paintTile(c,this.options.f.clip);done(null,c)};im.onerror=()=>done(null,c);im.src=L.Util.template(this.options.f.url,co);return c}});
const layer=f=>f.l??=f.k?L.imageOverlay(f.url,[[f.s,f.w],[f.n,f.e]],{opacity:0,zIndex:2,attribution:'Radar: ARSO'}):new World({f,opacity:0,maxNativeZoom:7,maxZoom:12,attribution:'Radar: <a href="https://www.rainviewer.com">RainViewer</a>'}).on('load',maskSoon);
// Na robu dosega slovenski radar zazna manj, zato se svetovni umakne šele v osrednjem delu (Slovenija z bližnjo okolico).
const core=a=>a&&{w:a.w+.9,e:a.e-.9,s:a.s+.55,n:a.n-.55};
const setClip=(f,a)=>{a=core(a);if(f.clip===a||f.clip&&a){f.clip=a;return}f.clip=a;if(f.l)for(const t of Object.values(f.l._tiles||{}))paintTile(t.el,a)};
// Spremljevalna slika drugega vira ob istem času: v slovenskem pogledu svetovni radar zunaj dosega, v svetovnem slovenski
let shown=[];const buddy=f=>lay!=='rain'?null:f.k?(beyond()?pickT(store.svet,f):null):map.getZoom()>=3.5?pickT(store.arso,f):null;
const pickT=(o,f)=>{let b=null,d=391e3;for(const g of o){const q=Math.abs(g.t-f.t);if(q<d)d=q,b=g}return b};
const beyond=()=>{const a=core(store.arso[0]||frames.find(f=>f.k)),b=map.getBounds();return!a||b.getWest()<a.w+.3||b.getEast()>a.e-.3||b.getSouth()<a.s+.2||b.getNorth()>a.n-.2};
// Območja brez radarja
const pokr=Pokritost(map,{active:()=>lay==='rain'&&!fcOn&&frames.length>0,note:d=>{const e=$('cvn');e.hidden=d<.04;e.classList.toggle('big',d>.6);e.innerHTML='<i></i>'+(d>.6?'Tu ni radarja. Tapni kraj za napoved.':'Črtkano: ni radarskih podatkov')}});
const every=()=>[...new Set([...frames,...store.arso,...store.svet])];
const len=()=>fcOn?fcH.length:frames.length;
function show(i){if(fcOn)return showFc(i);if(!frames.length)return;cur=(i+frames.length)%frames.length;const f=frames[cur];
 const co=buddy(f),nx=co?[f,co]:[f];for(const g of nx)if(!g.k)setClip(g,nx.find(q=>q.k)||null);
 for(const g of nx){const l=layer(g);if(!map.hasLayer(l))l.addTo(map);l.setOpacity(set.op/100)}
 const off=every().filter(g=>g.l&&!nx.includes(g)&&!hold?.includes(g));for(const g of off)if(map.hasLayer(g.l))g.l.setOpacity(0);shown=nx;pokr.sync();
 if(hold){const h=hold;hold=null;setTimeout(()=>hide(h.filter(g=>!shown.includes(g))),f.k?60:450)}
 $('sl').max=frames.length-1;$('sl').value=cur;$('tm').textContent=hm(f.t);
 const m=Math.max(0,Math.round((Date.now()-f.t)/6e4));$('ago').textContent=m<60?`pred ${m} min`:`pred ${Math.floor(m/60)} h ${m%60} min`;maskSoon()}
const PI='<svg width="22" height="22" fill="currentColor"><path d="M6 3l13 8-13 8z"/></svg>',PA='<svg width="22" height="22" fill="currentColor"><path d="M5 4h4v14H5zM13 4h4v14h-4z"/></svg>';$('play').innerHTML=PI;
function setPlay(on){clearTimeout(playing);playing=0;$('play').innerHTML=on?PA:PI;$('play').setAttribute('aria-label',on?'Ustavi':'Predvajaj');
 if(!on)return;if(!fcOn&&lay==='rain'&&(mode!=='arso'||beyond()))for(const f of mode==='arso'?store.svet:frames){const l=layer(f);if(!map.hasLayer(l))l.addTo(map)}
 const st=()=>{show(cur+1);playing=setTimeout(st,cur===len()-1?1500:fcOn?700:mode==='arso'?260:420)};playing=setTimeout(st,60)}
$('play').onclick=()=>setPlay(!playing);$('sl').oninput=e=>{setPlay(0);show(+e.target.value)};
// Slike obeh pogledov (Slovenija, svet) ostanejo pripravljene, ob preklopu se le skrijejo ali pokažejo.
const store={arso:[],svet:[]};let hold=null;
const hide=a=>a.forEach(f=>{if(f.l)map.removeLayer(f.l)});
const worldFrames=async()=>{const d=await getJ('https://api.rainviewer.com/public/weather-maps.json'),o=new Map(store.svet.map(f=>[f.url,f]));return d.radar.past.map(f=>{const url=d.host+f.path+'/256/{z}/{x}/{y}/2/1_0.png';return o.get(url)||{t:new Date(f.time*1000),url}})};
// V mirovanju vnaprej pripravi slovenski radar, če je zemljevid v okolici in uporabnik ne varčuje s podatki.
let pre=0;const preload=()=>{const c=map.getCenter();if(pre||store.arso.length&&Date.now()-store.arso.at(-1).t<9e5||navigator.connection?.saveData||c.lat<38||c.lat>54||c.lng<2||c.lng>28)return;pre=1;setTimeout(async()=>{try{if(mode==='arso'||lay!=='rain')return;const li=(await getJ(API+'/api/1.0/inca_precip_data/?lang=sl')).filter(f=>f.mode==='ANL');if(lay!=='rain')return;const a=(await Promise.all(li.map(f=>arsoFrame(f).catch(()=>null)))).filter(Boolean);if(mode!=='arso'){const o=store.arso;store.arso=a;hide(o.filter(f=>!a.includes(f)));if(!playing&&!fcOn&&lay==='rain')show(cur);evict(li,false)}}catch{}finally{pre=0}},500)};
async function loadRadar(){if(fcOn||lay==='snow'||lay==='ura')return;const id=++run,m=mode;
 try{
  if(m==='arso'){const hail=lay==='hail',li=(await getJ(API+`/api/1.0/${hail?'inca_hail_data':'inca_precip_data'}/?lang=sl`)).filter(f=>f.mode==='ANL');if(id!==run)return;
   if(frames.length===li.length&&frames.at(-1).p===li.at(-1).path){$('play').disabled=false;show(cur);return}
   const last=await arsoFrame(li.at(-1));if(id!==run)return;if(frames.length<2){const old=frames;frames=[last];show(0);hide(old.filter(f=>f!==last))}
   const all=(await Promise.all(li.map(f=>arsoFrame(f).catch(()=>null)))).filter(Boolean);if(id!==run)return;
   const old=frames;frames=all;show(frames.length-1);hide(old.filter(f=>!all.includes(f)));if(!hail){store.arso=all;if(!store.svet.length||Date.now()-store.svet.at(-1).t>10*6e4)worldFrames().then(w=>{const o=store.svet;store.svet=w;hide(o.filter(f=>!w.includes(f)));if(mode==='arso'&&lay==='rain'&&!fcOn&&!playing)show(cur)}).catch(()=>{})}evict(li,hail);if(sel)trace()
  }else{const fr=await worldFrames();if(id!==run)return;const old=frames;frames=store.svet=fr;show(frames.length-1);const g=old.filter(f=>!fr.includes(f));if(g.length)setTimeout(()=>hide(g),400);preload()}
  $('play').disabled=frames.length<2;if(m==='arso'&&lay==='rain')window.Obvestila?.check(frames,ARSO,fullArso)
 }catch(e){if(id===run){$('ago').textContent='ni podatkov';toast('Radarske slike trenutno ne morem naložiti. Poskusim znova čez nekaj minut.')}}}
const legend=()=>{const h=lay==='hail',c=h?HAIL.map(s=>`rgb(${s.slice(1)})`):fcOn?FCOL.map(c=>`rgb(${c.slice(1)})`):SCALE.map(s=>`rgb(${s.slice(1)})`),t=h?['zaznavna','srednja','velika verjetnost toče']:fcOn?['0,1 mm','1 mm','4 mm','12 mm na uro']:['šibko','zmerno','močno','neurje'];$('lg').innerHTML=c.map(c=>`<b style="background:${c}"></b>`).join('');$('lgt').innerHTML=t.map(x=>`<span>${x}</span>`).join('');
 $('leg').hidden=lay==='temp'||lay==='wind';$('pl').hidden=lay==='snow'||lay==='ura';$('up').hidden=lay!=='ura';$('view').hidden=mode!=='arso'||lay!=='rain';document.querySelectorAll('[data-lay]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.lay===lay))};
// Sloji: dež, toča, temperatura, veter, sneg (razen dežja vsi po podatkih ARSO, za Slovenijo)
let lay='rain',pend='',SNOW=null;
async function setLay(l){if(l!=='rain'&&l!=='ura'&&mode!=='arso'){pend=l;fit(SI);return}const was=lay;if(l===was)return;if(was==='ura')Ure.hide();setPlay(0);run++;if(fcOn)fcOff();hide(every());shown=[];frames=l==='rain'?store[mode]:[];cur=Math.max(0,frames.length-1);mask=pix=null;lay=l;pokr.sync();$('play').disabled=true;$('tm').textContent='--:--';$('ago').textContent='nalagam';legend();
 if(l==='ura'){try{await Ure.load()}catch{toast('Časovnih pasov trenutno ne morem naložiti.');return setLay('rain')}if(lay!=='ura')return;Ure.show(map,draw);if(map.getZoom()>4.5)map.setView(map.getCenter(),3);pins();return}
 if(l==='temp'||l==='wind')return fcStart();
 if(l==='snow'){try{SNOW??=(await getJ(API+'/api/1.0/snow_geojson/')).features.map(f=>{const t=f.properties.days[0]?.timeline[0]||{},q=f.properties.title,a=ARSO.find(x=>x.q===q);return{n:a?.n||q,a,lat:f.geometry.coordinates[1],lng:f.geometry.coordinates[0],cm:num(t.snow),nw:num(t.snowNew_val),at:t.valid,z:0}}).filter(p=>p.cm!=null).sort((a,b)=>b.cm-a.cm);if(SNOW[0]?.at)toast(`Višina snežne odeje, meritev ob ${hm(new Date(SNOW[0].at),LJ)}.`)}catch{toast('Podatkov o snegu trenutno ne morem naložiti.');SNOW=null;return setLay('rain')}pins();return}
 loadRadar();pins()}
function setMode(m){if(m===mode)return;if(lay==='ura'){mode=m;$('mSI').setAttribute('aria-pressed',m==='arso');$('mW').setAttribute('aria-pressed',m!=='arso');if(pend&&m==='arso'){const p=pend;pend='';setLay(p)}return}setPlay(0);if(fcOn)fcOff();const old=lay==='rain'?frames:(hide(frames),[]);mode=m;run++;
 $('mSI').setAttribute('aria-pressed',m==='arso');$('mW').setAttribute('aria-pressed',m!=='arso');
 if(m!=='arso')lay='rain';legend();hold=[...(hold||[]),...(old.length?shown:[])];frames=store[m];
 if(frames.length){$('play').disabled=frames.length<2;show(frames.length-1);if(m==='arso'&&sel)trace()}else{$('play').disabled=true;$('tm').textContent='--:--';$('ago').textContent='nalagam'}
 loadRadar();if(m==='arso'&&pend){const p=pend;pend='';setLay(p)}}
const pick=()=>{const c=map.getCenter();setMode(map.getZoom()>=(mode==='arso'?6.5:7)&&c.lat>44.9&&c.lat<47.2&&c.lng>12.5&&c.lng<17?'arso':'svet')};
$('mSI').onclick=()=>{shutCard();fit(SI)};$('mW').onclick=()=>{shutCard();const c=map.getCenter();map.setView(c,Math.min(4,map.getZoom()))};
setInterval(()=>{if((!document.hidden||window.Obvestila?.on())&&!playing&&!fcOn&&cur>=frames.length-1){loadRadar();pins()}},3e5);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!playing&&!fcOn&&(!frames.length||Date.now()-frames.at(-1).t>6e5))loadRadar()});

// --- napoved padavin po urah (ARSO, Slovenija)
const FCOL=[[.1,176,222,255],[.5,92,184,255],[1,10,110,254],[2,0,190,140],[4,150,235,40],[7,255,214,0],[12,255,110,0],[20,214,0,30]];
let fcOn=false,fcH=[],fcS=[],fcL=null;const full=new Map;
const FCP=[];for(const p of ARSO)if((p.c==='SI'||p.z>4)&&p.z>1&&p.lat>45.1&&p.lat<47.1&&p.lng>13&&p.lng<16.9&&FCP.every(q=>km(p,q)>19))FCP.push(p);
const fullArso=async p=>{const c=full.get(p.n);if(c&&Date.now()-c.at<12e5)return c.v;const v=await detArso(p);full.set(p.n,{at:Date.now(),v});return v};
const col=m=>{if(m<.07)return null;let i=0;while(i<FCOL.length-2&&m>FCOL[i+1][0])i++;const a=FCOL[i],b=FCOL[i+1],t=Math.max(0,Math.min(1,(m-a[0])/(b[0]-a[0])));return[1,2,3].map(k=>a[k]+(b[k]-a[k])*t)};
async function fcStart(){setPlay(0);run++;fcOn=true;$('vR').setAttribute('aria-pressed',false);$('vN').setAttribute('aria-pressed',true);hide(every());shown=[];legend();pokr.sync();mask=null;
 $('play').disabled=true;$('tm').textContent='--:--';fcS=[];fcH=[];let n=0;const q=[...FCP],me=run;
 const w=async()=>{while(q.length&&fcOn&&me===run){const p=q.shift();try{const v=await fullArso(p);fcS.push({p,h:new Map(v.hs.map(h=>[+h.d,h]))})}catch{}n++;if(fcOn&&me===run)$('ago').textContent=`nalagam ${n}/${FCP.length}`}};
 await Promise.all(Array.from({length:6},w));if(!fcOn||me!==run)return;
 const c={};fcS.forEach(s=>s.h.forEach((h,k)=>{if(h.sp===1&&k>Date.now()-36e5)c[k]=(c[k]||0)+1}));fcH=Object.keys(c).map(Number).filter(k=>c[k]>fcS.length*.6).sort((a,b)=>a-b);
 if(!fcH.length){toast('Napovedi ARSO trenutno ne morem naložiti.');return fcStop()}
 $('play').disabled=false;show(0);pins()}
function fcOff(){fcOn=false;if(fcL)fcL.remove();fcL=null;$('vR').setAttribute('aria-pressed',true);$('vN').setAttribute('aria-pressed',false)}
function fcStop(){lay='rain';setPlay(0);fcOff();legend();frames=store.arso;if(frames.length){$('play').disabled=frames.length<2;show(frames.length-1)}else{$('play').disabled=true;$('ago').textContent='nalagam'}loadRadar();pins()}
$('vN').onclick=()=>{if(!fcOn)fcStart()};$('vR').onclick=()=>{if(fcOn)fcStop()};
const FB=[[44.6,12.3],[47.5,17.5]];
function showFc(i){if(!fcH.length)return;cur=(i+fcH.length)%fcH.length;const t=fcH[cur],W=190,H=150,c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d'),o=x.createImageData(W,H),st=fcS.map(s=>({p:s.p,m:s.h.get(t)?.mm})).filter(s=>s.m!=null);
 if(lay!=='rain'){if(fcL)fcL.remove();fcL=null}else{
 const my=a=>Math.log(Math.tan(Math.PI/4+a*Math.PI/360)),A=my(FB[1][0]),B=my(FB[0][0]);
 for(let y=0;y<H;y++){const lat=(2*Math.atan(Math.exp(A+(B-A)*(y+.5)/H))-Math.PI/2)*180/Math.PI,cl=Math.cos(lat*Math.PI/180)*111.2;for(let X=0;X<W;X++){const lng=FB[0][1]+(FB[1][1]-FB[0][1])*(X+.5)/W;let a=0,b=0,mn=1e9;
  for(const s of st){const d=((s.p.lng-lng)*cl)**2+((s.p.lat-lat)*111.2)**2+9;if(d<mn)mn=d;const w=1/(d*d);a+=w*s.m;b+=w}
  const m=a/b,k=col(m);if(!k)continue;const j=(y*W+X)*4,f=Math.max(0,Math.min(1,(38-Math.sqrt(mn))/12));o.data[j]=k[0];o.data[j+1]=k[1];o.data[j+2]=k[2];o.data[j+3]=255*f*Math.min(1,(m-.05)/.12)}}
 x.putImageData(o,0,0);const u=c.toDataURL();if(fcL)fcL.setUrl(u);else fcL=L.imageOverlay(u,FB,{opacity:set.op/100,attribution:'Napoved: ARSO'}).addTo(map)}
 $('sl').max=fcH.length-1;$('sl').value=cur;const d=new Date(t);$('tm').textContent=hm(d,LJ);$('ago').textContent=dayName(d);draw()}
const dayKey=(d,tz)=>d.toLocaleDateString('sv',{timeZone:tz}),dayName=(d,tz=LJ)=>dayKey(d,tz)===dayKey(new Date,tz)?'danes':dayKey(d,tz)===dayKey(new Date(Date.now()+864e5),tz)?'jutri':d.toLocaleDateString('sl',{weekday:'long',timeZone:tz});
const val=p=>{if(lay==='snow')return p;if(lay==='ura')return{ura:p};if(!fcOn)return hit(p);const h=fcS.find(s=>s.p===p)?.h.get(fcH[cur]);return h&&{t:h.t,icon:h.icon,mm:h.mm,w:h.w,dr:h.dr}};

// --- vreme
const WMO={0:['clear','jasno'],1:['partCloudy','pretežno jasno'],2:['partCloudy','delno oblačno'],3:['overcast','oblačno'],45:['FG','megla'],48:['FG','megla z ivjem'],51:['overcast_lightDZ','rosenje'],53:['overcast_lightDZ','rosenje'],55:['overcast_lightRA','močno rosenje'],56:['overcast_lightFZRA','rosenje, ki zmrzuje'],57:['overcast_modFZRA','rosenje, ki zmrzuje'],61:['overcast_lightRA','rahel dež'],63:['overcast_modRA','dež'],65:['overcast_heavyRA','močan dež'],66:['overcast_lightFZRA','žled'],67:['overcast_modFZRA','žled'],71:['overcast_lightSN','rahlo sneženje'],73:['overcast_modSN','sneženje'],75:['overcast_heavySN','močno sneženje'],77:['overcast_lightSN','zrnat sneg'],80:['prevCloudy_lightSHRA','rahla ploha'],81:['prevCloudy_modSHRA','ploha'],82:['prevCloudy_heavySHRA','močna ploha'],85:['prevCloudy_lightSN','snežna ploha'],86:['prevCloudy_heavySN','močna snežna ploha'],95:['prevCloudy_modTSRA','nevihta'],96:['prevCloudy_heavyTSRA','nevihta s točo'],99:['overcast_heavyTSRA','močna nevihta s točo']};
const MET={clearsky:0,fair:1,partlycloudy:2,cloudy:3,fog:45,lightrain:61,rain:63,heavyrain:65,lightrainshowers:80,rainshowers:81,heavyrainshowers:82,lightsnow:71,snow:73,heavysnow:75,lightsnowshowers:85,snowshowers:85,heavysnowshowers:86};
const wmo=(c,d)=>{const w=WMO[c]||WMO[3];return{icon:w[0]+(d?'_day':'_night'),text:w[1]}};
const sym=s=>{const [b,d]=(s||'cloudy').split('_');if(/sleet/.test(b))return{icon:'overcast_modRASN'+(d==='night'?'_night':'_day'),text:'dež s snegom'};return wmo(/thunder/.test(b)?95:MET[b]??3,d!=='night')};
const kind=(i,t)=>/SN/.test(i)?/RA/.test(i)?'mix':'snow':/RA|DZ/.test(i)?'rain':null; // pojav, če je znan
const guess=t=>t==null?'rain':t<=0?'snow':t<=2?'mix':'rain'; // sicer po temperaturi
const cache=new Map,TTL=9e5,key=p=>p.st?'a'+p.st.n:p.arso?'a'+p.n:p.lat.toFixed(2)+','+p.lng.toFixed(2);
const hit=p=>{const c=cache.get(key(p));return c&&Date.now()-c.at<TTL?c.v:null},put=(p,v)=>cache.set(key(p),{at:Date.now(),v});
let omOff=0;const OM='https://api.open-meteo.com/v1/forecast?timeformat=unixtime&timezone=auto&';
const metJ=p=>getJ(`https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${p.lat.toFixed(2)}&lon=${L.Util.wrapNum(p.lng,[-180,180],true).toFixed(2)}`);
async function nowArso(p){const f=(await getJ(API+'/api/1.0/locations/?loc='+encodeURIComponent(p.q))).features,x=f.find(a=>a.properties.title===p.q),o=x?.properties.days[0]?.timeline[0];if(o)put(p,{t:num(o.t),icon:o.clouds_icon_wwsyn_icon})}
async function nowWorld(l){
 if(Date.now()>omOff)try{let d=await getJ(OM+`latitude=${l.map(p=>p.lat)}&longitude=${l.map(p=>p.lng)}&current=temperature_2m,weather_code,is_day`);d=[].concat(d);l.forEach((p,i)=>{const c=d[i]?.current;if(c)put(p,{t:c.temperature_2m,icon:wmo(c.weather_code,c.is_day).icon})});return}catch{omOff=Date.now()+3e5}
 await Promise.all(l.slice(0,14).map(async p=>{try{const s=(await metJ(p)).properties.timeseries[0].data;put(p,{t:s.instant.details.air_temperature,icon:sym(s.next_1_hours?.summary.symbol_code).icon})}catch{}}))}

// --- kraji na zemljevidu
const TC=[[-15,120,70,200],[-5,40,110,235],[0,60,175,240],[8,60,190,130],[16,235,200,40],[24,250,130,20],[34,215,20,30]],tcol=t=>{t=Math.max(-15,Math.min(34,t));let i=0;while(i<TC.length-2&&t>TC[i+1][0])i++;const a=TC[i],b=TC[i+1],q=(t-a[0])/(b[0]-a[0]);return`rgb(${[1,2,3].map(k=>Math.round(a[k]+(b[k]-a[k])*q))})`};
const DG={S:180,SV:225,V:270,JV:315,J:0,JZ:45,Z:90,SZ:135};
const face=v=>{if(v.ura)return Ure.face(v.ura);if(lay==='snow')return`<span class="num">${v.cm} cm</span>`;
 if(fcOn&&lay==='temp')return`<span class="num" style="background:${v.t==null?'#777':tcol(v.t)};color:${v.t>5&&v.t<27?'#0c1f47':'#fff'}">${deg(v.t)}</span>`;
 if(fcOn&&lay==='wind')return`<span class="num" style="${v.w>=30?'background:#c62828;color:#fff':v.w>=15?'background:#ffd21f;color:#0c1f47':''}">${v.dr in DG&&v.w?`<svg width="16" height="16" viewBox="0 0 16 16" style="transform:rotate(${DG[v.dr]}deg)"><path d="M8 1l5 13-5-3-5 3z" fill="currentColor"/></svg>`:''}&nbsp;${v.w??'–'} km/h</span>`;
 return`<span>${v.icon?`<img src="${ICO+esc(v.icon)}.svg" alt="">`:'&nbsp;'}${v.mm>=.1?mm(v.mm)+' mm':deg(v.t)}</span>`};
const PL_S=[...ARSO,...CITY.filter(c=>near(ARSO,c)[1]>28)],PL_W=[];{const u=new Set;for(const c of CITY){const[a,d]=near(ARSO,c),p=d<9?a:c;if(!u.has(p)){u.add(p);PL_W.push(p)}}}
const pg=L.layerGroup().addTo(map);let vis=[],pn=0;
function draw(){pg.clearLayers();for(const p of vis){const v=val(p);if(!v)continue;const s=sel&&!sel.pt&&key(sel)===key(p);
 L.marker([p.lat,p.lng+(p.off||0)],{title:p.n,alt:p.n,zIndexOffset:s?999:0,icon:L.divIcon({className:'pin'+(lay==='rain'&&kind(v.icon||'')?' wet':'')+(s?' sel':''),iconSize:null,html:`<div>${face(v)}<br>${esc(p.n)}</div>`})}).on('click',()=>p.cm!=null?(p.a?open(p.a):point(p,p.n)):open(p)).addTo(pg)}maskSoon()}
async function pins(){const id=++pn,b=map.getBounds(),s=map.getSize(),src=lay==='snow'?SNOW||[]:lay==='ura'?PL_W:fcOn?FCP:mode==='arso'?PL_S:PL_W,max=phone()?20:42,got=[],top=phone()?favs.length?150:112:20,bot=s.y-(phone()?Math.min($('dock').offsetHeight,s.y*.45)+34:20);
 Ure.mark(map,lay==='rain'&&mode!=='arso'&&!fcOn&&set.tz!==false,()=>phone()?map.getSize().y-Math.min($('dock').offsetHeight,map.getSize().y*.45)-18:map.getSize().y-24);const cx=map.getCenter().lng;const sp=sel&&!sel.pt&&src.find(p=>key(p)===key(sel));for(const p of sp?[sp,...src.filter(x=>x!==sp)]:src){const off=Math.round((cx-p.lng)/360)*360;if(!b.contains([p.lat,p.lng+off]))continue;const q=map.latLngToContainerPoint([p.lat,p.lng+off]);
  if(q.y<top||q.y>bot||q.x<34||q.x>s.x-34||!phone()&&q.x<430)continue;if(got.some(g=>Math.abs(g.q.x-q.x)<(fcOn||lay==='ura'?98:80)&&Math.abs(g.q.y-q.y)<52))continue;p.off=off;got.push({p,q});if(got.length>=max)break}
 vis=got.map(g=>g.p);if(fcOn||lay==='snow'||lay==='ura'||!vis.length||vis.some(p=>hit(p))||!pg.getLayers().length)draw();dots();if(fcOn||lay==='snow'||lay==='ura')return;const need=vis.filter(p=>!hit(p));if(!need.length)return;
 let q=0;const soon=()=>{if(!q&&id===pn)q=setTimeout(()=>{q=0;if(id===pn)draw()},250)},nw=need.filter(p=>!p.arso);await Promise.all([...need.filter(p=>p.arso).map(p=>nowArso(p).catch(()=>{}).then(soon)),nw.length&&nowWorld(nw).then(soon)]);if(id===pn)draw()}
// Manjši kraji iz podloge: pika ima barvo radarja na tem mestu, dotik odpre vreme.
const dg=L.layerGroup().addTo(map),KO={city:0,town:1,village:2,suburb:3,hamlet:4};let dl=[];
const allPl=()=>{if(!gl)return[];try{return gl.querySourceFeatures('openmaptiles',{sourceLayer:'place'}).filter(f=>f.properties.class in KO&&f.geometry.type==='Point').map(f=>{const o=f.properties;return{n:o['name:sl']||o['name:latin']||o.name,k:KO[o.class],r:+o.rank||99,lng:f.geometry.coordinates[0],lat:f.geometry.coordinates[1]}}).filter(p=>p.n)}catch{return[]}};
function dots(){dg.clearLayers();dl=[];const z=map.getZoom();if(z<6||!gl)return;const s=map.getSize(),b=map.getBounds(),top=phone()?135:20,bot=s.y-($('dock').offsetHeight&&phone()?Math.min($('dock').offsetHeight,s.y*.4):10),box=vis.map(p=>{const q=map.latLngToContainerPoint([p.lat,p.lng+(p.off||0)]),w=Math.max(38,p.n.length*3.6);return[q.x-w,q.y-22,q.x+w,q.y+26]}),seen=new Set(vis.map(p=>p.n)),max=phone()?34:90,kmax=z<6.5?0:z<8.5?1:z<10?2:4;
 for(const p of allPl().sort((a,b)=>a.k-b.k||a.r-b.r)){if(p.k>kmax||seen.has(p.n))continue;const off=Math.round((map.getCenter().lng-p.lng)/360)*360;if(!b.contains([p.lat,p.lng+off]))continue;const q=map.latLngToContainerPoint([p.lat,p.lng+off]),w=p.n.length*6.6+12;
  if(q.y<top||q.y>bot||q.x<10||q.x+w>s.x||!phone()&&q.x<415)continue;const c=[q.x-9,q.y-10,q.x+w,q.y+10];if(box.some(o=>c[0]<o[2]&&c[2]>o[0]&&c[1]<o[3]&&c[3]>o[1]))continue;box.push(c);seen.add(p.n);
  const m=L.marker([p.lat,p.lng+off],{title:p.n,alt:p.n,zIndexOffset:-500,icon:L.divIcon({className:'dot',iconSize:null,html:`<i></i><span>${esc(p.n)}</span>`})}).on('click',()=>point({lat:p.lat,lng:p.lng},p.n)).addTo(dg);const e=m.getElement();e.style.marginTop='-6px';dl.push({e:e.firstChild,q});if(dl.length>=max)break}
 tint()}
function tint(){for(const d of dl){const c=pix&&pix(d.q.x,d.q.y);d.e.style.background=c||'#fff'}}
let mt;map.on('moveend',()=>{clearTimeout(mt);mt=setTimeout(()=>{pick();if(!playing&&!fcOn&&lay==='rain'&&frames.length)show(cur);mt=setTimeout(pins,130)},90)});
map.on('movestart zoomstart',()=>{mask=null;pix=null;if(!playing)for(const f of store.svet)if(f.l&&!shown.includes(f))map.removeLayer(f.l)});

// --- podrobnosti kraja
let sy=0,sel=null,warn=null,on=0,mask=null,pix=null,spot=null;getJ(API+'/api/1.0/nonlocation/?lang=sl').then(d=>{warn=d.warning_si?.locations?.[0]?.text?.para}).catch(()=>{});
async function detArso(p){const d=await getJ(API+'/api/1.0/location/?lang=sl&location='+encodeURIComponent((p.st||p).q)),tl=k=>(d[k]?.features?.[0]?.properties.days||[]).flatMap(x=>x.timeline);
 const o=tl('observation')[0]||{},one=tl('forecast1h'),end=one.length?+new Date(one.at(-1).valid):0;
 const hs=[...one,...tl('forecast3h').filter(h=>+new Date(h.valid)>end)].map(h=>({sp:(+h.interval||60)/60,d:new Date(h.valid),t:num(h.t),icon:h.clouds_icon_wwsyn_icon,mm:num(h.tp_acc,1),w:num(h.ff_val),g:num(h.ffmax_val),dr:h.dd_shortText}));
 return{tz:LJ,t:num(o.t)??hs[0]?.t,icon:o.clouds_icon_wwsyn_icon||hs[0]?.icon,text:o.clouds_shortText_wwsyn_shortText||'',wind:num(o.ff_val),dir:o.dd_shortText,gust:num(o.ffmax_val),rh:num(o.rh),p:num(o.msl),at:o.valid&&new Date(o.valid),hs,cam:(o.webcam||[]).map(c=>c.image).filter(Boolean),
  days:tl('forecast24h').map(x=>({d:new Date(x.valid),icon:x.clouds_icon_wwsyn_icon,hi:num(x.txsyn),lo:num(x.tnsyn),mm:num(x.tp_24h_acc,1)})),src:'Meritve in napoved: <a href="https://vreme.arso.gov.si" target="_blank" rel="noopener">Agencija RS za okolje (ARSO)</a>'}}
const DIR=['S','SV','V','JV','J','JZ','Z','SZ'],dir=a=>DIR[Math.round(a/45)%8];
async function detWorld(p){
 if(Date.now()>omOff)try{const d=await getJ(OM+`latitude=${p.lat}&longitude=${L.Util.wrapNum(p.lng,[-180,180],true)}&forecast_days=8&current=temperature_2m,weather_code,is_day,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl&hourly=temperature_2m,weather_code,is_day,precipitation&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum`),c=d.current,h=d.hourly,y=d.daily;
  return{tz:d.timezone,t:c.temperature_2m,...wmo(c.weather_code,c.is_day),wind:num(c.wind_speed_10m),dir:dir(c.wind_direction_10m),gust:num(c.wind_gusts_10m),rh:num(c.relative_humidity_2m),p:num(c.pressure_msl),at:new Date(c.time*1e3),
   hs:h.time.map((t,i)=>({d:new Date(t*1e3),t:h.temperature_2m[i],icon:wmo(h.weather_code[i],h.is_day[i]).icon,mm:h.precipitation[i]})).filter(x=>+x.d>Date.now()-18e5).slice(0,30),
   days:y.time.map((t,i)=>({d:new Date(t*1e3+432e5),icon:wmo(y.weather_code[i],1).icon,hi:y.temperature_2m_max[i],lo:y.temperature_2m_min[i],mm:y.precipitation_sum[i]})),src:'Vreme (model): <a href="https://open-meteo.com" target="_blank" rel="noopener">Open-Meteo</a>'}}catch{omOff=Date.now()+3e5}
 await Ure.load().catch(()=>{});const ptz=Ure.zone(p);
 const s=(await metJ(p)).properties.timeseries,a=s[0].data,i=a.instant.details,by={};
 for(const x of s){const d=new Date(x.time),k=dayKey(d,ptz),g=by[k]??={d,ts:[],mm:0};g.ts.push(x.data.instant.details.air_temperature);const n=x.data.next_1_hours||x.data.next_6_hours;g.mm+=n?.details.precipitation_amount||0;if(d.getHours()<=13&&n)g.icon=sym(n.summary.symbol_code.replace('night','day')).icon}
 return{tz:ptz,t:i.air_temperature,...sym(a.next_1_hours?.summary.symbol_code),wind:num(i.wind_speed*3.6),dir:dir(i.wind_from_direction),rh:num(i.relative_humidity),p:num(i.air_pressure_at_sea_level),at:new Date(s[0].time),
  hs:s.filter(x=>x.data.next_1_hours).slice(0,30).map(x=>({d:new Date(x.time),t:x.data.instant.details.air_temperature,icon:sym(x.data.next_1_hours.summary.symbol_code).icon,mm:x.data.next_1_hours.details.precipitation_amount})),
  days:Object.values(by).slice(0,8).map(g=>({d:g.d,icon:g.icon||'overcast_day',hi:Math.max(...g.ts),lo:Math.min(...g.ts),mm:g.mm})),src:'Vreme (model): <a href="https://www.met.no" target="_blank" rel="noopener">MET Norway</a>'}}
const sc=()=>document.querySelector('#place .more')||$('place'); // drsi samo vsebina, ime kraja stoji nad njo
const shutCard=()=>{on++;if(spot)spot.remove();spot=null;sel=null;cardKind=null;$('place').hidden=true;$('place').innerHTML=''};
const crd=p=>{const f=(v,a,b)=>Math.abs(v).toFixed(3).replace('.',',')+'° '+(v<0?b:a);return f(p.lat,'S','J')+', '+f(L.Util.wrapNum(p.lng,[-180,180],true),'V','Z')};
const ens=async p=>{const k='e'+p.lat.toFixed(2)+','+p.lng.toFixed(2),c=cache.get(k);if(c&&Date.now()-c.at<36e5)return c.v;const h=(await getJ(`https://ensemble-api.open-meteo.com/v1/ensemble?latitude=${p.lat.toFixed(3)}&longitude=${L.Util.wrapNum(p.lng,[-180,180],true).toFixed(3)}&hourly=precipitation&models=icon_seamless&forecast_days=3&timeformat=unixtime`)).hourly,ms=Object.keys(h).filter(x=>x!=='time').map(x=>h[x]);
 const ix=new Map(h.time.map((t,i)=>[t*1e3,i])),v={n:ms.length,sums:(t,sp)=>{const i=ix.get(t);if(i==null||ms[0][i]==null)return null;return ms.map(m=>{let a=0;for(let j=Math.max(0,i-sp+1);j<=i;j++)a+=m[j]||0;return a}).sort((a,b)=>a-b)}};cache.set(k,{at:Date.now(),v});return v};
const cap=s=>s[0].toUpperCase()+s.slice(1);
const wet=h=>h.mm>=.1,hoursOf=v=>v.hs.filter(h=>+h.d>Date.now()-18e5);
// Glavni stavek kartice in kratek nasvet
function lead(v){const one=hoursOf(v).filter(h=>(h.sp||1)===1);if(!one.length)return'';const at=d=>`${dayName(d,v.tz)==='danes'?'':dayName(d,v.tz)+' '}ob ${hm(d,v.tz)}`,nk=kind(v.icon||''),nx=one.slice(0,12),i=one.findIndex(wet);let t,W={rain:['Dežuje','Dež'],snow:['Sneži','Sneg'],mix:['Pada dež s snegom','Dež s snegom']};
 if(nk||i===0){const j=one.findIndex((h,k)=>!wet(h)&&(!one[k+1]||!wet(one[k+1])));t=(nk?W[nk][0]:'Možne so padavine')+(j===0?', a naj bi kmalu ponehalo.':j<0?' in naj bi še ves dan.':`, ponehalo naj bi ${at(one[j].d)}.`)}
 else if(i<0)t=`Suho, vsaj do ${hm(one.at(-1).d,v.tz)}${dayName(one.at(-1).d,v.tz)==='danes'?'':' '+dayName(one.at(-1).d,v.tz)}.`;
 else t=`${W[kind(one[i].icon||'')||'rain'][1]} naj bi se začel ${at(one[i].d)}.`;
 const w=nx.filter(wet),lo=Math.min(...nx.map(h=>h.t??99)),hi=Math.max(...nx.map(h=>h.t??-99)),gu=Math.max(0,v.gust||0,...nx.map(h=>h.g||0)),sn=w.some(h=>/SN/.test(h.icon||''))||nk==='snow'||nk==='mix';
 const ad=(w.length||nk)&&sn?'Obuj se za sneg in vozi previdno.':(w.length||nk)&&lo<=0?'Vzemi dežnik in pazi na poledico.':w.length||nk?'Vzemi dežnik.':gu>=50?'Dežnika ne potrebuješ, pazi pa na močan veter.':hi>=30?'Vroče bo, pij dovolj vode.':lo<=-5?'Mrzlo bo, obleci se toplo.':hi>=15?'Lepo za sprehod.':'Dežnika ne potrebuješ.';
 return`${t} <b>${ad}</b>`}
function hourly(v,en){const hs=hoursOf(v).slice(0,40).map(h=>{const sp=h.sp||1,a=en?.sums(+h.d,sp);return{...h,sp,a,pr:a&&a.filter(x=>x>=.1*sp).length/a.length}});
 const mx=Math.max(2,...hs.map(h=>Math.max((h.mm||0)/h.sp,h.a?h.a[Math.floor(h.a.length*.9)]/h.sp:0)));let pd='';
 return`<div class="hrs">${hs.map(h=>{const dk=dayKey(h.d,v.tz),nw=pd&&dk!==pd;pd=dk;const lo=h.a?h.a[Math.floor(h.a.length*.1)]/h.sp:0,hi=h.a?h.a[Math.floor(h.a.length*.9)]/h.sp:0;
  return`<div class="${nw?'new':''}">${nw?`<b style="font-size:14px">${esc(dayName(h.d,v.tz).slice(0,5))}</b>`:hm(h.d,v.tz)}<img src="${ICO+esc(h.icon)}.svg" alt="" loading="lazy"><b>${deg(h.t)}</b><div class="bar">${wet(h)?`<i class="${kind(h.icon||'')==='snow'?'s':''}" style="height:${Math.max(4,h.mm/h.sp/mx*100)}%"></i>`:''}${hi>=.1?`<u style="bottom:${lo/mx*100}%;height:${Math.max(3,(hi-lo)/mx*100)}%"></u>`:''}</div><em class="${wet(h)?'w':''}">${h.mm==null?'':mm(h.mm)}</em><s>${h.pr==null?'':Math.round(h.pr*100)+' %'}</s>${h.sp>1?`<s>${h.sp} h</s>`:''}</div>`}).join('')}</div><p class="key">Stolpec: padavine v mm.${en?' Črta: možen razpon. %: verjetnost padavin.':''}</p>`}
function sure(v,en){const one=hoursOf(v).filter(h=>(h.sp||1)===1).slice(0,24),sum=one.reduce((a,h)=>a+(h.mm||0),0),k=one.map(h=>({w:wet(h),a:en?.sums(+h.d,1)})).filter(h=>h.a);let t=`Napovedane padavine v ${one.length} urah: <b>${mm(sum)} mm</b>.`;
 if(k.length>5){const q=Math.round(k.reduce((a,h)=>{const p=h.a.filter(x=>x>=.1).length/h.a.length;return a+(h.w?1-p:p)},0)/k.length*100);t+=` Možnost, da bo drugače: <b>${q<15?'majhna':q<32?'srednja':'velika'}</b> (v povprečju ${q} % od ${en.n} izračunov modela kaže drugače).`}return t}
// Prihod ali konec padavin iz gibanja radarja
function arrive(){const e=$('nc');if(!e||!sel)return;e.hidden=true;if(mode!=='arso'){const p=sel;pokr.at(p).then(k=>{if(k===false&&sel===p&&mode!=='arso'&&$('nc')){const n=$('nc');n.className='nc';n.innerHTML='<b>Za ta kraj ni radarskih podatkov.</b><small>Velja napoved modela, prikazana spodaj.</small>';n.hidden=false}});return}if(mode!=='arso'||lay!=='rain'||frames.length<7||frames.some(f=>!f.k))return;const g=Gibanje.forecast(frames,sel);if(!g)return;const w={rain:'Dež',snow:'Sneg',mix:'Dež s snegom'}[kind(hit(sel)?.icon||'')||guess(hit(sel)?.t)];
 let t='';if(!g.wet&&g.start!=null)t=`${w} pride ${g.start<=5?'v nekaj minutah':`čez približno ${g.start} min`}${g.dir?', '+g.dir:''}.`;else if(g.wet&&g.end!=null)t=`Padavine naj bi ponehale čez približno ${Math.max(5,g.end)} min.`;else if(g.wet)t='V naslednji uri padavine verjetno ne bodo ponehale.';else t='V naslednji uri radar ne kaže padavin.';
 e.className='nc'+(!g.wet&&g.start!=null?' go':'');e.innerHTML=`<b>${t}</b><small>Ocena iz gibanja radarske slike</small>`;e.hidden=false}
// Kamere
const DW={n:'proti severu',ne:'proti severovzhodu',e:'proti vzhodu',se:'proti jugovzhodu',s:'proti jugu',sw:'proti jugozahodu',w:'proti zahodu',nw:'proti severozahodu'};
const cams=(p,v,ks)=>v.cam?.length?`<h2>Kamere v živo${ks?`: ${esc(ks.n)}, ${Math.max(1,Math.round(km(p,ks)))} km`:p.st?': '+esc(p.st.n):''}</h2><div class="cams">${v.cam.map(c=>{const u='https://meteo.arso.gov.si/uploads/probase/www/observ/webcam/'+encodeURI(c),d=DW[(c.match(/_([a-z]{1,2})\.jpg$/)||[])[1]]||'';return`<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt="Kamera ${esc((ks||p.st||p).n)} ${d}" loading="lazy"><span>${d}</span></a>`}).join('')}</div>`:`<h2>Kamere v bližini</h2><div id="wc"><button class="btn" id="wcb">Poišči kamere</button></div>`;
async function findCams(p){const e=$('wc');e.innerHTML='<p class="key">Iščem kamere v krogu 30 km …</p>';const ln=L.Util.wrapNum(p.lng,[-180,180],true),q=`[out:json][timeout:12];nwr["contact:webcam"](around:30000,${p.lat.toFixed(4)},${ln.toFixed(4)});out center tags 40;`;let l=[];
 for(const h of['https://overpass-api.de','https://overpass.kumi.systems'])try{l=(await getJ(h+'/api/interpreter?data='+encodeURIComponent(q),14000)).elements;break}catch{}
 if(sel!==p||!$('wc'))return;const x=l.map(o=>({n:o.tags.name||'Kamera',u:o.tags['contact:webcam'],d:km(p,{lat:o.lat??o.center?.lat,lng:o.lon??o.center?.lon})})).filter(o=>/^https?:\/\//.test(o.u)&&o.d<40).sort((a,b)=>a.d-b.d).slice(0,8);
 $('wc').innerHTML=(x.length?`<ul class="wl">${x.map(o=>`<li><a href="${esc(o.u)}" target="_blank" rel="noopener">${esc(o.n)}</a> <small>${Math.round(o.d)} km</small></li>`).join('')}</ul>`:'<p class="key">V odprtih podatkih tu ni vpisanih kamer.</p>')+`<a class="btn" href="https://www.windy.com/-Webcams/webcams?${p.lat.toFixed(3)},${ln.toFixed(3)},9" target="_blank" rel="noopener">Kamere na zemljevidu Windy</a>`}
// Priljubljeni kraji
let favs=mem('fav')||[];const isFav=p=>favs.findIndex(f=>km(f,p)<.3);
function drawFav(){$('fav').hidden=!favs.length;document.body.classList.toggle('hf',!!favs.length);$('fav').innerHTML=favs.map((f,i)=>`<button data-i="${i}">${esc(f.n)}</button>`).join('')}
$('fav').onclick=e=>{const b=e.target.closest('button');if(!b)return;const f=favs[b.dataset.i],a=f.q&&ARSO.find(x=>x.q===f.q);map.setView([f.lat,f.lng],Math.max(8.5,Math.min(10,map.getZoom())));a?open(a):point(f,f.n)};
drawFav();
function trace(){arrive();const e=$('tr');if(!e)return;const v=mode==='arso'&&lay==='rain'?frames.map(f=>at(f,sel)):[];e.hidden=v.length<3||v[0]<0;if(e.hidden)return;
 const wet=v.at(-1),w=!wet?'trenutno brez padavin':wet<5?'trenutno šibke padavine':wet<9?'trenutno zmerne padavine':'trenutno močne padavine';
 e.innerHTML=`<h2>Radar v tem kraju: ${w}</h2><div class="trace">${v.map(k=>`<i style="height:${k?8+k*6:0}%;${k?`background:rgb(${SCALE[k-1].slice(1)})`:''}"></i>`).join('')}</div><div class="ends"><span>${hm(frames[0].t)}</span><span>${hm(frames.at(-1).t)}</span></div>`}
const head=(p,v)=>`<div class="hw"><button class="now" id="hd" aria-expanded="${!$('dock').classList.contains('shut')}"><canvas id="fc"></canvas><i class="chev"></i><div><h1>${esc(p.n)}</h1><p>${v?esc(v.text||'')+(v.at?`${v.text?', ':''}ob ${hm(v.at,v.tz)}`:''):'Nalagam vreme …'}</p>${p.pt&&p.n!==crd(p)?`<p class="crd">${crd(p)}</p>`:''}</div><div class="big">${v?`${v.icon?`<img src="${ICO+esc(v.icon)}.svg" alt="">`:''}${deg(v.t)}`:''}</div></button><button class="star" id="st" aria-label="Priljubljen kraj" aria-pressed="${isFav(p)>=0}"><svg width="26" height="26" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 3l2.700 5.800 6.300.7-4.700 4.300 1.300 6.200L12 16.900 6.400 20l1.300-6.200L3 9.500l6.300-.7z"/></svg></button></div>`;
async function open(p,big){const id=++on;if(!sel||key(sel)!==key(p))sy=0;sel=p;const el=$('place');el.hidden=false;$('dock').classList.toggle('shut',phone()&&!big);el.innerHTML=head(p);if(spot)spot.remove();spot=p.pt?L.marker([p.lat,p.lng],{interactive:false,icon:L.divIcon({className:'spot',iconSize:[22,22]})}).addTo(map):null;draw();bind();if(!p.pt)pins();
 try{const v=await(p.arso||p.st?fullArso(p.st||p):detWorld(p));if(id!==on)return;
  const now=Date.now(),lo=Math.min(...v.days.map(d=>d.lo)),hi=Math.max(...v.days.map(d=>d.hi)),sp=hi-lo||1,ds=v.days.filter(d=>d.hi!=null&&d.lo!=null).slice(0,8);
  const f=[v.wind!=null&&`<span>Veter <b>${v.wind} km/h ${esc(v.dir||'')}</b></span>`,v.gust&&`<span>Sunki <b>${v.gust} km/h</b></span>`,v.rh!=null&&`<span>Vlaga <b>${v.rh} %</b></span>`,v.p!=null&&`<span>Tlak <b>${v.p} hPa</b></span>`].filter(Boolean).join('');
  el.innerHTML=head(p,v)+`<div class="more">${p.pt&&p.n!==crd(p)?`<p class="key crd2">${crd(p)}</p>`:''}${(x=>x?`<p class="tzl">${x}</p>`:'')(Ure.line(v.tz,lay==='ura'))}<p class="lead">${lead(v)}</p><p class="nc" id="nc" hidden></p>${(p.st||p).arso&&(p.st||p).c==='SI'&&warn?.length?`<details class="warn"><summary>Opozorilo ARSO za Slovenijo</summary>${warn.map(x=>`<p>${esc(x)}</p>`).join('')}</details>`:''}
  <button class="btn" id="nb">Obveščaj me o vremenu tukaj</button>
  <h2>Po urah</h2><div id="hr">${hourly(v,null)}</div>
  <h2>Po dnevih</h2>${ds.map((d,i)=>`<div class="day"><b>${i?esc(d.d.toLocaleDateString('sl',{weekday:'short',day:'numeric',month:'numeric',timeZone:v.tz})):'danes'}</b><img src="${ICO+esc(d.icon)}.svg" alt="" loading="lazy"><span>${deg(d.lo)}</span><u><i style="left:${(d.lo-lo)/sp*100}%;right:${(hi-d.hi)/sp*100}%"></i></u><b>${deg(d.hi)}</b><span class="${d.mm>=.1?'w':''}">${d.mm==null?'':mm(d.mm)+' mm'}</span></div>`).join('')}
  <div id="km">${cams(p,v)}</div>
  <details class="det"><summary>Več podrobnosti</summary><div class="facts">${f}</div><p class="sure" id="su">${sure(v,null)}</p><div id="tr" hidden></div><p class="src">${p.st?`Podatki s postaje oziroma kraja ${esc(p.st.n)}, ${Math.max(1,Math.round(km(p,p.st)))} km stran.<br>`:''}${v.src}<br>Verjetnost in razpon: model ICON-EPS prek Open-Meteo${p.arso||p.st?' (ARSO ju ne objavlja)':''}</p></details></div>`;
  $('nb').onclick=()=>window.Obvestila?.ask(p,p.st||(p.arso?p:null));if($('wcb')){$('wcb').onclick=()=>findCams(p);const [ks,kd]=near(ARSO.filter(a=>a.kam),p);if(kd<30)fullArso(ks).then(q=>{if(id===on&&q.cam?.length)$('km').innerHTML=cams(p,q,ks)}).catch(()=>{})}
  ens(p).then(en=>{if(id!==on||!$('hr'))return;const sc=$('hr').querySelector('.hrs').scrollLeft;$('hr').innerHTML=hourly(v,en);$('hr').querySelector('.hrs').scrollLeft=sc;$('su').innerHTML=sure(v,en)}).catch(()=>{});
  put(p,{t:v.t,icon:v.icon||''});cardKind=kind(v.icon||'');bind();trace();draw()
 }catch(e){if(id===on){el.innerHTML=head(p,{t:null,text:'Vremena trenutno ni mogoče naložiti. Tapni kraj znova.'});bind()}}}
function bind(){$('hd').onclick=()=>{const o=!$('dock').classList.contains('shut');if(o)sy=sc().scrollTop;const s=$('dock').classList.toggle('shut');if(!s){sc().scrollTop=sy;seen()}$('hd').setAttribute('aria-expanded',!s)};
 $('st').onclick=()=>{const p=sel,i=isFav(p);if(i>=0)favs.splice(i,1);else favs.push({n:p.n,lat:p.lat,lng:p.lng,...(p.arso?{q:p.q}:{})});mem('fav',favs);$('st').setAttribute('aria-pressed',i<0);drawFav();toast(i<0?`${p.n} je med priljubljenimi.`:`${p.n} ni več med priljubljenimi.`)}}
const rev=async p=>{const d=await getJ(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=sl&lat=${p.lat.toFixed(5)}&lon=${L.Util.wrapNum(p.lng,[-180,180],true).toFixed(5)}`),a=d.address;if(!a)return'';const n=a.hamlet||a.village||a.town||a.city||a.suburb||a.municipality||a.county||a.state||d.name;return[n,a.country_code==='si'?'':a.country].filter(Boolean).join(', ')};
// Ime točke: najprej najbližji kraj iz podloge, za oddaljene točke vprašamo še OpenStreetMap, sicer ostanejo koordinate.
function point(ll,name,big){const p={n:name,lat:ll.lat,lng:ll.lng,pt:1},[a,d]=near(ARSO,p);if(d<18)p.st=a;if(d<1.5&&(!name||name===a.n)||name&&name===a.n&&d<6)return open(a,big);
 if(name)return open(p,big);const [c,k]=near([...allPl(),...ARSO,...CITY],p);p.n=k<2.5?c.n:k<25?'Blizu kraja '+c.n:crd(p);open(p,big);
 if(k>=2.5)rev(p).then(n=>{if(!n||sel!==p)return;p.n=n;const h=$('hd')?.querySelector('h1');if(h)h.textContent=n}).catch(()=>{})}
map.on('click',e=>{$('hits').hidden=true;point(e.latlng)});

// --- iskanje
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase(),CC=[...new Set(CITY.map(c=>c.c))].map(c=>({c,n:ctry(c)}));
let qt,qn=0,res=[];
function goCountry(c){shutCard();if(c==='SI')return fit(SI);let l=CITY.filter(x=>x.c===c);const cut=(k)=>{const v=l.map(x=>x[k]).sort((a,b)=>a-b),n=v.length>20?Math.floor(v.length*.04):0;return[v[n],v[v.length-1-n]]},[s,n]=cut('lat'),[w,e]=cut('lng'),g=Math.max(.4,(n-s)*.12);fit([[s-g,w-g],[n+g,e+g]],{maxZoom:9})}
function go(r){clearTimeout(qt);qn++;$('hits').hidden=true;$('q').blur();$('q').value=r.n;if(r.k)return goCountry(r.c);map.setView([r.lat,r.lng],Math.max(map.getZoom(),8));r.arso?open(r):point(r,r.n)}
function list(){ $('hits').innerHTML=res.length?res.map((r,i)=>`<li><button data-i="${i}">${esc(r.n)}<small>${esc(r.k?'država':[r.a,ctry(r.c)].filter(Boolean).join(', '))}</small></button></li>`).join(''):'<li style="padding:10px 12px">Ni zadetkov.</li>';$('hits').hidden=false}
$('hits').onclick=e=>{const b=e.target.closest('button');if(b)go(res[b.dataset.i])};
$('q').oninput=()=>{clearTimeout(qt);const s=$('q').value.trim(),k=norm(s),id=++qn;if(k.length<2){$('hits').hidden=true;return}
 res=[...CC.filter(c=>norm(c.n).startsWith(k)).slice(0,3).map(c=>({...c,k:1})),...ARSO.filter(p=>norm(p.n).startsWith(k)||norm(p.q).startsWith(k)).slice(0,5),...CITY.filter(p=>p.c!=='SI'&&(norm(p.n).startsWith(k)||norm(p.o).startsWith(k))&&!ARSO.some(a=>a.n===p.n)).slice(0,5)];if(res.length)list();
 qt=setTimeout(async()=>{try{const d=await getJ(`https://geocoding-api.open-meteo.com/v1/search?count=8&language=sl&name=${encodeURIComponent(s)}`);if(id!==qn)return;
  for(const g of d.results||[]){if(/^PCL/.test(g.feature_code)||!/^PPL/.test(g.feature_code))continue;const p={n:g.name,c:g.country_code,a:g.admin1,lat:g.latitude,lng:g.longitude};if(!res.some(r=>!r.k&&km(r,p)<8))res.push(p)}}catch{}if(id===qn)list()},350)};
$('q').onkeydown=e=>{if(e.key==='Enter'&&res[0]&&!$('hits').hidden)go(res[0]);if(e.key==='Escape')$('hits').hidden=true};

// --- kartica kraja sledi prstu: povleci gor za več, dol za manj (telefon)
const seen=()=>{const n=(+mem('namig')||0)+1;if(n<9)mem('namig',n)};if(+mem('namig')>=2)$('dock').classList.add('nh');
{const dock=$('dock');let p0=null,g=null;const keep=()=>{sy=sc().scrollTop},back=()=>{sc().scrollTop=sy};
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const measure=()=>{const sh=dock.classList.contains('shut'),cur=dock.offsetHeight;if(!sh)keep();dock.style.height='';
  dock.classList.add('shut');const lo=dock.offsetHeight;dock.classList.remove('shut');const hi=dock.offsetHeight;dock.classList.toggle('shut',sh);return{lo,hi,cur,sh}};
 const finish=(open)=>{const was=!g.sh;cancelAnimationFrame(g.rf);dock.classList.remove('drag');dock.classList.add('anim');dock.style.height=(open?g.hi:g.lo)+'px';let done=0;
  const end=()=>{if(done++)return;dock.classList.remove('anim','drag');dock.style.height='';if(!open)keep();dock.classList.toggle('shut',!open);if(open){back();if(!was)seen()}$('hd')?.setAttribute('aria-expanded',open)};
  dock.addEventListener('transitionend',end,{once:true});setTimeout(end,320);g=null;p0=null};
 dock.addEventListener('touchstart',e=>{p0=null;if(g||dock.classList.contains('anim')||!phone()||e.touches.length!==1)return;const sh=!sel||dock.classList.contains('shut');
  const gr=e.target.closest('.hw')||e.target.closest('.player,.up');if(sh?gr:gr||sc().scrollTop<=0&&e.target.closest('#place'))p0={x:e.touches[0].clientX,y:e.touches[0].clientY,sh,gr,r:e.target.type==='range'?e.target:null,rv:e.target.value,pl:playing}},{passive:true,capture:true});
 dock.addEventListener('touchmove',e=>{if(!p0)return;const t=e.touches[0],dy=t.clientY-p0.y,dx=t.clientX-p0.x,now=performance.now();
  if(!g){if(Math.abs(dy)<8&&Math.abs(dx)<8)return;if(Math.abs(dx)>Math.abs(dy)||!p0.sh&&dy<0||!p0.gr&&!p0.sh&&sc().scrollTop>0){p0=null;return}
   const r=p0.r;if(r&&r.value!==p0.rv){r.value=p0.rv;r.oninput({target:r});if(p0.pl)setPlay(1)}
   if(!sel){const p=near(vis,map.getCenter())[0];p0=null;if(dy<0)p?open(p,true):point(map.getCenter());return}
   const m=measure();g={...m,y0:p0.y,h0:m.cur,v:0,ly:t.clientY,lt:now};dock.classList.remove('shut');dock.classList.add('drag');dock.style.height=m.cur+'px';back()}
  if(e.cancelable)e.preventDefault();e.stopPropagation();g.h=clamp(g.h0-(t.clientY-g.y0),g.lo,g.hi);if(!g.rf)g.rf=requestAnimationFrame(()=>{if(g){g.rf=0;dock.style.height=g.h+'px'}});
  if(now>g.lt){g.v=.6*g.v+.4*((t.clientY-g.ly)/(now-g.lt));g.ly=t.clientY;g.lt=now}},{passive:false,capture:true});
 const up=()=>{if(!g){p0=null;return}const h=g.h??g.h0,mid=(g.lo+g.hi)/2;let open=h>mid;if(g.v<-.3)open=true;else if(g.v>.3)open=false;finish(open)};
 dock.addEventListener('touchend',up,{passive:true});dock.addEventListener('touchcancel',up,{passive:true})}
// --- kamere: velika slika v oknu znotraj aplikacije
const cm=document.createElement('div');cm.id='cm';cm.hidden=true;cm.setAttribute('role','dialog');cm.setAttribute('aria-modal','true');cm.setAttribute('aria-label','Slika kamere');
cm.innerHTML='<button class="x" aria-label="Zapri">×</button><button class="pv" aria-label="Prejšnja slika">‹</button><figure><img alt=""><figcaption></figcaption></figure><button class="nx" aria-label="Naslednja slika">›</button>';document.body.appendChild(cm);
let cl=[],ci=0;const cim=cm.querySelector('img'),ccap=cm.querySelector('figcaption');
const cshow=i=>{ci=(i+cl.length)%cl.length;const a=cl[ci];cim.src=a.href;cim.alt=a.querySelector('img')?.alt||'';ccap.textContent=(a.querySelector('span')?.textContent||'Kamera')+(cl.length>1?` (${ci+1} od ${cl.length})`:'');cm.querySelector('.pv').hidden=cm.querySelector('.nx').hidden=cl.length<2};
const cclose=()=>{cm.hidden=true;cim.removeAttribute('src')};
$('place').addEventListener('click',e=>{const a=e.target.closest('.cams a');if(!a)return;e.preventDefault();cl=[...a.parentNode.querySelectorAll('a')];cshow(cl.indexOf(a));cm.hidden=false;cm.querySelector('.x').focus()});
cm.addEventListener('click',e=>{if(e.target.closest('.x')||e.target===cm)cclose();else if(e.target.closest('.pv'))cshow(ci-1);else if(e.target.closest('.nx'))cshow(ci+1)});
let tx=0;cm.addEventListener('touchstart',e=>{tx=e.touches[0].clientX},{passive:true});cm.addEventListener('touchend',e=>{const d=e.changedTouches[0].clientX-tx;if(Math.abs(d)>60&&cl.length>1)cshow(ci+(d<0?1:-1))});
addEventListener('keydown',e=>{if(cm.hidden)return;if(e.key==='Escape')cclose();else if(e.key==='ArrowLeft')cshow(ci-1);else if(e.key==='ArrowRight')cshow(ci+1)});

// --- lokacija
let me;const europe=s=>{fit(EU,{animate:false});toast(s)};
function locate(first){if(!isSecureContext||!navigator.geolocation){const s='Lokacija deluje le, ko je stran odprta prek povezave https.';return first?europe(s+' Prikazujem Evropo.'):toast(s)}
 toast('Iščem tvojo lokacijo …');navigator.geolocation.getCurrentPosition(g=>{const p={lat:g.coords.latitude,lng:g.coords.longitude};if(me)me.remove();me=L.marker(p,{interactive:false,icon:L.divIcon({className:'me',iconSize:[18,18]})}).addTo(map);
  map.setView(p,8.5,{animate:!first});const [a,d]=near(ARSO,p),n=d<18?a:near(CITY,p)[0];toast(`Zemljevid je odprt na tvoji lokaciji. Najbližji kraj s podatki: ${n.n}.`);point(p,d<18?'':'Tvoja lokacija')},
  e=>{const s=e.code===1?'Lokacija ni vklopljena.':'Lokacije ni bilo mogoče določiti.';first?europe(s+' Prikazujem Evropo.'):toast(s)},{timeout:12000,maximumAge:3e5})}
$('loc').onclick=()=>locate(false);
$('ask').querySelector('form').onsubmit=e=>{e.preventDefault();$('ask').hidden=true;locate(true)};
$('no').onclick=()=>{$('ask').hidden=true;europe('Prikazujem Evropo. Lokacijo lahko vklopiš z gumbom zgoraj desno.')};

// --- animacija: kaplje in snežinke padajo le tam, kjer radar zazna padavine
let mk,cardKind=null;
function maskSoon(){clearTimeout(mk);mk=setTimeout(buildMask,playing?0:120)}
function buildMask(){const fl=fcOn?[{k:1,l:fcL}]:shown.filter(f=>f.l&&map.hasLayer(f.l));if(!fl.length||!fl[0].l){mask=pix=null;return}const R=map.getContainer().getBoundingClientRect(),q=5,w=Math.ceil(R.width/q),h=Math.ceil(R.height/q),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});
 const im=fl.flatMap(f=>f.k?[f.l.getElement()]:Object.values(f.l._tiles||{}).map(t=>t.el));for(const e of im){if(!e||e.tagName==='IMG'&&(!e.complete||!e.naturalWidth))continue;const r=e.getBoundingClientRect();x.drawImage(e,(r.left-R.left)/q,(r.top-R.top)/q,r.width/q,r.height/q)}
 let d;try{d=x.getImageData(0,0,w,h).data}catch{mask=pix=null;return}
 pix=(X,Y)=>{const j=((Y/q|0)*w+(X/q|0))*4;return d[j+3]>90?`rgb(${d[j]},${d[j+1]},${d[j+2]})`:null};tint();
 const pts=[];for(let i=0;i<w*h;i++)if(d[i*4+3]>90)pts.push(i);
 const kn=vis.map(p=>[map.latLngToContainerPoint([p.lat,p.lng+(p.off||0)]),val(p)]).filter(a=>a[1]),ks=[];
 for(let j=0;j<10;j++)for(let i=0;i<10;i++){let b=1e12,k='rain';const X=(i+.5)*R.width/10,Y=(j+.5)*R.height/10;for(const [p,v] of kn){const z=(p.x-X)**2+(p.y-Y)**2;if(z<b)b=z,k=kind(v.icon)||guess(v.t)}ks.push(k)}
 mask={pts,w,q,ks,W:R.width,H:R.height,n:Math.min(170,pts.length/(w*h)*700|0)*fxk|0}}
const drops=[],cd=[];
function fit2(c){const r=Math.min(2,devicePixelRatio||1),w=c.clientWidth,h=c.clientHeight;if(c.width!==(w*r|0)||c.height!==(h*r|0)){c.width=w*r;c.height=h*r}const x=c.getContext('2d');x.setTransform(r,0,0,r,0,0);x.clearRect(0,0,w,h);return x}
function paint(x,l,dt,dark){for(let i=l.length;i--;){const d=l[i];d.a+=dt;if(d.a>d.L){l.splice(i,1);continue}const o=Math.sin(Math.PI*d.a/d.L);
 if(d.s){d.y+=dt*32;const X=d.x+Math.sin(d.a*2.5+d.f)*6;x.globalAlpha=o;x.fillStyle='#fff';x.strokeStyle='#2b4f9e';x.lineWidth=.9;x.beginPath();x.arc(X,d.y,d.r,0,7);x.fill();if(!dark)x.stroke()}
 else{d.y+=dt*170;d.x-=dt*30;x.globalAlpha=o*.85;x.strokeStyle=dark?'#8fe9ff':'#0b2a6b';x.lineWidth=1.5;x.beginPath();x.moveTo(d.x,d.y);x.lineTo(d.x+2.4,d.y-13);x.stroke()}}x.globalAlpha=1}
const mk1=(x,y,k)=>{const s=k==='snow'||k==='mix'&&Math.random()<.5;return{x,y,s,a:0,L:s?1.8+Math.random():.28+Math.random()*.16,f:Math.random()*6,r:1.6+Math.random()*1.5}};
let lt=0,sl=0,fxk=weak?.45:1;function tick(t){requestAnimationFrame(tick);if(Zemlja.on())return;const dt=Math.min(.05,(t-lt)/1e3);lt=t;
 // Če naprava ne dohaja, se število kapljic samo zmanjša
 sl+=(dt*1e3-sl)*.02;if(sl>30&&fxk>.2){fxk*=.7;sl=16;if(mask)mask.n=mask.n*.7|0}
 const x=fit2($('fx'));
 if(set.fx&&mask?.pts.length){const m=mask;for(let i=0;i<9&&drops.length<m.n;i++){const p=m.pts[Math.random()*m.pts.length|0],X=(p%m.w+Math.random())*m.q,Y=((p/m.w|0)+Math.random())*m.q;drops.push(mk1(X,Y-14,m.ks[Math.min(9,Y/m.H*10|0)*10+Math.min(9,X/m.W*10|0)]))}paint(x,drops,dt,isDark())}else drops.length=0;
 const c=$('fc');if(c){const y=fit2(c);if(set.fx&&cardKind){if(cd.length<34)cd.push(mk1(Math.random()*c.clientWidth,Math.random()*c.clientHeight-10,cardKind));paint(y,cd,dt,1)}else cd.length=0}}
requestAnimationFrame(tick);

document.addEventListener('error',e=>{if(e.target.src?.startsWith(ICO))e.target.style.visibility='hidden'},true);
// --- meni: sloji in videz
const menu=o=>{$('menu').hidden=!o;$('set').setAttribute('aria-expanded',o)};
$('set').onclick=()=>menu($('menu').hidden);map.on('click movestart',()=>menu(false));
$('menu').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.lay){setLay(b.dataset.lay);menu(false)}else if(b.dataset.th){set.theme=b.dataset.th;save();ui();reTheme()}else if(b.id==='mo'){menu(false);window.Obvestila?.ask(sel,sel&&(sel.st||(sel.arso?sel:null)))}else if(b.id==='mi')install()};
$('op').oninput=e=>{set.op=+e.target.value;save();const o=set.op/100;if(fcOn)fcL?.setOpacity(o);else for(const f of shown)f.l?.setOpacity(o)};
$('tzc').onchange=e=>{set.tz=e.target.checked;save();pins()};
$('fxc').onchange=e=>{set.fx=e.target.checked;save();if(set.fx)maskSoon()};
const ui=()=>{$('op').value=set.op;$('fxc').checked=set.fx;$('tzc').checked=set.tz!==false;document.querySelectorAll('[data-th]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.th===set.theme))};ui();
let ip=null;const alone=matchMedia('(display-mode:standalone)').matches||navigator.standalone,phoneUA=/Android|iPhone|iPad/.test(navigator.userAgent),isIOS=/iPhone|iPad/.test(navigator.userAgent);
// Gumb za domači zaslon: v meniju, zgoraj ob izbiri območja in kot vrstica v spodnji kartici (zapreš jo za 14 dni)
const inst=()=>{const no=!!alone||mem('inst')==='da';$('mi').hidden=no;$('ib').hidden=no||!phoneUA&&!ip;$('ir').hidden=no||!phoneUA&&!ip||Date.now()-(+mem('instx')||0)<12096e5};
addEventListener('beforeinstallprompt',e=>{e.preventDefault();ip=e;mem('inst','');inst()});addEventListener('appinstalled',()=>{ip=null;mem('inst','da');inst();toast('Radar je na domačem zaslonu.')});
const install=async()=>{menu(false);if(ip){const q=ip;ip=null;q.prompt();const c=await q.userChoice.catch(()=>null);if(c?.outcome!=='accepted')inst();return}
 $('dock').classList.add('shut');$('ir').hidden=false;$('irt').innerHTML=isIOS?'<b>Tako ga dodaš:</b> v Safariju pritisni Deli <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 15V3M8 7l4-4 4 4M5 11v10h14V11"/></svg> in izberi »Dodaj na začetni zaslon«.':'<b>Tako ga dodaš:</b> odpri meni brskalnika (⋮) in izberi »Dodaj na začetni zaslon« ali »Namesti aplikacijo«.';$('iy').hidden=true};
$('ib').onclick=$('iy').onclick=install;$('ix').onclick=()=>{mem('instx',Date.now());$('ir').hidden=true};inst();
// Nova različica se naloži sama, ko se vrneš v aplikacijo
if(navigator.serviceWorker?.controller){let rl=0;navigator.serviceWorker.addEventListener('controllerchange',()=>{if(!rl++)location.reload()})}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)navigator.serviceWorker?.getRegistration().then(r=>r?.update()).catch(()=>{})});
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
window.Radar={toast,near:p=>near(ARSO,p),fullArso,center:()=>map.getCenter(),kind,guess};

// --- 3D Zemlja: gumb 3D ali nadaljnje oddaljevanje, ko je zemljevid že na najmanjši povečavi
const earth=()=>{if(Zemlja.on())return;menu(false);$('hits').hidden=true;setPlay(0);const c=map.getCenter().wrap(),m=me?.getLatLng(),p=m?{n:near([...ARSO,...CITY],m)[0].n,lat:m.lat,lng:m.lng}:sel?{n:sel.n,lat:sel.lat,lng:L.Util.wrapNum(sel.lng,[-180,180],true)}:{n:'Ljubljana',lat:46.05,lng:14.51};
 Zemlja.open({center:c,place:p,exit:q=>{if(q)map.setView([q.lat,q.lng],Math.max(q.z,map.getMinZoom()),{animate:false});again(200)},fail:()=>toast('3D pogleda na tej napravi ni mogoče prikazati.')})};
$('m3').onclick=earth;
{let d0=0,wh=0,wt=0;const el=map.getContainer(),ds=e=>Math.hypot(e.touches[0].clientX-e.touches[1].clientX,e.touches[0].clientY-e.touches[1].clientY);
 el.addEventListener('touchstart',()=>{d0=0},{passive:true,capture:true});el.addEventListener('touchmove',e=>{if(e.touches.length!==2)return;if(map.getZoom()>map.getMinZoom()+.02){d0=0;return}const d=ds(e);if(!d0||d>d0)d0=d;else if(d/d0<.7){d0=0;earth()}},{passive:true,capture:true});
 el.addEventListener('wheel',e=>{if(map.getZoom()>map.getMinZoom()+.02||e.deltaY<=0){wh=0;return}const n=Date.now();if(n-wt>600)wh=0;wt=n;wh+=Math.min(120,e.deltaY);if(wh>300){wh=0;earth()}},{passive:true})}

// --- začetek
setMode('svet');pins();
(async()=>{let s='';try{s=(await navigator.permissions.query({name:'geolocation'})).state}catch{}if(s==='granted'&&isSecureContext)locate(true);else if(s==='denied')europe('Lokacija ni vklopljena. Prikazujem Evropo.');else $('ask').hidden=false})();
}