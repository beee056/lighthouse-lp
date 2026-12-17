import {LIMIT,KINDS,visibleDate,makePlan,toGoogle,toIcs,calendarRevision} from './calendar-core.mjs';
const api='/api/admission-calendar', $=sel=>document.querySelector(sel);
const params=new URL(location.href).searchParams;
const layout=$('#cal-layout'),picker=$('#cal-picker'),select=$('#cal-school'),options=$('#cal-options'),
  selection=$('#cal-selection'), pane=$('#cal-events'), action=$('#cal-actions'), progress=$('#cal-progress'),status=$('#cal-status');
const picks=new Map();
let catalog,revision,saved=null,auth=false,available=false,confirming=false,busy=false;
const el=(tag,text='',cls='')=>{const e=document.createElement(tag);if(text)e.textContent=text;if(cls)e.className=cls;return e};
function link(label,href,ext=false){
  const a=el('a',label);a.href=href;if(ext){a.target='_blank';a.rel='noopener noreferrer';}return a;
}
function button(label,fn,cls='cal-action'){const b=el('button',label,cls);b.type='button';b.addEventListener('click',fn);return b;}
const short=(r)=>r.school+' '+r.scope+' '+r.route;
const copy=()=>[...picks].map(([id,days])=>({id,days:[...days]}));
function stash(){
  try{localStorage.setItem('admissions-calendar-draft',JSON.stringify({picks:copy(),school:select.value}))}catch{}
}
function download(name,text,type){try{if(typeof window.gtag==='function')window.gtag('event',name.endsWith('.ics')?'export_ics':'export_csv',{page_path:location.pathname})}catch{}
  const bom=type==='text/csv'?'\ufeff':'';
  const url=URL.createObjectURL(new Blob([bom+text],{type:type+';charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function toCsv(events){
  const q=v=>'"'+String(v??'').replace(/"/g,'""')+'"';
  const rows=[['日付','種類','大学','内容','学部・学科','メモ','公式資料']];
  for(const e of events)rows.push([visibleDate(e.when),KINDS[e.kind],e.school,e.label,e.scopes.join('／'),e.note||'',e.source]);
  return rows.map(r=>r.map(q).join(',')).join('\r\n')+'\r\n';
}
function setStatus(t){status.textContent=t||'';}
function displayEvents(plan){
  pane.replaceChildren();
  const group=new Map();
  for(const o of plan.overlaps){
    pane.append(el('p',visibleDate(o.day)+'は '+o.schools.join(' と ')+' の試験日が同じです。会場・時刻を確認してください。','cal-alert'));
  }
  for(const r of plan.coverage.filter(r=>r.missing.length)){
    const p=el('p',r.school+' '+r.route+'：'+r.missing.join(' '),'cal-alert');
    p.append(' ',link('公式要項',r.guidelines,true));pane.append(p);
  }
  for(const e of plan.events){
    const mon=e.when.slice(0,7);
    if(!group.has(mon)){const [y,m]=mon.split('-');pane.append(el('h3',y+'年'+Number(m)+'月','cal-month'));
      const list=el('ol','','cal-events');pane.append(list);group.set(mon,list);}
    const li=el('li','','cal-event'),date=el('time',visibleDate(e.when),'cal-date'),body=el('div'),title=el('h4');
    date.dateTime=e.when;title.append(el('span',KINDS[e.kind],'cal-tag '+e.kind),document.createTextNode(e.school+' '+e.label));
    body.append(title,el('p',e.scopes.join('／')));
    if(e.note)body.append(el('p',e.note));
    const links=el('div','','cal-links');links.append(link('公式資料',e.source,true));
    if(saved||!available)links.append(link('Googleカレンダーに追加',toGoogle(e),true));
    body.append(links);li.append(date,body);group.get(mon).append(li);
  }
}
async function save(){
  if(busy)return;busy=true;render();
  try{
    const res=await fetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({picks:copy(),revision})});
    const value=await res.json();
    if(value.plan&&(res.status===201||res.status===409)){
      saved=value.plan;confirming=false;setStatus(res.status===201?'カレンダーを保存しました。':'すでに保存したカレンダーを表示しています。');
      try{localStorage.removeItem('admissions-calendar-draft')}catch{}
    }else if(value.error==='data_changed'){confirming=false;setStatus('日程データが更新されました。ページを開き直して確認してください。');}
    else if(res.status===401){auth=false;confirming=false;stash();setStatus('ログイン後に保存できます。');}
    else{setStatus(value.message||'保存できませんでした。選んだ方式は残しています。');}
  }catch{setStatus('通信できませんでした。もう一度お試しください。');}
  finally{busy=false;render();$('#cal-heading').scrollIntoView({block:'nearest'});}
}
function render({pickers=true}={}){
  action.replaceChildren();
  if(saved){
    layout.classList.add('is-saved');picker.hidden=true;$('#cal-heading').textContent='保存した日程';
    progress.textContent=saved.picks.length+'方式・'+saved.events.length+'件。作成時点の予定です。変更は大学の公式情報で確認してください。';
    displayEvents(saved);
    const dl=link('日程をダウンロード（.ics）',api+'/ics');dl.className='cal-action primary';dl.setAttribute('download','');
    const gg=link('Googleカレンダーで一括取り込み','https://calendar.google.com/calendar/u/0/r/settings/export',true);gg.className='cal-action';
    action.append(dl,gg,button('印刷・PDF保存',()=>window.print()),el('p','パソコン版Googleカレンダーの「インポート」でダウンロードしたファイルを選びます。1件ずつ追加することもできます。取り込んだ予定は自動更新されません。'));
    return;
  }
  if(pickers)renderPicks();
  progress.textContent=picks.size+' / '+LIMIT+'方式';
  pane.replaceChildren();
  let plan;
  try{plan=makePlan(copy(),catalog);}catch{pane.append(el('p',picks.size?'候補日から受験日を選んでください。':'入試方式を選ぶと日程がここに出ます。','cal-muted'));}
  if(!plan||confirming&&!available)return;
  displayEvents(plan);
  if(!available){
    const out={...plan,createdAt:plan.createdAt||Date.now()};
    action.append(button('カレンダーに取り込む（.ics）',()=>download('受験カレンダー.ics',toIcs(out),'text/calendar'),'cal-action primary'),
      button('一覧をCSVで保存',()=>download('受験カレンダー.csv',toCsv(out.events),'text/csv'),'cal-action'),
      button('印刷・PDF保存',()=>window.print()),
      el('p','選んだ方式はこの端末のブラウザに残ります。.ics はGoogleカレンダーやiPhoneのカレンダーに取り込めます。'));
    return;
  }
  if(!auth){const a=link('初回の保存に進む','/signin-with-chatgpt?return_to=%2Funiversities%2Fcalendar.html');a.target='_top';a.className='cal-action primary';a.addEventListener('click',stash);action.append(a,el('p','無料のChatGPTアカウントでログイン。支払いはありません。'));return;}
  if(!confirming){action.append(button('この日程で保存する',()=>{confirming=true;render({pickers:false});action.querySelector('button')?.focus();},'cal-action primary'));return;}
  action.append(el('p','この内容で無料の1回分を使います。保存した日程は何度でも開けますが、方式は変更できません。'));
  const commit=button(busy?'保存中…':'無料枠で確定',save,'cal-action primary');commit.disabled=busy;
  action.append(commit,button('選び直す',()=>{if(!busy){confirming=false;render({pickers:false});}}));
}
function renderPicks(){
  options.replaceChildren();selection.replaceChildren();
  if(picks.size)selection.append(el('h3','選んだ方式','cal-choice-title'));
  const byId=new Map(catalog.schedules.map(r=>[r.id,r]));
  for(const [id] of picks){
    const row=el('div','','cal-selected');row.append(el('span',short(byId.get(id))),button('外す',()=>{if(busy)return;picks.delete(id);confirming=false;stash();render();}));
    selection.append(row);
  }
  for(const r of catalog.schedules.filter(r=>r.code===select.value)){
    const row=el('label','','cal-pick'), checkbox=el('input'),label=el('span');
    checkbox.type='checkbox';checkbox.checked=picks.has(r.id);checkbox.disabled=!checkbox.checked&&picks.size>=LIMIT;checkbox.id='route-'+r.id;
    label.append(el('strong',r.route),el('small',r.scope));row.append(checkbox,label);options.append(row);
    checkbox.addEventListener('change',()=>{
      if(busy)return;
      if(checkbox.checked&&picks.size<LIMIT)picks.set(r.id,[]);else picks.delete(r.id);
      confirming=false;stash();render();document.getElementById(checkbox.id)?.focus({preventScroll:true});
    });
    if(r.options.length&&picks.has(r.id)){
      const box=el('div','','cal-day');box.setAttribute('role','group');box.setAttribute('aria-label',r.scope+' '+r.route+' の試験日');
      box.append(el('p','受験予定日を選ぶ（複数選択可）'));
      if(r.choiceNote)box.append(el('p',r.choiceNote));
      const dayset=picks.get(r.id);
      r.options.forEach(d=>{
        const day=el('input');day.type='checkbox';day.checked=dayset.includes(d);
        const name=el('label');name.append(day,' ',visibleDate(d));box.append(name);
        day.addEventListener('change',()=>{
          if(busy)return;
          const days=picks.get(r.id);
          picks.set(r.id,day.checked?[...days,d]:days.filter(a=>a!==d));
          confirming=false;stash();render({pickers:false});
        });
      });
      options.append(box);
    }
  }
}
try{
  const [data,res]=await Promise.all([fetch('./calendar-data.json'),fetch(api,{cache:'no-store'}).catch(()=>null)]);
  if(!data.ok)throw new Error();catalog=await data.json();revision=await calendarRevision(catalog);
  auth=res?.ok===true;available=auth||res?.status===401;
  if(auth){saved=(await res.json()).plan;}
  const list=[...new Map(catalog.schedules.map(r=>[r.code,r.school]))].sort((a,b)=>a[1].localeCompare(b[1],'ja'));
  for(const [code,label] of list){const o=el('option',label);o.value=code;select.append(o);}
  const byId=new Map(catalog.schedules.map(r=>[r.id,r]));
  try{
    const local=JSON.parse(localStorage.getItem('admissions-calendar-draft')||'null');
    if(local){
      for(const p of local.picks.slice(0,LIMIT)){
        const r=byId.get(p.id);
        if(r)picks.set(r.id,[...new Set((p.days||[]).filter(d=>r.options.includes(d)))]);
      }
      if(list.some(([c])=>c===local.school))select.value=local.school;
    }
  }catch{}
  const incoming=byId.get(params.get('route'));
  if(incoming&&!saved&&picks.size<LIMIT){
    select.value=incoming.code;if(!picks.has(incoming.id))picks.set(incoming.id,[]);
  }
  select.addEventListener('change',()=>{if(!busy){stash();renderPicks();}});
  layout.hidden=false;
  setStatus(list.length+'校・'+catalog.schedules.length+'方式の日程を確認済み。日程未確認の方式は選択肢に出ません。');
  render();
}catch{setStatus('日程を読み込めませんでした。ページを開き直してください。');}
