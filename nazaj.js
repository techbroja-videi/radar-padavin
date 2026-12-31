// Lebdeč gumb »Nazaj na stran« (skrit, ko je aplikacija dodana na domači zaslon)
(()=>{
 if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)return;
 const s=document.createElement('style');
 s.textContent='.nazaj{position:absolute;z-index:1100;top:calc(12px + env(safe-area-inset-top));right:calc(12px + env(safe-area-inset-right));display:inline-flex;align-items:center;gap:6px;min-height:44px;padding:0 16px 0 12px;border-radius:22px;background:#0b2a6b;color:#fff;font-weight:600;font-size:15px;text-decoration:none;box-shadow:0 2px 14px #0c1f4766}.nazaj:hover{background:#0a4be0}@media(max-width:899px){.nazaj{top:calc(116px + env(safe-area-inset-top));min-height:40px;font-size:14px}.hf .nazaj{top:calc(160px + env(safe-area-inset-top))}}';
 document.head.appendChild(s);
 const a=document.createElement('a');
 a.className='nazaj';a.href='https://techbroja.si/igre.html';
 a.innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>Nazaj na stran';
 document.body.appendChild(a);
})();
