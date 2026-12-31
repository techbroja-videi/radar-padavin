// Obvestila o vremenu. Vklopijo se samo po izrecnem soglasju uporabnika.
// STREZNIK: naslov strežniškega dela (mapa streznik). Dokler je prazen, obvestila pridejo le ob odprti aplikaciji.
window.Obvestila=(()=>{
 const STREZNIK='https://techbroja.si/radar-obvestila';
 const el=i=>document.getElementById(i),get=()=>{try{return JSON.parse(localStorage.getItem('radar-obv'))}catch{return null}},put=v=>{try{v?localStorage.setItem('radar-obv',JSON.stringify(v)):localStorage.removeItem('radar-obv')}catch{}};
 const day=()=>new Date().toLocaleDateString('sv');
 let cand=null;
 const ios=/iPhone|iPad/.test(navigator.userAgent),alone=matchMedia('(display-mode:standalone)').matches||navigator.standalone;
 async function show(title,body,tag){const o={body,tag,icon:'icon.svg',lang:'sl',data:{url:'./'}};const r=await navigator.serviceWorker?.getRegistration();if(r)return r.showNotification(title,o);new Notification(title,o)}
 function ask(p,st){const now=get();if(now){el('np').textContent=`Vklopljena so za kraj ${now.n}.`;el('ny').textContent=p&&p.n!==now.n?`Preklopi na ${p.n}`:'Shrani izbiro';el('nn').textContent='Izklopi obvestila';el('nr').checked=now.rain;el('nm').checked=now.morning}
  else{if(!p){Radar.toast('Najprej izberi kraj na zemljevidu, nato vklopi obvestila.');return}el('np').textContent=`Za kraj ${p.n} ti povem, ko se bliža dež ali sneg, zjutraj pa, kakšen dan bo.`;el('ny').textContent='Strinjam se in vklopi';el('nn').textContent='Ne, hvala'}
  el('nk').textContent=(STREZNIK?'Za pošiljanje shranim naslov tvoje naprave za obvestila in približno lokacijo kraja (na 1 km). Ko obvestila izklopiš, to izbrišem.':'Obvestila za zdaj pridejo, dokler je aplikacija odprta, tudi v ozadju. Izbira ostane samo v tem brskalniku.')+(ios&&!alone?' Na iPhonu aplikacijo najprej dodaj na začetni zaslon.':'');
  cand=p?{n:p.n,lat:+p.lat.toFixed(2),lng:+p.lng.toFixed(2),st:st?.q||''}:now&&{n:now.n,lat:now.lat,lng:now.lng,st:now.st};el('nd').hidden=false}
 const key=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 async function server(v){const r=await navigator.serviceWorker.ready,k=await(await fetch(STREZNIK+'/api.php')).json();const sub=await r.pushManager.getSubscription()||await r.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:key(k.key)});const a=await fetch(STREZNIK+'/api.php',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sub:sub.toJSON(),...v})});if(!a.ok)throw Error(a.status)}
 async function off(){put(null);if(STREZNIK)try{const s=await(await navigator.serviceWorker.ready).pushManager.getSubscription();if(s){await fetch(STREZNIK+'/api.php',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:s.endpoint})});await s.unsubscribe()}}catch{}Radar.toast('Obvestila so izklopljena.')}
 el('nn').onclick=()=>{el('nd').hidden=true;if(get())off()};
 el('nd').querySelector('form').onsubmit=async e=>{e.preventDefault();el('nd').hidden=true;const v={...cand,rain:el('nr').checked,morning:el('nm').checked};if(!v.rain&&!v.morning)return off();
  if(!('Notification'in window)){Radar.toast(ios?'Na iPhonu aplikacijo najprej dodaj na začetni zaslon in jo odpri od tam.':'Ta brskalnik obvestil ne podpira.');return}
  if(await Notification.requestPermission()!=='granted'){Radar.toast('Brskalnik obvestil ni dovolil. Dovoliš jih lahko v nastavitvah strani.');return}
  try{if(STREZNIK)await server(v);put(v);Radar.toast(`Obvestila za kraj ${v.n} so vklopljena.`)}catch{Radar.toast('Prijava na obvestila ni uspela. Poskusi znova čez nekaj minut.')}};
 // Preverjanje v odprti aplikaciji, dokler strežnik ni nastavljen
 async function check(fr,ARSO,full){const v=get();if(!v||STREZNIK||!('Notification'in window)||Notification.permission!=='granted')return;const h=new Date().getHours(),s=v.log||{};const a=ARSO.find(x=>x.q===v.st);
  try{if(v.rain&&h>=7&&h<22&&fr.length>6&&Date.now()-(s.rain||0)>108e5){const g=Gibanje.forecast(fr,v);if(g&&!g.wet&&g.start!=null&&g.start<=45){let w='rain';if(a){const d=await full(a);w=Radar.kind(d.icon||'')||Radar.guess(d.t)}
    const m=Besede.prihod(g,w,v.n);s.rain=Date.now();put({...v,log:s});await show(m[0],m[1],'dez')}}
   if(v.morning&&a&&h>=6&&h<11&&s.day!==day()){const m=Besede.jutro(await full(a),v.n);s.day=day();put({...v,log:s});await show(m[0],m[1],'jutro')}}catch{}}
 return{ask,check,on:()=>!!get()}})();
