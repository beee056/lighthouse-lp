(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else api.mount(root.document,root.lhUniversityDB);})(globalThis,()=>{
 'use strict';
 const regions={
 'hokkaido-tohoku':['北海道・東北','北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県'],
 kanto:['関東','茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県'],
 chubu:['中部','新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県'],
 kinki:['近畿','滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県'],
 chugoku:['中国','鳥取県 島根県 岡山県 広島県 山口県'],
 shikoku:['四国','徳島県 香川県 愛媛県 高知県'],
 'kyushu-okinawa':['九州・沖縄','福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県']};
 const kanaGroups=['あ','か','さ','た','な','は','ま','や','ら','わ'];
 const kanaPattern=/^[ぁ-ゖー][ぁ-ゖー・a-z0-9 ]*$/u;
 const nameOrder=new Intl.Collator('ja',{numeric:true});
 const normalizeKana=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0x60));
 const headRow=s=>{
  const c=normalizeKana(s).normalize('NFD')[0]??'';
  return ['ぁあぃいぅうぇえぉお','かきくけこ','さしすせそ','たちっつてと','なにぬねの','はひふへほ','まみむめも','ゃやゅゆょよ','らりるれろ','ゎわゐゑをん'].findIndex(g=>c&&g.includes(c));
 };
 function validKana(schools,data){
  const entries=data?.readings;
  if(data?.schema!==1||!entries||Array.isArray(entries))return false;
  return Object.keys(entries).length===schools.length&&schools.every(s=>typeof entries[s.code]==='string'&&kanaPattern.test(entries[s.code])&&headRow(entries[s.code])>=0);
 }
 function filter(db,schools,group,{q='',pref='',operator='',confirmed=false,region='',kana='',readings={},saved=false,savedIds=new Set()}={}){
  const selected=kanaGroups.indexOf(kana);
  const found=db.find(schools,group,q,pref,readings).filter(s=>{
   if(operator&&s.operator!==operator)return false;
   if(Object.hasOwn(regions,region)&&!regions[region][1].split(' ').includes(s.prefecture))return false;
   if(confirmed&&!(group.get(s.code)||[]).length)return false;
   if(saved&&!savedIds.has(s.code))return false;
   if(selected>=0&&headRow(readings[s.code])!==selected)return false;
   return true;
  });
  const byName=(a,b)=>nameOrder.compare(readings[a.code]||a.name,readings[b.code]||b.name)||nameOrder.compare(a.name,b.name)||a.code.localeCompare(b.code);
  found.sort((a,b)=>Number(group.has(b.code))-Number(group.has(a.code))||(q?0:byName(a,b)));
  return found;
 }
 function searchURL(name){return 'https://www.google.com/search?q='+encodeURIComponent(name+' 総合型選抜 募集要項');}
 function mount(doc,db){
  const el=id=>doc.getElementById(id);
  const [q,pref,op,verified,saved,clear,cards,status,coverage,empty,more,kanaStatus]=['keyword','prefecture','operator','verifiedOnly','savedOnly','clearFilters','schoolCards','resultsStatus','coverage','empty','more','kana-status'].map(el);
  const win=doc.defaultView, initial=new URLSearchParams(win?.location?.search||'');if(initial.has('q'))q.value=initial.get('q').slice(0,60);
  const shortcuts=[...doc.querySelectorAll('[data-query]')],kanaButtons=[...doc.querySelectorAll('[data-kana]')],quickVerified=el('quickVerified');const page=18;
  const readSaved=()=>{try{const value=JSON.parse(win.localStorage.getItem('lh-school-shortlist-v1')||'[]');return new Set(Array.isArray(value)?value.filter(x=>typeof x==='string'&&/^F\d{12}$/.test(x)):[]);}catch{return new Set();}};
  let region=Object.hasOwn(regions,initial.get('region'))?initial.get('region'):'';
  let schools=[],group=new Map(),verifiedStatus='loading',limit=page,filterSignature='',kana='',readings={},savedIds=readSaved();
  saved.checked=initial.get('saved')==='1';verified.checked=initial.get('confirmed')==='1';
  const chips=el('activeFilters');
  function node(tag,value,cls){const e=doc.createElement(tag);if(value)e.textContent=value;if(cls)e.className=cls;return e;}
  function opt(select,value,text){const o=node('option',text||value);o.value=value;select.append(o);}
  function render(){
   if(!schools.length)return;
   const term=q.value.trim(),active=term||pref.value||op.value||verified.checked||region||kana||saved.checked;
   const found=filter(db,schools,group,{q:term,pref:pref.value,operator:op.value,confirmed:verifiedStatus==='ready'&&verified.checked,region,kana,readings,saved:saved.checked,savedIds});
   for(const b of kanaButtons)b.setAttribute('aria-pressed',String(b.dataset.kana===kana));
   const coverageShown=found.length.toLocaleString('ja-JP')+'校'+(found.length>limit?' · '+limit+'校を表示':'');
   status.textContent=coverageShown;
   const activeFilters=[[q,term,'キーワード'],[pref,pref.value,'都道府県'],[op,op.value,'設置区分'],[{id:'kana'},kana?kana+'行':'','頭文字'],[saved,saved.checked?'保存した大学だけ':'','保存'],[verified,verified.checked?'公式要項あり':'','公式要項'],[{id:'region'},region?regions[region][0]:'','エリア']].filter(x=>x[1]);
   const signature=JSON.stringify(activeFilters.map(([control,value])=>[control.id,value]));
   if(chips&&signature!==filterSignature){
    filterSignature=signature; chips.replaceChildren(); chips.hidden=!activeFilters.length;
    for(const [control,value,name] of activeFilters){
     const b=node('button',value,'active-filter'); b.type='button'; b.title=name+'の条件を外す'; b.setAttribute('aria-label',b.title+'：'+value);
     b.append(node('span','×','filter-x')); b.lastChild.setAttribute('aria-hidden','true');
     b.addEventListener('click',()=>{if(control.id==='region')region='';else if(control.id==='kana')kana='';else if(control===verified||control===saved)control.checked=false;else control.value='';limit=page;render();sync();(chips.querySelector('button')||q).focus();});
     chips.append(b);
    }
   }
   coverage.textContent=verifiedStatus==='ready'?'大学 '+schools.length+'校｜公式要項を確認済み '+group.size+'校の一部方式':verifiedStatus==='error'?'要項の掲載状況は取得できませんでした。大学一覧は利用できます。':'公式要項の掲載状況を読み込み中…';
   for(const example of shortcuts)example.hidden=Boolean(term);
   quickVerified.setAttribute('aria-pressed',String(verified.checked));
   empty.hidden=found.length>0;
   empty.textContent=saved.checked&&!savedIds.size?'まだ保存した大学はありません。条件を外して、候補を保存できます。':verified.checked?'該当する大学がありません。「公式要項あり」を外すと、未確認の大学も探せます。':'該当する大学がありません。頭文字や他の条件を減らしてみてください。';
   more.hidden=found.length<=limit;clear.hidden=!active;
   const frag=doc.createDocumentFragment();
   for(const s of found.slice(0,limit)){
    const li=node('li',null,'card'),a=node('a',s.name,'school-name');
    const detail='/universities/'+s.code+'.html';a.href=detail;
    const routes=group.get(s.code)||[];
    const newest=routes.slice().sort((a,b)=>b.entryYear-a.entryYear)[0];
    const yes=!!newest;
    const header=node('h3');header.append(a);
    const info=node('div',null,'directory-school');info.append(header,node('span',s.prefecture+'・'+s.operator,'subtle'));li.append(info);
    const adm=node('div',null,'directory-admissions');
    if(newest)adm.append(node('span',newest.entryYear+'年度','directory-year'),node('span',newest.route,'card-route'));
    else adm.append(node('span',verifiedStatus==='ready'?'公式要項は未確認':verifiedStatus==='error'?'要項状況を取得できません':'読み込み中','subtle'));li.append(adm);
    const bottom=node('div',null,'card-actions');
    const save=node('button','候補に保存','save-school');save.type='button';save.dataset.saveSchool=s.code;
    const action=node('a',yes?'公式要項':'要項を検索',yes?'card-action direct':'card-action search');
    action.href=routes.length>1?detail+'#official':yes?newest.officialGuidelines:searchURL(s.name);
    if(routes.length<=1){action.target='_blank';action.rel='noopener noreferrer';}
    action.setAttribute('aria-label',s.name+'：'+action.textContent+(yes?'':'（Google検索）'));
    const directMap=node('a','地図','list-map-link');directMap.href='/universities/map.html?school='+s.code;
    bottom.append(action,directMap,save);
    li.append(bottom);frag.append(li);
   }
   cards.replaceChildren(frag);doc.dispatchEvent(new Event("lh:results"));
  }
  const sync=()=>{if(!win?.history||!win?.location)return;const u=new URL(win.location.href);for(const [k,v] of [['q',q.value.trim()],['pref',pref.value],['region',region],['type',op.value],['year',''],['kana',kana],['sort',''],['saved',saved.checked?'1':''],['confirmed',verified.checked?'1':'']]){if(v)u.searchParams.set(k,v);else u.searchParams.delete(k);}try{win.history.replaceState(null,'',u);}catch{}};
  const reset=()=>{region='';kana='';q.value=pref.value=op.value='';verified.checked=false;saved.checked=false;limit=page;render();sync();};
  q.addEventListener('input',()=>{limit=page;render();sync();});
  for(const e of [pref,op,verified,saved])e.addEventListener('change',()=>{if(e===pref&&pref.value)region='';limit=page;render();sync();});
  for(const b of kanaButtons)b.addEventListener('click',()=>{kana=b.dataset.kana;limit=page;render();sync();});
  doc.addEventListener('lh:shortlist-change',e=>{savedIds=new Set(Array.isArray(e.detail)?e.detail:[]);if(saved.checked){limit=page;render();}});
  clear.addEventListener('click',()=>{reset();q.focus();});
  quickVerified.addEventListener('click',()=>{verified.checked=!verified.checked;limit=page;render();sync();});
  more.addEventListener('click',()=>{const previous=limit;limit+=page;render();cards.children[previous]?.querySelector('.school-name')?.focus();});
  for(const b of shortcuts)b.addEventListener('click',()=>{reset();q.value=b.dataset.query;render();sync();q.focus();});
  if(!db){status.textContent='大学一覧を読み込めませんでした。';return;}
  db.loadMaster().then(d=>{
   schools=d.schools;
   const available=new Set(schools.map(s=>s.prefecture));
   for(const [label,names] of Object.values(regions)){
    const choices=names.split(' ').filter(p=>available.delete(p));
    if(choices.length){const g=node('optgroup');g.label=label;for(const p of choices)opt(g,p);pref.append(g);}
   }
   for(const p of available)opt(pref,p);
   if(Array.from(pref.options).some(x=>x.value===initial.get('pref')))pref.value=initial.get('pref');
   if(Array.from(op.options).some(x=>x.value===initial.get('type')))op.value=initial.get('type');
   for(const e of [q,pref,op,saved,...shortcuts])e.disabled=false;
   render();
   win.fetch('/universities/kana.json',{method:'GET',mode:'same-origin',redirect:'error',credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('kana');return r.json();}).then(data=>{
    if(!validKana(schools,data))throw Error('kana coverage');readings=data.readings;
    for(const b of kanaButtons)b.disabled=false;
    if(kanaGroups.includes(initial.get('kana')))kana=initial.get('kana');
    render();sync();
   }).catch(()=>{kanaStatus.hidden=false;kanaStatus.textContent='五十音のデータを読み込めませんでした。名前と他の条件では探せます。';});
  },()=>{
   status.textContent='大学データを読み込めませんでした。';empty.hidden=false;
   const a=node('a','全大学の一覧を開く');a.href='/universities/all.html';empty.replaceChildren(a);
  });
  db.loadAdmissions().then(d=>{
   group=db.bySchool(d.records);verifiedStatus='ready';
   verified.disabled=false;quickVerified.disabled=false;
   render();
  },()=>{verifiedStatus='error';render();});
 }
 return {filter,mount,searchURL,headRow,validKana,normalizeKana,kanaGroups};
});
