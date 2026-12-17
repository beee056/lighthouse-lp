"use strict";
(()=>{
 const root=document.querySelector(".global-head");if(!root)return;
 const details=root.querySelector(".global-menu"),summary=details.querySelector("summary"),search=details.querySelector(".global-search"),field=document.createElement("input"),matches=details.querySelector(".global-matches"),note=details.querySelector(".global-hint");
 const same=()=>{for(const a of root.querySelectorAll("a[href]")){
  const target=new URL(a.href,location.origin),path=p=>p==="/index.html"?"/":p;const here=path(target.pathname)===path(location.pathname)&&target.hash===location.hash;
  if(here)a.setAttribute("aria-current","page");else a.removeAttribute("aria-current");
 }};
 same();addEventListener("hashchange",same);
 document.addEventListener("click",e=>{if(details.open&&!details.contains(e.target))details.open=false;});
 document.addEventListener("keydown",e=>{if(e.key==="Escape"&&details.open){details.open=false;summary.focus();}});
 root.addEventListener("click",e=>{if(e.target.closest("a"))details.open=false;});
 const norm=s=>String(s||"").normalize("NFKC").toLowerCase().replace(/慶応/g,"慶應").trim();
 let schools,requested=false;
 const draw=()=>{
  const q=norm(field.value);matches.replaceChildren();if(!q){note.textContent="";return;}
  if(!schools){note.textContent=requested?"大学名を読み込み中…":"大学名の読み込みに失敗しました。大学一覧を開けます。";return;}
  const all=schools.filter(x=>norm(x.name+(x.code==="F113310102984"?" SFC 慶應SFC":"")+(x.name==="国際基督教大学"?" ICU":"")).includes(q)).sort((a,b)=>Number(norm(b.name).startsWith(q))-Number(norm(a.name).startsWith(q))||a.name.localeCompare(b.name,"ja"));
  note.textContent=all.length?all.length+"校。候補を選ぶと大学詳細へ。":"一致する大学がありません。別の表記を試してください。";
  for(const x of all.slice(0,7)){
   const li=document.createElement("li"),a=document.createElement("a"),pref=document.createElement("small");a.href="/universities/"+x.code+".html";a.textContent=x.name;pref.textContent=x.prefecture;a.append(pref);li.append(a);matches.append(li);
  }
  if(all.length>7){const li=document.createElement("li"),a=document.createElement("a");a.href="/universities/index.html?q="+encodeURIComponent(field.value.trim());a.textContent="該当する大学をまとめて見る →";li.append(a);matches.append(li);}
 };
 const load=()=>{if(schools||requested)return;requested=true;fetch("/university-master.json").then(r=>{if(!r.ok)throw Error();return r.json()}).then(j=>{schools=j.schools;}).catch(()=>{}).finally(()=>{requested=false;draw()});};
 field.id="global-school";field.type="search";field.placeholder="例：文教大学、SFC";field.autocomplete="off";field.maxLength=50;details.querySelector(".global-field").append(field);search.hidden=false;field.addEventListener("input",()=>{load();draw()});field.addEventListener("focus",load);
 field.addEventListener("keydown",e=>{if(e.key==="ArrowDown"||e.key==="Enter"){const first=matches.querySelector("a");if(first){e.preventDefault();e.key==="Enter"?first.click():first.focus();}}});
})();
