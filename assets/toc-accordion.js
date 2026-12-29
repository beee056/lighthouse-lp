/* 目次と見出しごとの開閉 (2026-12-29)。JSが動かないときは全部開いたまま */
(function(){
  var secs=[].slice.call(document.querySelectorAll('section[data-acc]'));
  if(!secs.length) return;
  var items=[], n=0;
  function isHead(el){return el.nodeType===1&&(el.tagName==='H2'||el.classList.contains('chapter-header')||!!el.querySelector('h2'));}
  secs.forEach(function(sec){
    [].slice.call(sec.querySelectorAll('h2')).forEach(function(h2){
      var head=h2.parentElement.classList.contains('chapter-header')?h2.parentElement:h2;
      var parent=head.parentElement, body=[], s=head.nextSibling;
      while(s){ if(s.nodeType===1&&isHead(s)) break; body.push(s); s=s.nextSibling; }
      if(!body.some(function(x){return x.nodeType===1;})) return;
      n++; var id='sec-'+n, bid='sec-'+n+'-body';
      var wrap=document.createElement('div'); wrap.className='lh-acc-body'; wrap.id=bid;
      parent.insertBefore(wrap,body[0]); body.forEach(function(x){wrap.appendChild(x);});
      var title=h2.getAttribute('data-toc')||h2.textContent.replace(/\s+/g,''); // 目次は句読点・です/ますなし(2026-12-29 YUTO)
      head.id=head.id||id; head.classList.add('lh-acc-head');
      head.setAttribute('role','button'); head.setAttribute('tabindex','0');
      head.setAttribute('aria-controls',bid);
      var ico=document.createElement('span'); ico.className='lh-acc-ico'; ico.setAttribute('aria-hidden','true'); head.appendChild(ico);
      var more=document.createElement('span'); more.className='lh-acc-more'; more.textContent='タップして読む'; head.appendChild(more);
      var it={sec:sec,head:head,body:wrap,title:title};
      items.push(it); set(it,false);
      head.addEventListener('click',function(e){ if(e.target.closest('a')) return; set(it,head.getAttribute('aria-expanded')!=='true'); });
      head.addEventListener('keydown',function(e){ if(e.key==='Enter'||e.key===' '){e.preventDefault(); head.click();} });
    });
  });
  function set(it,open){
    it.head.setAttribute('aria-expanded',open?'true':'false');
    if(open) it.body.removeAttribute('hidden'); else it.body.setAttribute('hidden','');
    var anyOpen=items.some(function(x){return x.sec===it.sec&&x.head.getAttribute('aria-expanded')==='true';});
    it.sec.classList.toggle('lh-acc-closed',!anyOpen);
    if(open) window.dispatchEvent(new Event('scroll'));
  }
  // 目次
  var slot=document.querySelector('[data-toc]');
  if(slot&&items.length){
    var h='<div class="lh-toc-in"><p class="lh-toc-title">目次</p><ol>';
    items.forEach(function(it){ h+='<li><a href="#'+it.head.id+'">'+it.title.replace(/[&<>]/g,'')+'</a></li>'; });
    h+='</ol>'+(slot.getAttribute('data-cta')||'')+'</div>';
    slot.innerHTML=h;
    slot.addEventListener('click',function(e){
      var a=e.target.closest('a[href^="#sec-"]'); if(!a) return;
      var it=items.filter(function(x){return '#'+x.head.id===a.getAttribute('href');})[0];
      if(it){ e.preventDefault(); set(it,true); it.head.scrollIntoView({behavior:'smooth',block:'start'}); history.replaceState(null,'','#'+it.head.id); }
    });
  }
  // URLの#で開く
  if(location.hash){ var t=document.getElementById(location.hash.slice(1)); if(t){ items.forEach(function(it){ if(it.head===t||it.body.contains(t)) set(it,true); }); } }
})();
