// Svetovni radar (RainViewer, lestvica Universal Blue) preračuna v dBZ in pobarva z lestvico ARSO,
// da so barve povsod enake. Vir tabele: rainviewer.com/files/rainviewer_api_colors_table.csv (vrednosti od 0 dBZ naprej)
const SvetBarve=(()=>{
 const T='827b69,857d6a,88806c,8b826d,8e856f,928871,9e9375,aa9e79,b6a97e,c2b482,cec087,d2c48b,d6c88f,dacc93,ded097,88ddee,6cd1eb,51c5e8,36bae5,1baee2,00a3e0,009ad5,0091ca,0088bf,007fb4,0077aa,0070a3,00699c,006295,005b8e,005588,005180,004e78,004a70,004768,ffee00,ffe000,ffd200,ffc500,ffb700,ffaa00,ff9f00,ff9500,ff8b00,ff8100,ff4400,f23600,e62800,d91b00,cd0d00,c10000,a80000,8f0000,760000,5d0000,ffaaff,ff9fff,ff95ff,ff8bff,ff81ff,ff77ff,ff6cff,ff62ff,ff58ff'.split(',').map(h=>[parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4),16)]);
 const S=[[8,70,254],[0,120,254],[0,174,253],[0,220,254],[4,216,131],[66,235,66],[108,249,0],[184,250,0],[249,250,1],[254,198,0],[255,129,0],[254,64,5],[201,0,7],[159,0,0],[201,4,205]],memo=new Map;
 const one=(r,g,b)=>{let d=1e9,z=0;for(let i=8;i<T.length;i++){const t=T[i],q=(r-t[0])**2+(g-t[1])**2+(b-t[2])**2;if(q<d)d=q,z=i}
  const v=(z-15)/3;if(v<-1)return 0;const u=Math.max(0,Math.min(14,v)),a=u|0,c=Math.min(14,a+1),f=u-a,m=i=>Math.round(S[a][i]+(S[c][i]-S[a][i])*f),al=Math.round(255*Math.min(1,(v+1.35)/1.2));return(al<<24|m(2)<<16|m(1)<<8|m(0))>>>0};
 // p: Uint32Array slike (RGBA); fade(x,y) vrne delež 0-1, ki ga na tem mestu pokriva slovenski radar
 return(p,w,fade)=>{for(let i=0;i<p.length;i++){const c=p[i],al=c>>>24;if(al<60){p[i]=0;continue}const k=c&0xffffff;let o=memo.get(k);if(o===undefined){o=one(c&255,c>>8&255,c>>16&255);memo.set(k,o)}
  if(o&&fade){const f=fade(i%w,i/w|0);if(f>0)o=f>=1?0:((Math.round((o>>>24)*(1-f))<<24)|(o&0xffffff))>>>0}p[i]=o}}})();
