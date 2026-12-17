"use strict";
(()=>{
 const KEY="lh-school-shortlist-v1", valid=x=>/^F\d{12}$/.test(x), max=12;
 const el=(n,t,c)=>{const e=document.createElement(n);if(t!==undefined)e.textContent=t;if(c)e.className=c;return e};
 const link=(t,href)=>{const a=el("a",t);a.href=href;return a};
 const read=()=>{try{return [...new Set(JSON.parse(localStorage.getItem(KEY)||"[]").filter(valid))].slice(0,max)}catch{return []}};
 const track=(n,p)=>{try{if(typeof window.gtag==="function")window.gtag("event",n,p||{})}catch{}};
 const LINE_ID="@331bezuy", lineUrl=text=>"https://line.me/R/oaMessage/"+LINE_ID+"/?"+encodeURIComponent(text);
 const sharedParam=new URLSearchParams(location.search).get("s");
 let ids=read(), storeOK=true, selections=[], db, pane=document.getElementById("saved-list"), status=document.getElementById("saved-status");
 const shared=pane&&sharedParam?[...new Set(sharedParam.split(",").filter(valid))].slice(0,max):null, view=()=>shared||ids;
 const live=el("span",undefined,"global-live");live.setAttribute("role","status");document.body.append(live);
 const toast=el("div",undefined,"saved-toast");toast.hidden=true;toast.setAttribute("aria-hidden","true");document.body.append(toast);
 let toastTimer;const notify=message=>{live.textContent=message;toast.textContent=message;toast.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.hidden=true,2800);};
 const paint=()=>{for(const b of document.querySelectorAll("[data-save-school]")){const on=ids.includes(b.dataset.saveSchool);b.hidden=false;b.setAttribute("aria-pressed",String(on));b.textContent=on?"✓ 保存済み":"＋ 候補に保存";}for(const x of document.querySelectorAll("[data-saved-count]")){x.hidden=!ids.length;x.textContent=ids.length}};
 const write=()=>{try{localStorage.setItem(KEY,JSON.stringify(ids));return true}catch{storeOK=false;return false}};
 document.addEventListener("click",e=>{
  const b=e.target.closest("[data-save-school]");if(!b||!valid(b.dataset.saveSchool))return;
  const id=b.dataset.saveSchool,on=ids.includes(id);
  if(!on&&ids.length===max){notify("保存は12校までです。");return}
  ids=on?ids.filter(x=>x!==id):[...ids,id];track(on?"unsave_school":"save_school",{school_code:id});
  notify((on?"候補から外しました":"候補に保存しました")+(write()?"":"。このブラウザでは一時保存のみです。"));
  paint();document.dispatchEvent(new CustomEvent("lh:shortlist-change",{detail:ids.slice()}));if(db){selections=selections.filter(x=>view().includes(x));render();document.querySelector(".saved-action a")?.focus();}
 });
 window.addEventListener("storage",e=>{if(e.key===KEY){ids=read();selections=selections.filter(x=>view().includes(x));paint();document.dispatchEvent(new CustomEvent("lh:shortlist-change",{detail:ids.slice()}));if(db)render();}});
 document.addEventListener("lh:results",paint);
 document.addEventListener("click",e=>{const a=e.target.closest("[data-line-consult]");if(a)track("line_consult",{page_path:location.pathname});});
 function render(){
  const list=view();pane.replaceChildren();status.textContent=shared?"共有された候補："+list.length+"校。2〜3校を選ぶと比較できます。":ids.length?ids.length+"校を保存済み。2〜3校を選ぶと比較できます。":"まだ保存した大学はありません。大学一覧・地図・詳細から候補を保存できます。";
  if(!storeOK)status.textContent+=" このブラウザでは閉じると保存できません。";
  if(shared){const bar=el("div",undefined,"saved-shared");const all=el("button","すべて自分の候補に保存","saved-export-btn");all.type="button";all.addEventListener("click",()=>{const add=list.filter(x=>!ids.includes(x));ids=[...ids,...add].slice(0,max);notify(write()?"候補に保存しました":"このブラウザでは一時保存のみです。");track("save_shared",{count:add.length});paint();});bar.append(all,link("自分の候補を見る","/universities/saved.html"));pane.append(bar);}
  if(!list.length)return;
  const panel=el("section",undefined,"compare-panel");panel.setAttribute("aria-label","比較表");pane.append(panel);
  const selection=el("section",undefined,"shortlist-selection"),grid=el("ul",undefined,"shortlist-grid");selection.append(el("h2","比較する大学を選ぶ"),grid);pane.append(selection);
  for(const id of list){
   const school=db.schools.get(id);if(!school)continue;
   const li=el("li",undefined,"shortlist-card"),label=el("label",undefined,"compare-choice"), input=el("input");input.type="checkbox";input.checked=selections.includes(id);input.setAttribute("aria-label",school.name+"を比較");
   input.addEventListener("change",()=>{if(input.checked&&selections.length>=3){input.checked=false;live.textContent="一度に比較できるのは3校までです。";return}selections=input.checked?[...selections,id]:selections.filter(x=>x!==id);compare();});
   label.append(input,el("span","比較する"));const save=el("button","候補に保存","save-school");save.type="button";save.dataset.saveSchool=id;
   const b=el("h2");b.append(link(school.name,"/universities/"+id+".html"));li.append(el("p",school.prefecture+"・"+school.operator,"subtle"),b,label,save);grid.append(li);
  }
  const tools=el("div",undefined,"saved-export");
  const csv=el("button","保存した大学をCSVで保存","saved-export-btn");csv.type="button";csv.addEventListener("click",()=>{exportCsv();track("export_csv",{page_path:location.pathname});});
  const pr=el("button","印刷・PDF保存","saved-export-btn");pr.type="button";pr.addEventListener("click",()=>{track("print",{page_path:location.pathname});window.print();});
  const share=el("button",navigator.share?"共有する":"共有リンクをコピー","saved-export-btn");share.type="button";share.addEventListener("click",shareList);
  const names=list.map(id=>db.schools.get(id)?.name).filter(Boolean);
  const line=link("LINEで無料受験相談",lineUrl("保存した大学について相談したいです。\n"+names.join("、")));line.className="saved-export-btn saved-line";line.target="_blank";line.rel="noopener noreferrer";line.dataset.lineConsult="";
  tools.append(share,line,csv,pr);pane.append(tools);
  compare();paint();
 }
 function exportCsv(){
  const q=v=>'"'+String(v??"").replace(/"/g,'""')+'"';
  const rows=[["大学","都道府県","設置","キャンパス・所在地","確認済みの方式（"+(db.cohort||"")+"年4月入学）","公式要項","詳細ページ"]];
  for(const id of view()){
   const s=db.schools.get(id);if(!s)continue;
   const main=[...new Set(db.points.filter(p=>p.school===id).map(p=>p.campus||p.address).filter(Boolean))];
   const cur=(db.bySchool.get(id)||[]).filter(r=>r.entryYear===db.cohort&&r.entryMonths.includes(4));
   rows.push([s.name,s.prefecture,s.operator,main.join(" / "),[...new Set(cur.map(r=>r.scope+" "+r.route))].join(" / "),[...new Set(cur.map(r=>r.officialGuidelines).filter(Boolean))].join(" "),location.origin+"/universities/"+id+".html"]);
  }
  const url=URL.createObjectURL(new Blob(["\ufeff"+rows.map(r=>r.map(q).join(",")).join("\r\n")+"\r\n"],{type:"text/csv;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="保存した大学.csv";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 async function shareList(){
  const url=location.origin+"/universities/saved.html?s="+view().join(",");track("share_shortlist",{count:view().length});
  if(navigator.share){try{await navigator.share({title:"保存した大学",url});return}catch(e){if(e&&e.name==="AbortError")return}}
  try{await navigator.clipboard.writeText(url);notify("共有リンクをコピーしました")}catch{window.prompt("このリンクを送ってください",url)}
 }
 function compare(){
  const host=pane.querySelector(".compare-panel");host.replaceChildren();
  const choices=selections.map(id=>({id,school:db.schools.get(id)})).filter(x=>x.school);
  const title=el("h2","大学比較");title.id="compare-heading";
  const summary=el("p",choices.length<2?(choices.length===1?"あと1校選ぶと横に比べられます。":"下の候補から2〜3校を選んでください。"):"選択中："+choices.length+"校。スマホでは表を横にスクロールできます。","compare-summary");summary.id="compare-scroll-hint";
  host.append(title,summary);
  if(!choices.length)return;
  function info({id,school}){
   const locs=db.points.filter(p=>p.school===id);
   const main=[...new Set(locs.map(p=>p.campus||p.address).filter(Boolean))];
   const online=db.reviews?.[id]?.online;
   const records=db.bySchool.get(id)||[];
   const current=records.filter(r=>r.entryYear===db.cohort&&r.entryMonths.includes(4));
   return {id,school,main,online,records,current};
  }
  const data=choices.map(info), wrap=el("div",undefined,"compare-overflow"), table=el("table",undefined,"school-comparison");
  wrap.setAttribute("tabindex","0");wrap.setAttribute("role","region");wrap.setAttribute("aria-labelledby","compare-heading");wrap.setAttribute("aria-describedby","compare-scroll-hint");
  const caption=el("caption","保存した大学の比較","visually-hidden");table.append(caption);
  table.dataset.schoolCount=String(data.length);
  const columns=el("colgroup");columns.append(el("col",undefined,"compare-label-col"));
  for(const o of data)columns.append(el("col",undefined,"compare-school-col"));
  table.append(columns);
  const head=el("thead"), header=el("tr"), first=el("th","比較項目");first.scope="col";header.append(first);
  for(const o of data){const th=el("th");th.scope="col";th.append(link(o.school.name,"/universities/"+o.id+".html"));header.append(th);}
  head.append(header);table.append(head);
  const body=el("tbody");
  function row(label,write){
   const tr=el("tr"),th=el("th",label);th.scope="row";tr.append(th);
   for(const o of data){const td=el("td");write(td,o);tr.append(td);}
   body.append(tr);
  }
  row("所在地・設置",(td,o)=>{td.textContent=o.school.prefecture+"・"+o.school.operator;});
  row("主なキャンパス",(td,o)=>{
   if(o.online){td.textContent=o.online;return;}
   if(!o.main.length){td.textContent=db.campusesLoaded?"掲載地点なし":"所在地データを取得できません";return;}
   const list=el("ul");for(const x of o.main.slice(0,3))list.append(el("li",x));td.append(list);
   if(o.main.length>3)td.append(el("small","ほか"+(o.main.length-3)+"地点"));
  });
  row("確認済みの入試方式",(td,o)=>{
   if(!db.admissionsLoaded){td.textContent="要項の掲載状況を取得できません";return;}
   if(!o.current.length){
    td.textContent=db.cohort?db.cohort+"年4月入学の要項は未確認":"公式要項は未確認";
    return;
   }
   const distinct=[...new Set(o.current.map(r=>r.route))];
   const list=el("ul");for(const route of distinct.slice(0,2))list.append(el("li",route));td.append(list);
   td.append(el("small",db.cohort+"年4月入学"+(distinct.length>2?" · ほか"+(distinct.length-2)+"方式":" · 確認済みの範囲")));
  });
  row("さらに調べる",(td,o)=>{
   const actions=el("div",undefined,"compare-links"),path="/universities/"+o.id+".html";
   actions.append(link("大学の詳細",path),link("募集要項",path+"#official"),link("地図","/universities/map.html?school="+o.id));td.append(actions);
  });
  table.append(body);wrap.append(table);host.append(wrap);
 }

 paint();
 if(pane){
  selections=view().slice(0,3);const get=p=>fetch(p).then(r=>{if(!r.ok)throw Error();return r.json()});
  Promise.all([get("/university-master.json"),get("/admissions-reviewed.json").catch(()=>null),get("/universities/campuses.json").catch(()=>null)]).then(([a,b,c])=>{
   const bySchool=new Map(),cohorts=new Map();
   for(const rec of b?.records??[]){
    if(!bySchool.has(rec.schoolCode))bySchool.set(rec.schoolCode,[]);
    bySchool.get(rec.schoolCode).push(rec);
    if(rec.entryMonths.includes(4)){
     if(!cohorts.has(rec.entryYear))cohorts.set(rec.entryYear,new Set());
     cohorts.get(rec.entryYear).add(rec.schoolCode);
    }
   }
   const cohort=[...cohorts].sort((a,b)=>b[1].size-a[1].size||b[0]-a[0])[0]?.[0];
   db={schools:new Map(a.schools.map(s=>[s.code,s])),bySchool,admissionsLoaded:!!b,campusesLoaded:!!c,cohort,points:c?.points??[],reviews:c?.reviews};render();
  }).catch(()=>{status.textContent="大学データを読み込めませんでした。ページを更新してください。"});
 }
})();