// Besedila obvestil
window.Besede={
 prihod(g,w,n){const k=w==='snow'?'Sneg':w==='mix'?'Dež s snegom':'Dež',c=g.start<=5?'v nekaj minutah':`čez približno ${g.start} min`;return[`${k} se bliža: ${n}`,`${k} prihaja${g.dir?' '+g.dir:''}, pri tebi bo ${c}. ${w==='snow'?'Obuj se za sneg.':w==='mix'?'Vzemi dežnik in pazi na spolzke ceste.':g.max>=9?'Močan bo, raje počakaj pod streho.':'Vzemi dežnik.'}`]},
 jutro(v,n){const o=v.hs.filter(h=>(h.sp||1)===1&&h.d.toDateString()===new Date().toDateString()&&h.d>Date.now()-36e5&&h.d.getHours()<22),w=o.filter(h=>h.mm>=.1),t=o.map(h=>h.t).filter(x=>x!=null),hi=Math.max(...t),lo=Math.min(...t),hh=d=>d.getHours()+'. ure',sn=w.some(h=>/SN/.test(h.icon||'')),mm=w.reduce((a,h)=>a+h.mm,0).toFixed(1).replace('.',','),g=Math.max(0,...o.map(h=>h.g||0)),pick=a=>a[new Date().getDate()%a.length],clear=o.filter(h=>/^(clear|partCloudy)/.test(h.icon||'')).length>o.length/2;
  if(w.length)return[sn?`Danes sneg: ${n}`:`Danes vzemi dežnik: ${n}`,`${sn?'Sneg':'Dež'} od približno ${hh(w[0].d)}, skupaj ${mm} mm. Do ${hi} °C.${g>=50?` Sunki vetra do ${g} km/h.`:''}`];
  if(g>=50)return[`Vetroven dan: ${n}`,`Suho bo, sunki vetra pa do ${g} km/h. Do ${hi} °C.`];if(hi>=30)return[`Vroč dan: ${n}`,`Do ${hi} °C in brez dežja. Pij dovolj vode in poišči senco.`];if(lo<=-5)return[`Mrzlo jutro: ${n}`,`Zjutraj ${lo} °C, čez dan do ${hi} °C. Suho bo, obleci se toplo.`];
  if(clear)return[pick([`Lepo jutro: ${n}`,`Sonce te čaka: ${n}`,`Danes bo lep dan: ${n}`]),`Do ${hi} °C in brez dežja. ${pick(['Popoln dan za sprehod.','Vzemi si pet minut na soncu.','Dežnik naj ostane doma.','Lepo se imej!'])}`];
  return[`Suh dan: ${n}`,`Oblačno, a brez dežja, do ${hi} °C. ${pick(['Dežnik lahko ostane doma.','Lep dan ti želim!','Pravi dan za kavo na poti.'])}`]}};
