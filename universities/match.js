"use strict";
(()=>{
 const fold=x=>String(x??"").normalize("NFKC").toLowerCase().replace(/慶応/g,"慶應");
 const family=x=>{const r=fold(x);
  if(/自己推薦/.test(r))return "self";
  if(/総合型|\bao\b|ao(?![a-z])/.test(r))return "comprehensive";
  if(/学校推薦|公募|指定校|推薦(?!者)|推薦枠/.test(r))return "recommendation";
  if(/一般|共通テスト利用|全学統一入(試|学試験)|統一入試/.test(r))return "general";
  return "";
 };
 const examples=[
  {keyword:"地域",route:"comprehensive",label:"地域課題 × 総合型"},
  {keyword:"建築",route:"general",label:"建築 × 一般"},
  {keyword:"看護",route:"recommendation",assessment:"essay",label:"看護 × 学校推薦・小論文"}
 ];
 const marks={interview:/面接/,presentation:/プレゼン|発表試験/,essay:/小論文/,practical:/実技/};
 function stated(raw,assessment){
  const parts=String(raw??"").split(/[。；;]/);
  return parts.some(s=>marks[assessment]?.test(s)&&!/(なし|行わない|実施しない|ではない|免除|を除く|場合がある|変更|替わ|または|又は|いずれか|選択)/.test(s));
 }
 function query(master,records,evidence,input){
  const schoolById=new Map(master.map(x=>[x.code,x]));
  const tokens=fold(input.keyword).trim().split(/\s+/).filter(Boolean);
  const candidates=[];
  for(const r of records){
   if(r.entryYear!==2027||!r.entryMonths.includes(4))continue;
   const s=schoolById.get(r.schoolCode);if(!s||(input.pref&&s.prefecture!==input.pref)||(input.route&&family(r.route)!==input.route))continue;
   const identity=s.code==="F113310102984"&&r.scope.includes("総合政策学部")&&r.scope.includes("環境情報学部")?s.name+" SFC 慶應SFC 湘南藤沢":s.name+(s.name==="国際基督教大学"?" ICU":"");
   const units=evidence[r.id]??[];
   const parts=units.length?units:[{unit:r.scope}];
   const qualified=[];
   for(const ev of parts){
    const title=fold(identity+" "+ev.unit);
    const matches=tokens.every(t=>title.includes(t)||fold(ev.cp).includes(t)||fold(ev.study?.text).includes(t));
    if(!matches)continue;
    const source=ev.assessment||ev.selection;
    const ok=input.assessment?Boolean(source&&stated(source,input.assessment)):true;
    const matchQuality=tokens.filter(t=>title.includes(t)).length;
    const clues=tokens.filter(t=>fold(ev.unit+" "+(ev.cp??"")+" "+(ev.study?.text??"")).includes(t));
    qualified.push({s,r,ev,ok,matchQuality,clues});
   }
   if(qualified.length)candidates.push(...qualified);
   else if(units.length&&tokens.every(t=>fold(identity+" "+r.scope).includes(t)))candidates.push({s,r,ev:{unit:r.scope},ok:!input.assessment,matchQuality:tokens.length,clues:[]});
  }
  candidates.sort((a,b)=>b.matchQuality-a.matchQuality||Number(Boolean(b.ev.cp||b.ev.study))-Number(Boolean(a.ev.cp||a.ev.study))||a.s.name.localeCompare(b.s.name,"ja")||a.ev.unit.localeCompare(b.ev.unit,"ja")||a.r.route.localeCompare(b.r.route,"ja"));
  return {hits:candidates.filter(x=>x.ok),unknown:candidates.filter(x=>!x.ok)};
 }
 function learningMatches(schools,catalog,opts,found){
  const terms=fold(opts.keyword).trim().split(/\s+/).filter(Boolean);
  if(!terms.length)return [];
  const roster=new Map(schools.map(s=>[s.code,s]));
  const exact=new Set(found.map(x=>x.s.code+"|"+fold(x.ev.unit).replace(/[ 　・]/g,"")));
  return (catalog??[]).flatMap(l=>{
   const s=roster.get(l.code);
   if(!s||(opts.pref&&s.prefecture!==opts.pref)||exact.has(l.code+"|"+fold(l.scope).replace(/[ 　・]/g,"")))return [];
   const relevant=fold(s.name+" "+l.scope+" "+l.topics);
   return terms.every(t=>relevant.includes(t))?[{...l,s}]:[];
  }).sort((a,b)=>a.s.name.localeCompare(b.s.name,"ja")||a.scope.localeCompare(b.scope,"ja"));
 }
 function presetStatus(master,records,byRecord,opts){
  const q=query(master,records,byRecord,opts);
  return {schools:new Set(q.hits.map(r=>r.s.code)).size,rows:q.hits.length};
 }
 if(typeof module!=="undefined"&&module.exports)module.exports={query,family,stated,examples,learningMatches,presetStatus};
 if(typeof document==="undefined")return;
 const $=id=>document.getElementById(id);
 const node=(tag,t,cls)=>{const e=document.createElement(tag);if(t)e.textContent=t;if(cls)e.className=cls;return e};
 const anchor=(t,u,outside=false)=>{const e=node("a",t);e.href=u;if(outside){e.target="_blank";e.rel="noopener noreferrer"}return e};
 const evidenceLine=(label,value)=>{const p=node("p",null,"match-evidence");p.append(node("strong",label+"　"),document.createTextNode(value));return p;};
 const form=$("match-form"),keyword=$("match-keyword"),pref=$("match-region"),status=$("match-status"),results=$("match-results"),more=$("match-more"),unknown=$("match-unknown");
 let data,learning=[],visible=12,last;
 const assessmentName={interview:"面接",presentation:"プレゼン",essay:"小論文",practical:"実技"};
 function card({s,r,ev,clues},assessment,other){
  const article=node("article",null,"match-card");
  const head=node("h3");head.append(anchor(s.name,"/universities/"+s.code+".html"));
  article.append(node("p",s.prefecture+" · "+s.operator,"match-meta"),head,node("p",ev.unit+"｜"+r.route,"match-route"));
  if(/^受付終了|^出願受付終了/.test(r.note??""))article.append(node("p","この方式は受付終了","match-meta"));
  if(clues.length)article.append(evidenceLine("照合した言葉",clues.join("・")));
  if(ev.cp)article.append(evidenceLine("学び方",ev.cp));
  else if(ev.study)article.append(evidenceLine("学び方",ev.study.text));
  if(assessment&&!other)article.append(evidenceLine(assessmentName[assessment]+"を照合",ev.assessment||ev.selection));
  else if(ev.assessment||ev.selection)article.append(evidenceLine("試験の内容",ev.assessment||ev.selection));
  if(ev.ap)article.append(evidenceLine("大学が求めること",ev.ap));
  if(other)article.append(node("p","この試験があるかは、掲載資料の概要だけでは判断できません。","match-meta"));
  if(r.note){const d=node("details");d.append(node("summary","出願前に確認すること"),node("p",r.note));article.append(d);}
  const links=node("div",null,"match-actions");links.append(anchor("公式募集要項",r.officialGuidelines,true));
  if(ev.cpSource)links.append(anchor("学部の方針",ev.cpSource,true));
  if(ev.study)links.append(anchor("公式カリキュラム",ev.study.url,true));
  links.append(anchor("大学の詳細","/universities/"+s.code+".html"));
  const b=node("button","候補に保存","save-school");b.type="button";b.dataset.saveSchool=s.code;links.append(b);
  article.append(links,node("p","募集要項の確認日 "+r.checkedAt,"match-meta"));
  return article;
 }
 function show(){
  if(!last)return;
  const {hits,unknown:other,assessment}=last;
  const count=new Set(hits.map(x=>x.s.code)).size;
  status.textContent=hits.length?count.toLocaleString("ja-JP")+"校・"+hits.length.toLocaleString("ja-JP")+"件の学部・方式": "確認済みの資料では一致する候補が見つかりませんでした。";
  results.replaceChildren(...hits.slice(0,visible).map(x=>card(x,assessment,false)));
  if(!hits.length){
   const p=node("p","該当する学部・方式が存在しないという意味ではありません。","match-empty");p.append(" ",anchor("大学一覧から探す","/universities/index.html"));results.append(p);
   if(last.assessment||last.route){
    const relax=node("button",last.assessment?"試験内容の指定を外す":"入試方式の指定を外す","match-relax");relax.type="button";
    relax.onclick=()=>{$(last.assessment?"match-assessment":"match-route").value="";run();};
    results.append(relax);
   }
  }
  const lr=$("match-learning"),list=$("match-learning-results");lr.hidden=hits.length>0||!last.learning.length;lr.open=!lr.hidden;list.replaceChildren();
  if(!lr.hidden){
   $("match-learning-label").textContent="学びの公式資料がある候補 "+last.learning.length+"件";
   for(const l of last.learning.slice(0,12)){
    const li=node("li");li.append(anchor(l.s.name+" "+l.scope,"/universities/"+l.code+".html#learning")," ",anchor("大学の公式図",l.url,true));list.append(li);
   }
  }
  more.hidden=visible>=hits.length;
  unknown.hidden=!assessment||!other.length;unknown.open=false;
  $("match-unknown-label").textContent=other.length+"件は、この試験があるか未確認（要項を開く）";
  $("match-unknown-results").replaceChildren();
  document.dispatchEvent(new Event("lh:results"));
 }
 unknown.addEventListener("toggle",()=>{
  if(!unknown.open||!last)return;
  const slot=$("match-unknown-results");if(slot.childElementCount)return;
  let n=0;const b=node("button","さらに確認する");b.type="button";
  function append(){
   b.remove();const add=last.unknown.slice(n,n+12);n+=add.length;slot.append(...add.map(x=>card(x,last.assessment,true)));if(n<last.unknown.length)slot.append(b);document.dispatchEvent(new Event("lh:results"));
  }
  b.onclick=append;append();
 });
 function run(){
  if(!data)return;
  const assessment=$("match-assessment").value,opts={assessment,keyword:keyword.value,pref:pref.value,route:$("match-route").value};
  if(!opts.keyword.trim()&&!opts.pref&&!opts.route&&!assessment){last=null;results.replaceChildren();more.hidden=true;unknown.hidden=true;$("match-learning").hidden=true;status.textContent="学びたいこと、入試方式、地域のどれかを選んでください。";keyword.focus();return;}
  const q=query(...data,opts);last={...q,assessment,learning:!q.hits.length?learningMatches(data[0],learning,opts,[...q.hits,...q.unknown]):[]};visible=12;show();$("match-title").focus({preventScroll:false});
 }
 form.addEventListener("submit",e=>{e.preventDefault();run();});
 more.onclick=()=>{if(!last)return;const n=visible;visible+=12;show();results.children[n]?.querySelector("a")?.focus();};
 function renderPresets(){
  const host=$("match-example-buttons");
  for(const x of examples){
   const {schools}=presetStatus(...data,x);
   if(schools<3)continue;
   const b=node("button",x.label);b.type="button";
   b.append(node("small",schools+"校"));
   b.setAttribute("aria-label",x.label+"、"+schools+"校");
   b.onclick=()=>{keyword.value=x.keyword;pref.value="";$("match-route").value=x.route;$("match-assessment").value=x.assessment||"";run();};
   host.append(b);
  }
  $("match-examples").hidden=!host.childElementCount;
 }
 const fetchJson=async p=>{const r=await fetch(p);if(!r.ok)throw Error(p);return r.json();};
 Promise.all([fetchJson("/university-master.json"),fetchJson("/admissions-reviewed.json"),fetchJson("/universities/match-evidence.json")])
 .then(([{schools},{records},{schema,byRecord,learningCatalog}])=>{
  if(schema!==1||!schools?.length||!records?.length||!byRecord)throw Error("data");
  data=[schools,records,byRecord];learning=learningCatalog??[];
  const cohort=records.filter(r=>r.entryYear===2027&&r.entryMonths.includes(4));
  $("match-coverage-text").textContent="大学一覧は全国"+schools.length.toLocaleString("ja-JP")+"校。ここで検索できるのは、2027年4月入学の正式な募集要項を確認した"+new Set(cohort.map(r=>r.schoolCode)).size.toLocaleString("ja-JP")+"校の一部学部・方式（"+cohort.length.toLocaleString("ja-JP")+"件の募集区分）です。";
  const prefs="北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県".split(" ");
  for(const v of prefs)pref.append(new Option(v,v));$("match-submit").disabled=false;renderPresets();status.textContent="条件を選ぶと、根拠のある候補を表示します。";
 }).catch(()=>{status.textContent="資料を読み込めませんでした。ページを再読み込みするか、大学一覧を開いてください。";results.replaceChildren(anchor("大学一覧を開く","/universities/index.html"));});
})();
