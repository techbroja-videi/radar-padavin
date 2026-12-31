// Obdelava radarske slike ARSO: odstrani rdeč okvir, določi razrede jakosti, zgladi robove
// in sliko iz stopinj prevede v Mercatorjevo projekcijo. Teče v ločeni niti ali, če ta ni na voljo, na strani.
function RadarObdelava(p,out,W,H,[s,w,n,e],S){
 const memo=new Map,k=new Uint8Array(W*H),N=W*H;
 for(let i=0,j=0;i<N;i++,j+=4){if(p[j+3]<200)continue;const r=p[j],g=p[j+1],b=p[j+2];
  if(g<6&&b<6){const X=i%W,Y=i/W|0;if(X<27||X>W-28||Y<13||Y>H-14)continue}
  const q=r<<16|g<<8|b;let m=memo.get(q);if(m===undefined){let d=1e9;m=0;S.forEach((c,x)=>{const z=(r-c[1])**2+(g-c[2])**2+(b-c[3])**2;if(z<d)d=z,m=x+1});memo.set(q,m)}k[i]=m}
 const v=Float32Array.from(k),t=new Float32Array(N),R=2;
 for(let z=0;z<2;z++){for(let y=0;y<H;y++){let a=0;const o=y*W;for(let x=-R;x<W;x++){if(x+R<W)a+=v[o+x+R];if(x-R>0)a-=v[o+x-R-1];if(x>=0)t[o+x]=a/5}}
  const a=new Float32Array(W);for(let y=-R;y<H;y++){if(y+R<H){const o=(y+R)*W;for(let x=0;x<W;x++)a[x]+=t[o+x]}if(y-R>0){const o=(y-R-1)*W;for(let x=0;x<W;x++)a[x]-=t[o+x]}if(y>=0){const o=y*W;for(let x=0;x<W;x++)v[o+x]=a[x]/5}}}
 const my=a=>Math.log(Math.tan(Math.PI/4+a*Math.PI/360)),A=my(n),B=my(s),L=S.length-1;
 for(let y=0;y<H;y++){const lat=(2*Math.atan(Math.exp(A+(B-A)*(y+.5)/H))-Math.PI/2)*180/Math.PI,fy=Math.max(0,Math.min((lat-s)/.25,(n-lat)/.25)),o=Math.min(H-1,Math.max(0,((n-lat)/(n-s)*H)|0))*W;let j=y*W*4;
  for(let x=0;x<W;x++,j+=4){const q=v[o+x];if(q<.3)continue;const u=Math.max(0,Math.min(L,q-1)),a=u|0,b=Math.min(L,a+1),f=u-a;out[j]=S[a][1]+(S[b][1]-S[a][1])*f;out[j+1]=S[a][2]+(S[b][2]-S[a][2])*f;out[j+2]=S[a][3]+(S[b][3]-S[a][3])*f;out[j+3]=255*Math.min(1,(q-.3)/.6)*Math.min(1,fy,x/W*(e-w)/.35,(W-1-x)/W*(e-w)/.35)}}
 return k}
if(typeof document==='undefined')onmessage=async m=>{const{id,u,bbox,S}=m.data;try{
 const r=await fetch(u);if(!r.ok)throw Error(r.status);const im=await createImageBitmap(await r.blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'}),W=im.width,H=im.height,c=new OffscreenCanvas(W,H),x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0);im.close();
 const o=x.createImageData(W,H),k=RadarObdelava(x.getImageData(0,0,W,H).data,o.data,W,H,bbox,S);x.putImageData(o,0,0);postMessage({id,k,W,H,b:await c.convertToBlob()},[k.buffer])}catch(e){postMessage({id,err:String(e)})}};
