// 受験情報ポータル：スマホでの開閉・絞り込み・下のバー
(()=>{
 const d=document,small=matchMedia('(max-width:700px)');

 // 一覧：「絞り込み」ボタンで条件を開閉し、使っている条件の数を出す
 const finder=d.getElementById('finder'),toggle=d.getElementById('filterToggle');
 if(finder&&toggle){
  const count=d.getElementById('filterCount');
  const update=()=>{
   let n=0;
   for(const id of ['prefecture','operator']){const e=d.getElementById(id);if(e&&e.value)n++;}
   const k=finder.querySelector('#kana-filter button[aria-pressed="true"]');if(k&&k.dataset.kana)n++;
   for(const id of ['verifiedOnly','savedOnly']){const e=d.getElementById(id);if(e&&e.checked)n++;}
   if(count){count.textContent=n?String(n):'';count.hidden=!n;}
  };
  toggle.addEventListener('click',()=>{const open=!finder.classList.contains('is-open');finder.classList.toggle('is-open',open);toggle.setAttribute('aria-expanded',String(open));});
  d.addEventListener('lh:results',update);finder.addEventListener('change',update);
  update();
 }

 // 大学ページ：長い節を開閉できるようにする（スマホでは最初は閉じる）
 const main=d.querySelector('main.detail');
 if(main){
  const sets=new Map();
  main.querySelectorAll(':scope > section.section').forEach((sec,i)=>{
   if(sec.classList.contains('admissions-section'))return;
   const h=sec.querySelector(':scope > h2');if(!h)return;
   const body=d.createElement('div');body.className='acc-body';body.id=(h.id||'section-'+i)+'-body';
   while(h.nextSibling)body.append(h.nextSibling);
   sec.append(body);
   const b=d.createElement('button');b.type='button';b.className='acc-toggle';b.setAttribute('aria-controls',body.id);
   while(h.firstChild)b.append(h.firstChild);h.append(b);
   sec.classList.add('acc-section');
   const set=open=>{b.setAttribute('aria-expanded',String(open));body.hidden=!open;};
   set(!small.matches||sec.classList.contains('school-guide'));
   b.addEventListener('click',()=>set(body.hidden));
   sets.set(sec,set);
  });
  // 公式募集要項：方式が3件以上なら、スマホでは最初の1件だけ開く
  const recs=main.querySelectorAll('.admissions-section > article.record');
  if(small.matches&&recs.length>2)recs.forEach((r,i)=>{
   const h=r.querySelector(':scope > h3');if(!h)return;
   const body=d.createElement('div');body.className='acc-body';body.id='record-'+i+'-body';
   while(h.nextSibling)body.append(h.nextSibling);r.append(body);
   const sub=body.querySelector(':scope > p');
   const b=d.createElement('button');b.type='button';b.className='acc-toggle';b.setAttribute('aria-controls',body.id);
   const t=d.createElement('span');while(h.firstChild)t.append(h.firstChild);b.append(t);h.append(b);
   if(sub){const m=d.createElement('span');m.className='acc-sub';m.textContent=sub.textContent;t.append(m);}
   r.classList.add('acc-record');
   const set=open=>{b.setAttribute('aria-expanded',String(open));body.hidden=!open;r.classList.toggle('is-open',open);};
   set(i===0);b.addEventListener('click',()=>set(body.hidden));
  });
  const reveal=id=>{const t=id&&d.getElementById(id);const sec=t&&t.closest('.acc-section');if(sec&&sets.has(sec))sets.get(sec)(true);return t;};
  d.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(a)reveal(decodeURIComponent(a.getAttribute('href').slice(1)));});
  const fromHash=()=>{const t=reveal(decodeURIComponent(location.hash.slice(1)));if(t)requestAnimationFrame(()=>t.scrollIntoView());};
  addEventListener('hashchange',fromHash);if(location.hash)fromHash();

  // 下に固定：保存とLINE相談
  const save=main.querySelector('.campus-jumps .save-school'),line=main.querySelector('.consult-line-btn');
  if(save||line){
   const bar=d.createElement('div');bar.className='mobile-bar';
   if(save)bar.append(save.cloneNode(true));
   if(line){const l=line.cloneNode(true);l.className='mobile-bar-line';bar.append(l);}
   d.body.append(bar);d.dispatchEvent(new Event('lh:results'));
  }
 }

 // 地図：背景地図・ピンの操作は、スマホでは最初はたたむ
 const tools=d.querySelector('details.map-tools');
 if(tools&&small.matches)tools.open=false;
})();
