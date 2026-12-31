// Kje radarja ni: območja brez podatkov na zemljevidu narahlo počrta in pove, da slike padavin tam ni.
// Vir: karta pokritosti RainViewer (črno = ni radarja).
function Pokritost(map,{note,active}){
 const U='https://tilecache.rainviewer.com/v2/coverage/0/256/{z}/{x}/{y}/0/0_0.png',dark=()=>document.documentElement.dataset.t==='dark';
 const paint=c=>{const x=c.getContext('2d');x.globalCompositeOperation='source-over';x.clearRect(0,0,256,256);if(!c._im)return;const d=dark();x.fillStyle=d?'rgba(150,165,200,.10)':'rgba(70,85,120,.09)';x.fillRect(0,0,256,256);x.strokeStyle=d?'rgba(170,185,220,.30)':'rgba(60,75,115,.24)';x.lineWidth=1.3;x.beginPath();for(let i=-256;i<256;i+=16){x.moveTo(i,256);x.lineTo(i+256,0)}for(let i=0;i<256;i+=16){x.moveTo(i,256);x.lineTo(i+256,0)}x.stroke();x.globalCompositeOperation='destination-in';x.drawImage(c._im,0,0,256,256)};
 const Lay=L.GridLayer.extend({createTile(co,done){const c=document.createElement('canvas'),im=new Image;c.width=c.height=256;im.crossOrigin='anonymous';im.onload=()=>{c._im=im;paint(c);done(null,c)};im.onerror=()=>done(null,c);im.src=L.Util.template(U,co);return c}});
 const l=new Lay({maxNativeZoom:7,maxZoom:12,zIndex:1,className:'cov'});let t=0;
 // delež vidnega zemljevida brez radarja
 function check(){clearTimeout(t);t=setTimeout(()=>{if(!active()||!map.hasLayer(l)){note(0);return}const R=map.getContainer().getBoundingClientRect(),q=9,w=Math.ceil(R.width/q),h=Math.ceil(R.height/q),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});let n=0;
  for(const{el,current}of Object.values(l._tiles||{})){if(!current||!el._im)continue;const r=el.getBoundingClientRect();x.drawImage(el._im,(r.left-R.left)/q,(r.top-R.top)/q,r.width/q,r.height/q);n++}if(!n)return;
  let a=0,b=0;const y0=innerWidth<900?Math.round(h*.14):0,y1=innerWidth<900?Math.round(h*.68):h,d=x.getImageData(0,0,w,h).data;for(let y=y0;y<y1;y++)for(let i=0;i<w;i++){b++;if(d[(y*w+i)*4+3]>127)a++}note(a/b)},160)}
 l.on('load',check);map.on('moveend',check);
 const cache=new Map;
 // ali je kraj v dosegu kakšnega radarja (null = ni znano)
 const at=async p=>{const z=6,n=2**z,g=((p.lng+180)%360+360)%360,X=g/360*n,s=Math.sin(p.lat*Math.PI/180),Y=(.5-Math.log((1+s)/(1-s))/(4*Math.PI))*n,x=Math.floor(X),y=Math.floor(Y);if(y<0||y>=n)return false;const u=L.Util.template(U,{x,y,z});
  if(!cache.has(u))cache.set(u,new Promise((ok,no)=>{const i=new Image;i.crossOrigin='anonymous';i.onload=()=>{const c=document.createElement('canvas');c.width=c.height=256;const k=c.getContext('2d',{willReadFrequently:true});k.drawImage(i,0,0);ok(k)};i.onerror=no;i.src=u}));
  try{return(await cache.get(u)).getImageData((X-x)*256|0,(Y-y)*256|0,1,1).data[3]<128}catch{cache.delete(u);return null}};
 return{sync(){const on=active();if(on&&!map.hasLayer(l))l.addTo(map);if(!on&&map.hasLayer(l))map.removeLayer(l);check()},theme(){for(const{el}of Object.values(l._tiles||{}))paint(el)},at}}
