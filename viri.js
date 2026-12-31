// Viri podatkov: kratka vrstica na telefonu (skrije se po nekaj sekundah) in celoten seznam
{const $=i=>document.getElementById(i),v=$('viri'),d=$('vd'),show=o=>{d.hidden=!o;if(o){$('menu').hidden=true;$('set').setAttribute('aria-expanded',false);$('vx').focus({preventScroll:true});d.firstElementChild.scrollTop=0}};
setTimeout(()=>v.classList.remove('on'),7000);
v.querySelector('button').onclick=$('mv').onclick=()=>show(true);$('vx').onclick=()=>show(false);
d.addEventListener('click',e=>{if(e.target===d)show(false)});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!d.hidden)show(false)})}
