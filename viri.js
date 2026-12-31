// Viri podatkov na telefonu: ob zagonu so vidni nekaj sekund, nato se skrijejo v gumb »i« nad spodnjo kartico
{const v=document.getElementById('viri'),b=v.querySelector('button'),set=o=>{v.classList.toggle('on',o);b.setAttribute('aria-expanded',o)};let t=setTimeout(()=>set(false),7000);
b.onclick=()=>{clearTimeout(t);const o=!v.classList.contains('on');set(o);if(o)t=setTimeout(()=>set(false),8000)}}
