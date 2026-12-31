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
 const N=128,paint=c=>{const z=c._z;if(!z)return;const t=now(),m=new Map,v=new Array(z.length),x=c.getContext('2d'),im=x.createImageData(N,N),d=im.data;for(let i=0;i<z.length;i++){let o=m.get(z[i]);if(!o){const f=off(z[i],t),l=new Date(t+f*6e4);m.set(z[i],o={f,c:col(l.getUTCHours()+l.getUTCMinutes()/60),a:150})}v[i]=o}
  for(let y=0,j=0;y<N;y++)for(let X=0;X<N;X++,j+=4){const i=(y+1)*(N+1)+X+1,o=v[i],e=v[i-1].f!==o.f||v[i-N-1].f!==o.f;d[j]=e?255:o.c[0];d[j+1]=e?255:o.c[1];d[j+2]=e?255:o.c[2];d[j+3]=e?230:o.a}x.putImageData(im,0,0)};
 const make=()=>new(L.GridLayer.extend({createTile(co){const c=document.createElement('canvas');c.width=c.height=N;const n=2**co.z,z=c._z=new Array((N+1)**2);for(let y=-1,i=0;y<N;y++){const la=Math.atan(Math.sinh(Math.PI*(1-2*(co.y+(y+.5)/N)/n)))*180/Math.PI;for(let x=-1;x<N;x++,i++)z[i]=zone({lat:la,lng:(co.x+(x+.5)/N)/n*360-180})||'Etc/GMT'}paint(c);return c}}))({zIndex:3,maxZoom:12,className:'pasovi',attribution:'Časovni pasovi: tz-lookup, OpenStreetMap'});
 const tiles=()=>{if(lay)for(const{el}of Object.values(lay._tiles||{}))paint(el)};
 function panel(){const t=now(),d=loc(mine,t),s=Math.abs(shift);$('ut').textContent=hm(mine,t);$('ud').textContent=shift?`${DN[d.getUTCDay()]}, ${len(s)} ${shift>0?'naprej':'nazaj'}`:`${DN[d.getUTCDay()]}, zdaj`;$('un').hidden=!shift}
 const upd=()=>{panel();tiles();redraw()};let rf=0;
 $('us').oninput=e=>{shift=+e.target.value;cancelAnimationFrame(rf);rf=requestAnimationFrame(upd)};$('un').onclick=()=>{shift=0;$('us').value=0;upd()};
 $('ug').innerHTML=Array.from({length:24},(_,i)=>`<b style="background:rgb(${col(i+.5)})"></b>`).join('');
 return{load,zone,line,face,show(m,fn){map=m;redraw=fn;shift=0;$('us').value=0;lay??=make();if(!m.hasLayer(lay))lay.addTo(m);panel();tiles();clearInterval(iv);iv=setInterval(()=>{const k=hm(mine,Date.now());if(k===last||document.hidden)return;last=k;upd()},5000)},hide(){clearInterval(iv);if(lay&&map)map.removeLayer(lay)}}})();
