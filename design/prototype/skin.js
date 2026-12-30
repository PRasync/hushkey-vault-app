// The finish: codes shown as braille, light that follows the pointer, lock within reach
const DOTS=['245','1','12','14','145','15','124','1245','125','24'],ORD=[1,4,2,5,3,6];
const braille=t=>`<span class="brl" data-c="${t}" aria-hidden="true">${[...t.replace(/\D/g,'')].map((d,n)=>`<i style="--k:${n}">${ORD.map(p=>`<u${DOTS[d].includes(p)?' class="on"':''}></u>`).join('')}</i>`).join('')}</span>`;
{const h0=PAGE.home;PAGE.home=()=>{const t=document.createElement('template');t.innerHTML=h0();t.content.querySelectorAll('.cds b[data-otp]').forEach(b=>{const x=document.createElement('span');x.className='bx';b.replaceWith(x);x.innerHTML=braille(b.textContent);x.append(b)});
t.content.querySelectorAll('.qr2 .c').forEach(c=>{const a=c.dataset.act;if(a.startsWith('copy:'))c.innerHTML=I(a.startsWith('copy:user')?'person':'items')+c.innerHTML;else c.classList.add('t')});return t.innerHTML}}
setInterval(()=>qa('.brl').forEach(e=>{const b=e.nextElementSibling,v=b?.textContent;if(!v||e.dataset.c==v)return;e.dataset.c=v;[...v.replace(/\D/g,'')].forEach((d,n)=>[...e.children[n].children].forEach((u,k)=>u.classList.toggle('on',DOTS[d].includes(ORD[k]))))}),200);
// one strong button per page: only the most urgent fix stands out
{const g0=PAGE.guardian;PAGE.guardian=()=>{let n=0;return g0().replace(/class="btn" data-act="renew/g,m=>n++?m.replace('btn','btn g'):m)}}
ACC.Default[0]='#17488f';
// the small copy buttons answer on the spot
{const c0=A.copy;A.copy=(k,id,el)=>{c0(k,id,el);if(!el?.matches?.('.qr2 .c')||el.classList.contains('ok'))return;const h=el.innerHTML;el.style.width=el.offsetWidth+'px';el.style.justifyContent='center';el.classList.add('ok');el.innerHTML=I('check');go(el.firstChild,{transform:['scale(.2) rotate(-40deg)','none']},S2);setTimeout(()=>{if(el.isConnected){el.classList.remove('ok');el.innerHTML=h;el.style.width=el.style.justifyContent=''}},1300)}}
// lamp light under the pointer
addEventListener('pointermove',e=>{const b=e.target.closest?.('.btn,.cds button,.st4 button,.vt,.hv button');if(!b||e.pointerType!='mouse')return;const r=b.getBoundingClientRect();b.style.setProperty('--mx',e.clientX-r.x+'px');b.style.setProperty('--my',e.clientY-r.y+'px')},{passive:true});
$('lkb').title='Lock the vault (⌥ L)';
addEventListener('keydown',e=>{if(e.altKey&&!e.ctrlKey&&!e.metaKey&&e.code=='KeyL'&&!S.locked){e.preventDefault();closeOver();A.lock()}});
