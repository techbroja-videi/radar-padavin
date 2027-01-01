// Časovni pasovi: lokalni čas kjerkoli po svetu. Meje pasov so iz knjižnice tz-lookup (približne na nekaj kilometrov),
// čas in poletni čas pa izračuna brskalnik.
const Ure=(()=>{
 const $=i=>document.getElementById(i),SRC='https://cdn.jsdelivr.net/npm/@photostructure/tz-lookup@11.8.0/tz.js',mine=Intl.DateTimeFormat().resolvedOptions().timeZone;
 let lib=null,shift=0,map=null,lay=null,redraw=()=>{},iv=0,last='';
 const load=()=>lib??=new Promise((ok,no)=>{const s=document.createElement('script');s.src=SRC;s.onload=()=>typeof tzlookup==='function'?ok():no();s.onerror=no;document.head.appendChild(s)}).catch(e=>{lib=null;throw e});
 const zone=p=>{try{return tzlookup(Math.max(-89.9,Math.min(89.9,p.lat)),((p.lng+180)%360+360)%360-180)}catch{return undefined}};
 const now=()=>Date.now()+shift*6e4,fm=new Map,om=new Map;
 // odmik od UTC v minutah
 const off=(tz,t)=>{const k=tz+(t/36e5|0);let o=om.get(k);if(o===undefined){let f=fm.get(tz);if(!f)fm.set(tz,f=new Intl.DateTimeFormat('en-US',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric'}));const p={};for(const x of f.formatToParts(t))p[x.type]=+x.value;o=Math.round((Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-Math.floor(t/6e4)*6e4)/6e4);om.set(k,o)}return o};
 const pad=n=>String(n).padStart(2,'0'),loc=(tz,t)=>new Date(t+off(tz,t)*6e4),hm=(tz,t)=>{const d=loc(tz,t);return pad(d.getUTCHours())+':'+pad(d.getUTCMinutes())};
 const len=m=>{const h=Math.floor(m/60),r=m%60;return[h?h+' h':'',r?r+' min':''].filter(Boolean).join(' ')};
 const diff=(tz,t)=>off(tz,t)-off(mine,t),day=(tz,t)=>Math.round((Date.UTC(...ymd(loc(tz,t)))-Date.UTC(...ymd(loc(mine,t))))/864e5),ymd=d=>[d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()];
 const DN=['nedelja','ponedeljek','torek','sreda','četrtek','petek','sobota'];
 // stavek za kartico kraja
 const line=(tz,all)=>{if(!tz)return'';const t=Date.now(),d=diff(tz,t);if(!d&&!all)return'';return`Tam je zdaj <b>${hm(tz,t)}</b>, ${DN[loc(tz,t).getUTCDay()]}${d?` (${len(Math.abs(d))} ${d>0?'pred tabo':'za tabo'})`:', enako kot pri tebi'}.`};
 // oznaka na zemljevidu
 const face=p=>{const tz=p.tz??=zone(p);if(!tz)return'<span class="num">–</span>';const t=now(),h=loc(tz,t).getUTCHours(),d=diff(tz,t),y=day(tz,t);return`<span class="num${h<6||h>19?' noc':''}">${hm(tz,t)}${d?`<small>${d>0?'+':'−'}${Math.floor(Math.abs(d)/60)}${Math.abs(d)%60?':'+pad(Math.abs(d)%60):''} h${y?y>0?', jutri':', včeraj':''}</small>`:''}</span>`};
 // barva neba ob določeni uri
 const C=[[0,22,30,80],[5,54,60,146],[7,240,142,92],[9,255,212,112],[13,255,238,156],[17,255,192,92],[19,226,108,108],[21,88,62,150],[24,22,30,80]];
 const col=h=>{let i=0;while(h>C[i+1][0])i++;const a=C[i],b=C[i+1],q=(h-a[0])/(b[0]-a[0]);return[1,2,3].map(k=>Math.round(a[k]+(b[k]-a[k])*q))};
 const N=128,paintU=c=>{const z=c._z;if(!z)return;const t=now(),m=new Map,v=new Array(z.length),x=c.getContext('2d'),im=x.createImageData(N,N),d=im.data;for(let i=0;i<z.length;i++){let o=m.get(z[i]);if(!o){const f=off(z[i],t),l=new Date(t+f*6e4);m.set(z[i],o={f,c:col(l.getUTCHours()+l.getUTCMinutes()/60),a:150})}v[i]=o}
  for(let y=0,j=0;y<N;y++)for(let X=0;X<N;X++,j+=4){const i=(y+1)*(N+1)+X+1,o=v[i],e=v[i-1].f!==o.f||v[i-N-1].f!==o.f;d[j]=e?255:o.c[0];d[j+1]=e?255:o.c[1];d[j+2]=e?255:o.c[2];d[j+3]=e?230:o.a}x.putImageData(im,0,0)};
 const make=(paint=paintU,z=3)=>new(L.GridLayer.extend({createTile(co){const c=document.createElement('canvas');c.width=c.height=N;const n=2**co.z,z=c._z=new Array((N+1)**2);for(let y=-1,i=0;y<N;y++){const la=Math.atan(Math.sinh(Math.PI*(1-2*(co.y+(y+.5)/N)/n)))*180/Math.PI;for(let x=-1;x<N;x++,i++)z[i]=zone({lat:la,lng:(co.x+(x+.5)/N)/n*360-180})||'Etc/GMT'}paint(c);return c}}))({zIndex:z,maxZoom:12,className:'pasovi',attribution:'Časovni pasovi: tz-lookup, OpenStreetMap'});
 const tiles=()=>{if(lay)for(const{el}of Object.values(lay._tiles||{}))paintU(el)};
 function panel(){const t=now(),d=loc(mine,t),s=Math.abs(shift);$('ut').textContent=hm(mine,t);$('ud').textContent=shift?`${DN[d.getUTCDay()]}, ${len(s)} ${shift>0?'naprej':'nazaj'}`:`${DN[d.getUTCDay()]}, zdaj`;$('un').hidden=!shift}
 const upd=()=>{panel();tiles();redraw()};let rf=0;
 $('us').oninput=e=>{shift=+e.target.value;cancelAnimationFrame(rf);rf=requestAnimationFrame(upd)};$('un').onclick=()=>{shift=0;$('us').value=0;upd()};
 $('ug').innerHTML=Array.from({length:24},(_,i)=>`<b style="background:rgb(${col(i+.5)})"></b>`).join('');
 // tanke meje pasov na vremenskem zemljevidu in ura vsakega pasu ob spodnjem robu
 const paintL=c=>{const z=c._z;if(!z)return;const t=Date.now(),x=c.getContext('2d'),im=x.createImageData(N,N),d=im.data,k=document.documentElement.dataset.t==='dark',q=k?[190,205,255,115]:[52,66,150,115];for(let y=0,j=0;y<N;y++)for(let X=0;X<N;X++,j+=4){const i=(y+1)*(N+1)+X+1;if((z[i]!==z[i-1]&&off(z[i],t)!==off(z[i-1],t)||z[i]!==z[i-N-1]&&off(z[i],t)!==off(z[i-N-1],t))&&(X+y)%6<4)d.set(q,j)}x.putImageData(im,0,0)};
 let ml=null,mm=null,strip=null,sy=0,ask=false,want=false,mk='';
 const sgn=d=>`${d>0?'+':'−'}${Math.floor(Math.abs(d)/60)}${Math.abs(d)%60?':'+pad(Math.abs(d)%60):''} h`;
 const row=()=>{if(!strip||strip.hidden)return;const y=sy(),W=mm.getSize().x,a0=W>900?430:4,w=W-(W>900?60:42),t=Date.now(),r=[],S=6;for(let x=a0;x<=w;x+=S){const p=mm.containerPointToLatLng([x,y]),o=off(zone(p)||'Etc/GMT',t),l=r.at(-1);if(l&&l.o===o)l.b=x;else r.push({o,a:x,b:x})}
  const v=r.filter(q=>q.b-q.a>=46),h=v.length<2?'':v.map(q=>{const d=q.o-off(mine,t),l=new Date(t+q.o*6e4);return`<i style="left:${(q.a+q.b)/2}px"${d?'':' class="tu"'}>${pad(l.getUTCHours())}:${pad(l.getUTCMinutes())}${d&&q.b-q.a>92?`<small>${sgn(d)}</small>`:''}</i>`}).join('');if(h!==strip._h)strip.innerHTML=strip._h=h;strip.style.top=y+'px'};
 function mark(m,on,y){mm=m;sy=y;want=on;if(!on){if(strip)strip.hidden=true;if(ml&&m.hasLayer(ml))m.removeLayer(ml);return}
  if(typeof tzlookup!=='function'){if(!ask){ask=true;setTimeout(()=>load().then(()=>{if(want)mark(mm,true,sy)}).catch(()=>{}),1200)}return}
  if(!strip){strip=document.createElement('div');strip.id='tzs';strip.setAttribute('aria-hidden','true');m.getContainer().appendChild(strip);m.on('move',row);if(window.ResizeObserver)new ResizeObserver(row).observe($('dock'));setInterval(()=>document.hidden||row(),5000)}
  strip.hidden=false;ml??=make(paintL,600);const k=document.documentElement.dataset.t;if(!m.hasLayer(ml)){mk=k;ml.addTo(m)}else if(mk!==k){mk=k;for(const{el}of Object.values(ml._tiles||{}))paintL(el)}row()}
 // 3D Zemlja: pasovi kot slika v enakomerni mreži in ure večjih mest
 const GM=[['Ljubljana',46.05,14.51],['New York',40.7,-74],['Tokio',35.7,139.7],['Los Angeles',34,-118.2],['Delhi',28.6,77.2],['Sydney',-33.9,151.2],['Kairo',30,31.2],['Rio de Janeiro',-22.9,-43.2],['Moskva',55.75,37.6],['Peking',39.9,116.4],['London',51.5,-.1],['Dubaj',25.2,55.3],['Chicago',41.9,-87.6],['Honolulu',21.3,-157.9],['Auckland',-36.8,174.8],['Lagos',6.5,3.4],['Bangkok',13.75,100.5],['Cape Town',-33.9,18.4],['Lima',-12,-77],['Nairobi',-1.3,36.8],['Denver',39.7,-105],['Anchorage',61.2,-149.9],['Nuuk',64.2,-51.7],['Karači',24.9,67],['Daka',23.8,90.4],['Reykjavik',64.1,-21.9],['Jakarta',-6.2,106.8],['Perth',-31.95,115.9],['Azori',37.7,-25.7],['Novosibirsk',55,82.9],['Vladivostok',43.1,131.9],['Noumea',-22.3,166.5],['Apia',-13.8,-171.8],['Papeete',-17.5,-149.6],['Buenos Aires',-34.6,-58.4],['Ciudad de México',19.4,-99.1],['Dakar',14.7,-17.5],['Antananarivo',-18.9,47.5]].map(q=>({n:q[0],lat:q[1],lng:q[2]}));
 let gc=null;const globe=()=>{if(gc)return gc;const W=1440,H=720,o=new Int16Array(W*H),t=Date.now();for(let y=0,i=0;y<H;y++)for(let x=0;x<W;x++,i++)o[i]=off(zone({lat:90-(y+.5)/H*180,lng:(x+.5)/W*360-180})||'Etc/GMT',t);
  gc=document.createElement('canvas');gc.width=W;gc.height=H;const x=gc.getContext('2d'),im=x.createImageData(W,H),d=new Uint32Array(im.data.buffer);for(let y=0,i=0;y<H;y++)for(let X=0;X<W;X++,i++){const v=o[i],e=v!==o[X?i-1:i+W-1]||y&&v!==o[i-W];d[i]=e?0xd9ffffff:v%60?0x4850b4ff:(v/60)&1?0x30ffc88c:0}x.putImageData(im,0,0);return gc};
 return{off,mark,globe,towns:GM,at:(p,t)=>{const z=p.tz??=zone(p),d=diff(z,t),y=day(z,t),h=loc(z,t).getUTCHours();return{h:hm(z,t),d:d?sgn(d):'',y:y?y>0?'jutri':'včeraj':'',n:h<6||h>19}},load,zone,line,face,show(m,fn){map=m;redraw=fn;shift=0;$('us').value=0;lay??=make();if(!m.hasLayer(lay))lay.addTo(m);panel();tiles();clearInterval(iv);iv=setInterval(()=>{const k=hm(mine,Date.now());if(k===last||document.hidden)return;last=k;upd()},5000)},hide(){clearInterval(iv);if(lay&&map)map.removeLayer(lay)}}})();
