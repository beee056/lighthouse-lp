"use strict";
(() => {
 const PREFS="北海道 青森県 岩手県 宮城県 秋田県 山形県 福島県 茨城県 栃木県 群馬県 埼玉県 千葉県 東京都 神奈川県 新潟県 富山県 石川県 福井県 山梨県 長野県 岐阜県 静岡県 愛知県 三重県 滋賀県 京都府 大阪府 兵庫県 奈良県 和歌山県 鳥取県 島根県 岡山県 広島県 山口県 徳島県 香川県 愛媛県 高知県 福岡県 佐賀県 長崎県 熊本県 大分県 宮崎県 鹿児島県 沖縄県".split(" ");
 const RAD=Math.PI/180, SIZE=40, MAX_LAT=65;
 const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
 const distance=(a,b)=>{
 const d=(b.lat-a.lat)*RAD,m=(b.lon-a.lon)*RAD;
 const h=Math.sin(d/2)**2+Math.cos(a.lat*RAD)*Math.cos(b.lat*RAD)*Math.sin(m/2)**2;
 return 6371.0088*2*Math.asin(Math.sqrt(clamp(h,0,1)));
 };
 const xy=(lon,lat)=>[SIZE*(lon-135),-SIZE*Math.log(Math.tan(Math.PI/4+clamp(lat,-MAX_LAT,MAX_LAT)*RAD/2))/RAD];
 const lonlat=(x,y)=>({lon:135+x/SIZE,lat:(2*Math.atan(Math.exp(-y/SIZE*RAD))-Math.PI/2)/RAD});
 const norm=(value)=>String(value||"").normalize("NFKC").toLowerCase().replace(/慶応/g,"慶應").trim();
 const directions=(p)=>"https://www.google.com/maps/dir/?"+new URLSearchParams({api:"1",destination:Number.isFinite(p.lat)?p.lat+","+p.lon:p.address,travelmode:"transit"}).toString();
 const visible=(p,id,name,query,pref,only,has)=>!((pref&&p.pref!==pref)||(only&&!has)||(id&&p.school!==id))&&query.every(q=>norm(name+" "+p.campus+" "+p.address+(p.campus?.includes("湘南藤沢")?" SFC":"")).includes(q));
 if(typeof module!=="undefined"&&module.exports)module.exports={distance,xy,lonlat,norm,directions,visible};
 if(typeof window==="undefined")return;
 const $=id=>document.getElementById(id), NS="http://www.w3.org/2000/svg";
 const select=$("campus-region"),key=$("campus-keyword"),kind=$("official-campus-only"),radius=$("radius"),svg=$("campus-map"),ground=$("map-ground"),pins=$("map-pins");
 const list=$("campus-list"),stats=$("campus-results-state"),more=$("campus-more"),prompt=$("origin-status"),pick=$("pick-origin"),clear=$("clear-origin");
 const pageParams=new URLSearchParams(location.search), geo=window.MapOrientation, camera=window.MapBasemap, nearby=window.MapNearby, track=window.MapRail;
 const stationLayer=$("map-stations"),stationStatus=$("map-station-status");
 const railPaths=[$("map-rail-local"),$("map-rail-fast")],railCache={},railPending=new Set();let railFrame=0,railKey="";
 function queueRail(){
  if(!railFrame)railFrame=requestAnimationFrame(()=>{railFrame=0;paintRail();});
 }
 function getRail(tier){
  if(railCache[tier]||railPending.has(tier))return;
  railPending.add(tier);
  fetchJson("/universities/railways-2025-"+tier+".json").then(raw=>{
   if(raw.schema!==1||raw.tier!==tier||!Array.isArray(raw.arcs)||raw.arcs.length<500)throw Error("Railway data");
   railCache[tier]=track.decode(raw);queueRail();
  }).catch(()=>{railCache[tier]="unavailable";queueRail();}).finally(()=>railPending.delete(tier));
 }
 function paintRail(){
  if(!box||!svg.clientWidth)return;
  const close=box.w<=105;getRail("overview");if(close)getRail("detail");
  const detail=close&&railCache.detail&&railCache.detail!=="unavailable";
  const asset=detail?railCache.detail:railCache.overview;
  if(!asset||asset==="unavailable"){
   $("map-railways").dataset.state=asset==="unavailable"?"unavailable":"loading";return;
  }
  const key=detail?[box.x,box.y,box.w,box.h].map(v=>v.toFixed(3)).join(":"):"overview";
  if(key===railKey)return;
  railKey=key;
  const paths=track.region(asset,box);
  $("map-railways").dataset.state=detail?"detail":"overview";
  paths.forEach((d,i)=>railPaths[i].setAttribute("d",d));
 }
 const pinSelected=$("map-pin-selected"),clearPins=$("map-clear-pins"),PIN_KEY="lighthouse-map-pins-v1";
 const pinned=new Set();let comparison=null,stationPicked=null,stationFrame=0,stationMarkersKey="",campusOccupied=[];
 const detailLayer=$("map-admin"), labelLayer=$("map-labels"), centerName=$("map-center-name");
 const raster=$("map-raster"), mapWindow=svg.closest(".map-window");
 const layerButtons=[...document.querySelectorAll("[data-map-layer]")], rasterNote=$("map-raster-state"), attribution=$("map-attribution");
 let mode="simple",rasterLocked=false,requestTimer=0,rasterKey="",rasterRun=0,wheelFrame=0,wheelQueue=[];
 const layerCredits={modis:"NASA LP DAAC・USGS EROS（世界衛星モザイク画像）",lndst:"Landsat8画像（GSI, TSIC, GEO Grid/AIST）、Landsat8画像（courtesy of the U.S. Geological Survey）、海底地形（GEBCO）",seamlessphoto:"空中写真ほか。Landsat-8（NASA / USGS）、GRUS画像（© Axelspace）を一部に使用。",std:"海底地形：GEBCO Digital Atlas, BODC / IHO (2003)・海上保安庁許可第292502号。海岸線：Vector Map Level 0 (VMAP0), NIMA / USGS, 1997。"};

 const overview=$("map-overview"), overviewBox=$("map-overview-window"), overviewCenter=$("map-overview-center");
 let municipality=null,adminByGrid=null,adminLoading=false,adminFailed=false,orientFrame=0,lastAspect=1.25,detailCacheKey="",detailNodes=new Map(),lastHighlight=null,labelKey="";
 let data,master,verified,active,querySchool="",queryCampus="",origin=null,byArea=[],selected="",limit=24,picking=false,box=null,pointer=null,ignoreClick=false,autofit=null;
 const schoolName=(p)=>master.get(p.school)?.name||"";
 const campusTitle=p=>[schoolName(p),p.campus].filter(Boolean).join(" ");
 const mobile=()=>matchMedia("(max-width:800px)").matches;
 function el(name,v,klass){const x=document.createElement(name);if(v!==undefined)x.textContent=v;if(klass)x.className=klass;return x}
 function svgEl(n,o){const x=document.createElementNS(NS,n);Object.entries(o).forEach(([k,v])=>x.setAttribute(k,v));return x}
 function link(label,href,external=false){const x=el("a",label);x.href=href;if(external){x.target="_blank";x.rel="noopener noreferrer"}return x;}
 function setBox(v){
  box=v;markOrientation();queueRaster();if(!pointer?.moved){queueStations();queueRail();}svg.setAttribute("viewBox",[v.x,v.y,v.w,v.h].map(q=>q.toFixed(3)).join(" "));
  if(autofit===null) for(const c of pins.querySelectorAll("[data-pin-r]"))c.setAttribute("r",(Math.max(v.w,v.h)*Number(c.dataset.pinR)).toFixed(3));
 }
 function viewAt(x,y,width,height){
  if(svg.clientWidth&&svg.clientHeight)lastAspect=Math.max(.4,svg.clientWidth/svg.clientHeight);
  const A=lastAspect;
  let w=Math.max(width,height*A,camera.MIN),h=w/A;
  return {x:x-w/2,y:y-h/2,w,h};
 }
 function bounds(pts,margin=.12){
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),l=Math.min(...xs),r=Math.max(...xs),a=Math.min(...ys),b=Math.max(...ys);
  return viewAt((l+r)/2,(a+b)/2,Math.max(5,(r-l)*(1+margin*2)),Math.max(5,(b-a)*(1+margin*2)));
 }
 const nationalPoints=[xy(123,24),xy(146.7,45.85)];
 function areaPts(region){ return byArea.find(a=>a.pref===region)?.points||[]}
 const nationFrame=(()=>{
  const [[x,b],[r,y]]=nationalPoints;
  return {x:x-28,y:y-40,r:r+30,b:b+40};
 })();
 function drawGround(features){
  byArea=features.map(f=>{
   const polys=f.geometry.type==="Polygon"?[f.geometry.coordinates]:f.geometry.coordinates;
   const id=f.properties.iso_3166_2.slice(3),pref=PREFS[Number(id)-1];
   const projected=polys.map(poly=>poly.map(r=>r.map(ll=>xy(...ll))));
   const a=geo.area(pref,pref,id,projected);
   return {...a,points:projected.flatMap(p=>p.flat()),d:geo.flatPaths(a)};
  });
  const frag=document.createDocumentFragment(),mini=document.createDocumentFragment();
  for(const a of byArea){
   frag.append(svgEl("path",{d:a.d,class:"map-pref-land"}));
   mini.append(svgEl("path",{d:a.d}));
  }
  ground.replaceChildren(frag);$("map-overview-land").replaceChildren(mini);
  const q=nationFrame;
  overview.setAttribute("viewBox",[q.x,q.y,q.r-q.x,q.b-q.y].join(" "));
 }
 function loadAdmin(){
  if(adminLoading||municipality||adminFailed)return;
  adminLoading=true;
  fetchJson("/universities/map-admin-2026.json").then(raw=>{
   if(!Array.isArray(raw.rows)||raw.rows.length<1700)throw Error("Municipal map data incomplete");
   municipality=geo.decode(raw.rows,xy);
   const index=new Map();
   for(const a of municipality){
    for(const p of a.polys){
     const b=p.bounds;
     for(let u=Math.floor(b.x/20);u<=Math.floor(b.r/20);u++)for(let v=Math.floor(b.y/20);v<=Math.floor(b.b/20);v++){
      const k=u+":"+v;
      if(!index.has(k))index.set(k,new Set());
      index.get(k).add(a);
     }
    }
   }
   adminByGrid=index;markOrientation();
  }).catch(()=>{municipality=null;adminFailed=true;markOrientation();})
    .finally(()=>{adminLoading=false;});
 }
 function inGrid(b){
  const list=new Set();
  if(!adminByGrid)return [];
  for(let x=Math.floor(b.x/20);x<=Math.floor(b.r/20);x++)for(let y=Math.floor(b.y/20);y<=Math.floor(b.b/20);y++){
   const cell=adminByGrid.get(x+":"+y);if(cell)for(const a of cell)list.add(a);
  }
  return Array.from(list);
 }
 function markOrientation(){
  if(!orientFrame)orientFrame=requestAnimationFrame(()=>{orientFrame=0;renderOrientation();});
 }
 function renderOrientation(){
  if(!box||!svg.clientWidth)return;
  const width=svg.clientWidth,h=svg.clientHeight,scale=width/box.w,x=box.x+box.w/2,y=box.y+box.h/2;
  const b={x:box.x,y:box.y,r:box.x+box.w,b:box.y+box.h};
  const isNational=box.w>640&&box.h>700,detail=box.w<=230&&box.h<=360;
  if(detail&&!municipality)loadAdmin();
  const currentCity=detail&&municipality?geo.containing(inGrid({x,y,r:x,b:y}),x,y):null;
  const currentPref=currentCity||(!isNational?geo.containing(byArea,x,y):null);
  const parts=isNational?["全国"]:currentCity?[currentCity.pref,currentCity.name]:currentPref?[currentPref.pref]:["海上・区域外"];
  const name=parts.join(" / ");if(centerName.textContent!==name)centerName.textContent=name;
  // Administrative lines switch in separately from pin filters and remain steady while the map is moved.
  let areas=byArea;
  if(detail&&municipality){
   const pad=12, q={x:b.x-pad,y:b.y-pad,r:b.r+pad,b:b.b+pad};areas=inGrid(q);
   const ids=areas.map(a=>a.id).sort().join(",");
   if(ids!==detailCacheKey){
    detailCacheKey=ids;detailNodes=new Map();
    const fragment=document.createDocumentFragment();
    for(const a of areas){
     const node=svgEl("path",{d:a.d||(a.d=geo.flatPaths(a)),class:"map-area"});
     detailNodes.set(a.id,node);fragment.append(node);
    }
    detailLayer.replaceChildren(fragment);lastHighlight=null;
   }
   if(lastHighlight!==currentCity?.id){
    detailNodes.get(lastHighlight)?.classList.remove("is-center");
    detailNodes.get(currentCity?.id)?.classList.add("is-center");lastHighlight=currentCity?.id;
   }
   ground.style.display="none";
  }else{
   if(detailCacheKey!==""||detailLayer.childNodes.length){detailCacheKey="";detailNodes.clear();detailLayer.replaceChildren();}
   ground.style.display="";
  }
  const palette=geo.labels(areas,b,width,{minArea:detail?730:isNational?85:275,n:isNational?11:25,
   avoid:[{l:width-61,r:width,t:0,b:147},{l:0,r:width>600?152:111,t:0,b:120},{l:0,r:121,t:h-38,b:h}]});
  // Redraw only if labels, their prominence or their size changed, not on every drag pixel.
  const currentLabel=detail?currentCity?.id:currentPref?.id;
  const k=[detail,scale.toFixed(5),currentLabel??"",...palette.map(a=>a.id)].join("|");
  if(k!==labelKey){
   labelKey=k;const fragment=document.createDocumentFragment();
   for(const a of palette){
    const node=svgEl("text",{transform:"translate("+a.anchor.join(" ")+") scale("+1/scale+")",class:"map-geolabel"+(detail?"":" is-pref")+(currentLabel===a.id?" is-center":"")});
    node.textContent=a.name;fragment.append(node);
   }
   labelLayer.replaceChildren(fragment);
  }
  const f=nationFrame, u=Math.max(f.x,b.x),v=Math.max(f.y,b.y),r=Math.min(f.r,b.r),l=Math.min(f.b,b.b);
  const overviewScale=Math.min((overview.clientWidth||112)/(f.r-f.x),(overview.clientHeight||70)/(f.b-f.y));
  const min=0.2/overviewScale;
  overviewBox.style.display=r>=u&&l>=v?"":"none";
  const rw=Math.max(min,r-u),rh=Math.max(min,l-v);
  for(const [k,o] of Object.entries({x:clamp((u+r-rw)/2,f.x,f.r-rw),y:clamp((v+l-rh)/2,f.y,f.b-rh),width:rw,height:rh}))overviewBox.setAttribute(k,o);
  const shown=!isNational&&geo.contains(f,x,y);
  overviewCenter.style.display=shown?"":"none";
  overviewCenter.setAttribute("cx",x);overviewCenter.setAttribute("cy",y);overviewCenter.setAttribute("r",2.1/overviewScale);
  const ll=lonlat(x,y),bar=geo.scale(distance(ll,lonlat(x+1/scale,y)));
  $("map-scale").hidden=!bar;
  if(bar){$("map-scale-label").textContent=bar.label;$("map-scale-bar").style.width=bar.px+"px";}
 }
 function layerState(msg){
  rasterNote.hidden=!msg;if(rasterNote.textContent!==msg)rasterNote.textContent=msg;
 }
 function setLayer(next){
  if(next!=="simple"&&(origin||picking||rasterLocked))return;
  if(mode!==next){
   mode=next;rasterRun++;rasterKey="";clearTimeout(requestTimer);raster.replaceChildren();
   mapWindow.dataset.layer=mode;mapWindow.dataset.rasterReady="false";
  }
  for(const b of layerButtons)b.setAttribute("aria-pressed",String(b.dataset.mapLayer===mode));
  attribution.hidden=mode==="simple";
  layerState("");
  if(mode!=="simple")queueRaster(true);
 }
 function syncLayerLock(){
  const noRaster=Boolean(origin||picking||rasterLocked);
  if(noRaster)setLayer("simple");
  for(const b of layerButtons)b.disabled=noRaster&&b.dataset.mapLayer!=="simple";
  $("map-basemap-note").textContent=noRaster?"出発地点を扱っている間は簡易地図のみ。位置は外に送りません。":"道路・河川と写真は、国土地理院から表示範囲の画像を読み込みます。";
 }
 function queueRaster(now=false){
  if(mode==="simple"||origin||picking||rasterLocked||!box||!svg.clientWidth)return;
  clearTimeout(requestTimer);
  if(now)renderRaster();
  else requestTimer=setTimeout(renderRaster,125);
 }
 function renderRaster(){
  if(mode==="simple"||origin||picking||rasterLocked||!box||!svg.clientWidth)return;
  const {tiles,family,z}=camera.coverage(mode,box,svg.clientWidth);
  const key=tiles.map(t=>t.id).join("|");
  if(key===rasterKey&&key)return;rasterKey=key;
  const run=++rasterRun;
  $("map-attribution-extra").textContent=family==="std"?(z<=8?layerCredits.std:""):(layerCredits[family]||"");
  if(!tiles.length){
   raster.replaceChildren();mapWindow.dataset.rasterReady="false";
   layerState("この範囲の背景画像はありません。簡易地図を表示しています。");return;
  }
  const old=[...raster.children].reverse().find(g=>g.querySelector('[data-rendered="true"]'));
  for(const g of [...raster.children])if(g!==old)g.remove();
  const layer=svgEl("g",{"data-family":family,"data-z":z});
  const fragment=document.createDocumentFragment();
  let waiting=tiles.length,success=0;
  if(!old||old.dataset.family!==family)layerState("背景地図を読み込み中…");
  function finalize(){
   if(run!==rasterRun)return;
   if(old&&old.parentNode===raster)old.remove();
   mapWindow.dataset.rasterReady=String(success>0);
   layerState(success===tiles.length?"":success?"背景画像がない部分は簡易地図を表示しています。":"背景画像を読み込めません。簡易地図を表示しています。");
  }
  for(const t of tiles){
   const u=svgEl("image",{x:t.x,y:t.y,width:t.size,height:t.size,preserveAspectRatio:"none",visibility:"hidden"});
   const done=ok=>{
    if(run!==rasterRun)return;
    if(ok){u.setAttribute("visibility","visible");u.dataset.rendered="true";success++;mapWindow.dataset.rasterReady="true";}
    else u.remove();
    if(--waiting===0)finalize();
   };
   u.addEventListener("load",()=>done(true),{once:true});
   u.addEventListener("error",()=>done(false),{once:true});
   u.setAttribute("href",t.url);
   fragment.append(u);
  }
  layer.append(fragment);raster.append(layer);
 }
 function rows(){
  const q=norm(key.value).split(/\s+/).filter(Boolean);
  let out=data.points.filter(p=>visible(p,querySchool,schoolName(p),q,select.value,kind.checked,verified.has(p.school))&&(!queryCampus||norm(p.campus).includes(norm(queryCampus))));
  if(origin&&radius.value)out=out.filter(p=>distance(origin,p)<=Number(radius.value));
  return nearby.order(out,comparison||origin,distance,schoolName);
 }
 function pinGroup(x,y,label,activate,type,count){
  const scale=svg.clientWidth/box.w||1;
  const node=svgEl("g",{transform:"translate("+x+" "+y+") scale("+1/scale+")",role:"button",tabindex:"0","aria-label":label,class:"campus-marker "+type});
  const title=svgEl("title",{});title.textContent=label;node.append(title);
  if(count>1){
   node.append(svgEl("circle",{r:20,class:"marker-hit"}),svgEl("circle",{r:15,class:"marker-cluster"}));
   const n=svgEl("text",{x:0,y:0,"text-anchor":"middle","dominant-baseline":"central",class:"marker-count"});n.textContent=count;node.append(n);
  }else{
   node.append(svgEl("circle",{r:20,cy:-7,class:"marker-hit"}),svgEl("path",{d:"M0 1C-3.5-4.2-10-8.1-10-14a10 10 0 0 1 20 0c0 5.9-6.5 9.8-10 15z",class:"marker-body"}),svgEl("circle",{cy:-14,r:2.65,class:"marker-center"}));
  }
  if(type.includes("manual-marker"))node.append(svgEl("path",{d:"M0 -18v8m-4-4h8",class:"marker-manual-cross"}));
  node.addEventListener("click",e=>{if(picking||ignoreClick)return;e.stopPropagation();activate(false);});
  node.addEventListener("keydown",e=>{if((e.key==="Enter"||e.key===" ")&&!picking){e.preventDefault();e.stopPropagation();activate(true);}});
  return node;
 }
 function showPins(){
  if(!box||!svg.clientWidth)return;
  const scale=svg.clientWidth/box.w, gap=40/scale, frag=document.createDocumentFragment();
  const emphasized=data.points.filter(p=>p.id===selected||p.id===comparison?.id||pinned.has(p.id));
  const inScreen=p=>{const [x,y]=xy(p.lon,p.lat);return x>=box.x-gap&&x<=box.x+box.w+gap&&y>=box.y-gap&&y<=box.y+box.h+gap;};
  const screen=active.filter(inScreen), groups=new Map(), occupied=[];
  for(const c of screen){if(c.id===selected||c.id===comparison?.id||pinned.has(c.id))continue;const [x,y]=xy(c.lon,c.lat),id=Math.floor(x/gap)+":"+Math.floor(y/gap);if(!groups.has(id))groups.set(id,[]);groups.get(id).push(c);}
  const single=c=>{const [x,y]=xy(c.lon,c.lat),type=(c.id===(selected||comparison?.id)?"active-marker":verified.has(c.school)?"verified-marker":"pending-marker")+(pinned.has(c.id)?" manual-marker":"");
   occupied.push([(x-box.x)*scale,(y-box.y)*scale]);
   return pinGroup(x,y,schoolName(c)+" "+(c.campus||c.address)+(pinned.has(c.id)?"・立てたピン":""),useKey=>{selectPin(c);keepInView(c);if(useKey)$("map-place-close")?.focus({preventScroll:true});},type,1);};
  for(const cs of groups.values()){
   if(cs.length===1){frag.append(single(cs[0]));continue;}
   const pts=cs.map(c=>xy(c.lon,c.lat)),x=pts.reduce((v,p)=>v+p[0],0)/pts.length,y=pts.reduce((v,p)=>v+p[1],0)/pts.length;
   occupied.push([(x-box.x)*scale,(y-box.y)*scale]);
   frag.append(pinGroup(x,y,cs.length+"キャンパスの場所を拡大",useKey=>{
    const next=bounds(pts,.34);if(next.w<box.w*.91&&box.w>16){glideTo(viewAt(x,y,Math.max(next.w,14),Math.max(next.h,14)));if(useKey)svg.focus({preventScroll:true});}
    else{selectPin(cs[0]);showCluster(cs);if(useKey)$("map-place-close")?.focus({preventScroll:true});}
   },"cluster-marker",cs.length));
  }
  for(const p of emphasized.filter(inScreen).sort((a,b)=>Number(a.id===(selected||comparison?.id))-Number(b.id===(selected||comparison?.id))))frag.append(single(p));
  if(origin){const [x,y]=xy(origin.lon,origin.lat);frag.append(pinGroup(x,y,originLabel==="現在地"?"現在地のピン":"出発地点のピン",byKey=>{centerOrigin();if(byKey)$("geo-origin").focus({preventScroll:true});},"origin-marker",1));}
  pins.replaceChildren(frag);campusOccupied=occupied;queueStations();queueRail();
 }
 function readPins(){
  try{const stored=JSON.parse(sessionStorage.getItem(PIN_KEY)||"[]");if(Array.isArray(stored))for(const id of stored)if(data.points.some(p=>p.id===id))pinned.add(id);}catch{}
 }
 function persistPins(){try{sessionStorage.setItem(PIN_KEY,JSON.stringify([...pinned]));}catch{}}
 function updatePinControls(){
  const p=data.points.find(v=>v.id===selected)||comparison;
  pinSelected.disabled=!p;pinSelected.dataset.manualPin=p?.id||"";
  for(const b of document.querySelectorAll("[data-manual-pin]")){
   const id=b.dataset.manualPin, has=pinned.has(id);
   b.textContent=has?"ピンを外す":"ピンを立てる";b.setAttribute("aria-pressed",String(has));
  }
  $("map-pin-count").textContent=pinned.size?"（"+pinned.size+"）":"";
  clearPins.disabled=!pinned.size;
 }
 function togglePin(id){
  const p=data.points.find(v=>v.id===id);if(!p)return;
  const was=pinned.delete(id);if(!was)pinned.add(id);
  persistPins();updatePinControls();showPins();
  $("map-pin-status").textContent=campusTitle(p)+(was?"のピンを外しました。":"にピンを立てました。");
 }
 function pinButton(p){
  const b=el("button",pinned.has(p.id)?"ピンを外す":"ピンを立てる","manual-pin-button");b.type="button";b.dataset.manualPin=p.id;
  b.setAttribute("aria-pressed",String(pinned.has(p.id)));b.onclick=()=>togglePin(p.id);
  return b;
 }
 function showCluster(items){
  const links=el("div",undefined,"cluster-choices");for(const p of items.slice(0,14)){
   const b=el("button",schoolName(p)+" "+(p.campus||p.address));b.type="button";b.onclick=()=>{selectPin(p);$("map-place-close")?.focus({preventScroll:true});};links.append(b);
  }
  const host=$("map-place");host.replaceChildren(host.firstChild,el("h3","近接する"+items.length+"キャンパス"),links);
  if(items.length>14)host.append(el("p","残りは候補一覧で確認できます。"));
 }
 function showPlace(p){
  const host=$("map-place");if(!host)return;
  host.setAttribute("aria-label","選択したキャンパス");host.hidden=!p;host.replaceChildren();if(!p)return;
  const close=el("button","×","map-place-close");close.id="map-place-close";close.type="button";close.setAttribute("aria-label","キャンパス情報を閉じる");
  close.onclick=()=>{selected="";showPlace(null);updatePinControls();showPins();svg.focus({preventScroll:true});};
  const title=el("h3");title.append(link(schoolName(p),"/universities/"+p.school+".html"));
  const sub=el("p",p.campus||p.address);
  const actions=el("div",undefined,"map-place-actions");const travel=link("通学経路",directions(p),true);travel.className="map-route-primary";
  const save=el("button","候補に保存","save-school");save.type="button";save.dataset.saveSchool=p.school;
  const detail=link("大学情報","/universities/"+p.school+".html");
  actions.append(travel,pinButton(p),save,detail);host.append(close,title,sub);
  const stationInfo=el("div",undefined,"campus-near-stations");stationInfo.dataset.stationInfo=p.id;host.append(stationInfo,actions);fillStationInfo();
  document.dispatchEvent(new Event("lh:results"));
 }
 function card(p){
  const c=el("li",undefined,"campus-card"+(p.id===(comparison?.id||selected)?" selected":""));c.id="card-"+p.id;c.dataset.campusId=p.id;
  const heading=el("h3");heading.append(link(schoolName(p),"/universities/"+p.school+".html"));c.append(heading);
  if(p.campus)c.append(el("p",p.campus,"campus-name"));
  c.append(el("p",p.address,"campus-address"));
  if(p.note)c.append(el("p",p.note,"map-helper"));
  if(verified.has(p.school))c.append(el("span","2027年4月 要項あり","map-verified"));
  if(Number.isFinite(p.dist)&&p.id!==comparison?.id){
   const d=el("span",nearby.fmt(p.dist),"map-distance");d.dataset.km=String(p.dist);c.append(d);
  }
  if(p.id===comparison?.id)c.append(el("span","選択中","map-reference"));
  const actions=el("div",undefined,"campus-links"),pin=el("button","地図に表示","campus-pan");pin.type="button";pin.onclick=e=>{
   selectPin(p);if(mobile())setPane("map");
   const recenter=()=>{const [x,y]=xy(p.lon,p.lat);setBox(viewAt(x,y,5.5,6.5));showPins();if(e.detail===0||mobile())$("map-place-close")?.focus({preventScroll:true});};
   if(mobile())requestAnimationFrame(recenter);else recenter();
  };
  const save=el("button","候補に保存","save-school");save.type="button";save.dataset.saveSchool=p.school;
  actions.append(pin,pinButton(p),link("通学経路を確認 ↗",directions(p),true),save);if(p.source)actions.append(link("大学公式の案内 ↗",p.source,true));c.append(actions);return c;
 }
 function showRows(){
  list.replaceChildren();
  const ordered=active.slice(), p=ordered.findIndex(x=>x.id===selected);
  if(!comparison&&!origin&&p>=limit)ordered.unshift(ordered.splice(p,1)[0]);
  for(const point of ordered.slice(0,limit))list.appendChild(card(point));
  const n=new Set(active.map(x=>x.school)).size;more.hidden=active.length<=limit;
  const q=norm(key.value).split(/\s+/).filter(Boolean),extra=[];
  for(const [code,r] of Object.entries(data.reviews||{})){
   if(querySchool&&code!==querySchool)continue;
   if(!querySchool&&!q.length)continue;
   if(kind.checked&&!verified.has(code))continue;
   if(r.online&&!queryCampus&&(!select.value||master.get(code)?.prefecture===select.value)&&q.every(x=>norm(schoolName({school:code})+" "+r.online).includes(x))){
    const li=el("li",undefined,"campus-card");const title=el("h3");
    title.append(link(schoolName({school:code}),"/universities/"+code+".html"));li.append(title,el("p",r.online,"campus-name"),link("大学公式の案内 ↗",r.source,true));extra.push(li);
   }
   for(const p of r.locations.filter(x=>!Number.isFinite(x.lat))){
    if(!visible(p,querySchool,schoolName(p),q,select.value,kind.checked,verified.has(code))||(queryCampus&&!norm(p.campus).includes(norm(queryCampus))))continue;
    const li=el("li",undefined,"campus-card");const title=el("h3");
    title.append(link(schoolName(p),"/universities/"+code+".html"));li.append(title,el("p",p.campus,"campus-name"),el("p",p.address,"campus-address"),el("p","公式住所あり・ピン未確認（距離順の対象外）","map-helper"));
    const actions=el("div",undefined,"campus-links");actions.append(link("公式住所で経路を確認 ↗",directions(p),true),link("大学公式の案内 ↗",p.source,true));li.append(actions);extra.push(li);
   }
  }
  list.append(...extra);document.dispatchEvent(new Event("lh:results"));
  if(!active.length){
   stats.textContent=extra.length?"公式情報で確認（通学ピンなし）":querySchool&&data.unmapped.includes(querySchool)?schoolName({school:querySchool})+"の位置はこのデータには未収録です。推定ピンは置いていません。":"この条件のキャンパスはありません。条件を変えて検索できます。";
   if(querySchool&&!extra.length){const li=el("li");li.append(link("大学の詳細へ","/universities/"+querySchool+".html"));list.append(li);}
  }else stats.textContent=n.toLocaleString("ja-JP")+"校・"+active.length.toLocaleString("ja-JP")+"地点"+(comparison||origin?"｜近い順":"")+(extra.length?"｜ピンなし "+extra.length+"件":"");
  $("campus-near").hidden=!comparison;
  $("campus-near-name").textContent=comparison?campusTitle(comparison)+"から近い順":"";
  updatePinControls();
 }
 function resetComparison(){comparison=null;selected="";stationPicked=null;}
 function selectPin(p){
  selected=p.id;comparison=p;stationPicked=null;limit=24;
  // The search selects the starting campus; it must not hide its neighbors after selection.
  querySchool="";queryCampus="";key.value="";active=rows();
  showRows();list.scrollTop=0;showPins();showPlace(p);
 }
 function apply(refit){
  limit=24;active=rows();if(!comparison&&!active.some(p=>p.id===selected))selected="";
  if(refit){
   const xs=select.value?areaPts(select.value):[];
   if(origin&&radius.value){
    const rad=Number(radius.value)/111,lon=rad/Math.max(.45,Math.cos(RAD*origin.lat));
    autofit=bounds([xy(origin.lon-lon,origin.lat-rad),xy(origin.lon+lon,origin.lat+rad)]);
   }else if((querySchool||key.value)&&active.length){autofit=bounds(active.map(p=>xy(p.lon,p.lat)),.28);}
   else if(xs.length)autofit=bounds(xs);
   else if(origin){const [x,y]=xy(origin.lon,origin.lat);autofit=viewAt(x,y,36,38);}
   else autofit=bounds(nationalPoints,.08);
   setBox(autofit);autofit=null;
  }
  showRows();showPins();
  if(stationPicked)showStationPlace(stationPicked);else showPlace(data.points.find(p=>p.id===selected));
 }
 function setPick(v){
  picking=v;syncLayerLock();pick.setAttribute("aria-pressed",String(v));svg.classList.toggle("picking",v);document.querySelector(".map-cross").hidden=!v;
  if(v){prompt.textContent="地図を移動・拡大して、自宅や駅のあたりを押してください。もう一度ボタンを押すとキャンセル。";svg.focus({preventScroll:true});}
 }
 let originLabel="";
 function compactSearch(compact){const section=$("map-search-controls").parentElement;section.classList.toggle("is-compact",compact);$("edit-origin").setAttribute("aria-expanded",String(!compact));$("edit-origin").textContent=compact?"検索条件":"閉じる";}
 function brief(){if(originLabel)$("origin-brief").textContent=originLabel.split("（")[0]+(radius.value?"から "+radius.value+"km以内":"から近い順");}
 function setOrigin(p,label){
  resetComparison();origin=p;setPick(false);radius.disabled=false;radius.value="30";$("radius-label").hidden=false;clear.hidden=false;
  originLabel=label;brief();compactSearch(true);prompt.textContent=label+"から近い順。出発地点は保存・送信しません。";apply(true);
 }
 function centerOrigin(){
  if(!origin||!box)return;const [x,y]=xy(origin.lon,origin.lat);setBox(viewAt(x,y,Math.min(12,box.w),0));showPins();
 }
 function geoMessage(text){const s=$("geo-status");s.textContent=text;s.hidden=!text;}
 function cleanOrigin(){
  geoMessage("");
  origin=null;rasterLocked=false;originLabel="";$("origin-brief").textContent="";compactSearch(false);radius.value="";radius.disabled=true;$("radius-label").hidden=true;clear.hidden=true;choosingStation=false;$("station-search").value="";stationQuery();setPick(false);
  prompt.textContent="";$("map-origin-settings").open=false;apply(true);
 }
 function world(x,y){
  const w=svg.getScreenCTM();if(!w)return null;return new DOMPoint(x,y).matrixTransform(w.inverse());
 }
 function zoom(rate){
  if(!box)return;glideTo(camera.zoomAt(glideTarget||box,rate),200);
 }
 let glideFrame=0,glideTarget=null;
 function stopGlide(){if(glideFrame){cancelAnimationFrame(glideFrame);glideFrame=0;}glideTarget=null;}
 function glideTo(target,ms=260){
  stopGlide();if(!box)return;glideTarget=target;
  if(matchMedia("(prefers-reduced-motion: reduce)").matches){setBox(target);showPins();return;}
  const from={...box},t0=performance.now(),ease=t=>1-Math.pow(1-t,3);
  const step=now=>{const t=Math.min(1,(now-t0)/ms),k=ease(t);
   setBox({x:from.x+(target.x-from.x)*k,y:from.y+(target.y-from.y)*k,w:from.w+(target.w-from.w)*k,h:from.h+(target.h-from.h)*k});
   if(t<1)glideFrame=requestAnimationFrame(step);else{glideFrame=0;glideTarget=null;showPins();}};
  glideFrame=requestAnimationFrame(step);
 }
 // 選んだピンが下のカードに隠れないよう、地図の上のほうへ寄せる
 function keepInView(p){
  if(mobile()){const w=svg.closest(".map-window")||svg,r=w.getBoundingClientRect(),over=r.bottom-innerHeight+8;
   if(over>0)scrollBy({top:Math.min(over,Math.max(0,r.top-64)),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});}
  if(!box||!p)return;const [x,y]=xy(p.lon,p.lat);
  const top=mobile()?.34:.45,inX=x>box.x+box.w*.12&&x<box.x+box.w*.88,inY=y>box.y+box.h*.1&&y<box.y+box.h*(mobile()?.45:.6);
  if(inX&&inY)return;
  glideTo({...box,x:x-box.w/2,y:y-box.h*top});
 }
 function wheel(e){
  if(!box||e.ctrlKey||e.metaKey||e.shiftKey||!e.deltaY||Math.abs(e.deltaX)>Math.abs(e.deltaY))return;
  const r=svg.getBoundingClientRect(),px=(e.clientX-r.left)/r.width,py=(e.clientY-r.top)/r.height;
  if(!(px>=0&&px<=1&&py>=0&&py<=1))return;
  if(e.cancelable)e.preventDefault();
  wheelQueue.push([px,py,camera.wheelFactor(e.deltaY,e.deltaMode,r.height)]);
  if(wheelFrame)return;
  wheelFrame=requestAnimationFrame(()=>{
   wheelFrame=0;if(!box){wheelQueue=[];return;}
   let next=box;
   for(const [x,y,f] of wheelQueue)next=camera.zoomAt(next,f,next.x+x*next.w,next.y+y*next.h);
   wheelQueue=[];setBox(next);showPins();
  });
 }
 let stations=null, loadingStations=false,stationError=false;
 function queueStations(){if(!stationFrame)stationFrame=requestAnimationFrame(()=>{stationFrame=0;renderStations();});}
 function stationMessage(text){if(stationStatus.textContent!==text)stationStatus.textContent=text;}
 function renderStations(){
  if(!box||!svg.clientWidth)return;
  const clear=()=>{if(stationMarkersKey){stationLayer.replaceChildren();stationMarkersKey="";}};
  if(!stations){clear();if(!stationError)loadStations();stationMessage(stationError?"駅データを取得できませんでした。":"駅を読み込み中…");return;}
  const at=comparison?xy(comparison.lon,comparison.lat):null, drawn=nearby.screenStations(stations,box,svg.clientWidth,xy,at,campusOccupied);
  stationMessage(drawn.length?(box.w>19?"● 主な駅。拡大するとほかの駅・駅名が出ます。":"駅を押すと路線を確認できます。"):"この範囲に駅はありません。");
  const key=box.w.toFixed(5)+"/"+svg.clientWidth+"/"+drawn.map(o=>o.i+(o.overview?"o":o.label?"l":"")).join(",")+"/"+stations.indexOf(stationPicked);
  if(key===stationMarkersKey)return;
  stationMarkersKey=key;
  const old=document.activeElement?.dataset.stationIndex,scale=svg.clientWidth/box.w,frag=document.createDocumentFragment();
  for(const o of drawn){
   const [name,lines]=o.s,label=nearby.stationName(name), g=svgEl("g",{transform:"translate("+o.px+" "+o.py+") scale("+1/scale+")",class:"rail-marker"+(o.overview?" rail-overview":"")+(o.s===stationPicked?" is-station-picked":""),role:"button",tabindex:"0","aria-label":label+" "+lines,"data-station-index":o.i});
   const title=svgEl("title",{});title.textContent=label+" "+lines;
   g.append(title,svgEl("rect",{x:-10,y:-10,width:20,height:20,class:"rail-hit"}));
   if(o.overview)g.append(svgEl("circle",{cx:0,cy:0,r:3.2,class:"rail-body"}));
   else g.append(svgEl("rect",{x:-7,y:-7,width:14,height:14,rx:3,class:"rail-body"}),svgEl("path",{d:"M-3 -3h6v4h-6z M-3 3l1 -2m5 2l-1 -2",class:"rail-train"}));
   if(o.label){const t=svgEl("text",{x:10,y:0,"dominant-baseline":"central",class:"rail-label"});t.textContent=label;g.append(t);}
   const activate=e=>{if(picking||(e.type==="click"&&ignoreClick))return;e.preventDefault();e.stopPropagation();stationPicked=o.s;showStationPlace(o.s);queueStations();if(e.type==="keydown")$("map-place-close")?.focus({preventScroll:true});};
   g.addEventListener("click",activate);g.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" ")activate(e);});
   frag.append(g);
  }
  stationLayer.replaceChildren(frag);
  if(old&&document.activeElement===document.body)stationLayer.querySelector('[data-station-index="'+old+'"]')?.focus({preventScroll:true});
 }
 function fillStationInfo(){
  const host=$("map-place").querySelector("[data-station-info]");if(!host)return;
  const p=data.points.find(x=>x.id===host.dataset.stationInfo);if(!p){host.replaceChildren();return;}
  if(!stations){if(!stationError)loadStations();return;}
  const found=nearby.nearest(stations,p,distance);
  const line=el("p",found.length?"近くの駅　"+found.map(({s,km})=>nearby.stationName(s[0])+" "+nearby.fmt(km)).join("　/　"):"半径15 km以内に収録駅なし");
  host.replaceChildren(line);
 }
 function showStationPlace(s){
  const [name,lines,lat,lon]=s, label=nearby.stationName(name),host=$("map-place");
  host.setAttribute("aria-label","選択した駅");host.hidden=false;
  const close=el("button","×","map-place-close");close.id="map-place-close";close.type="button";close.setAttribute("aria-label","駅情報を閉じる");
  close.onclick=()=>{stationPicked=null;showPlace(data.points.find(p=>p.id===selected));queueStations();svg.focus({preventScroll:true});};
  const set=el("button","この駅から大学を探す","campus-pan");set.type="button";set.onclick=()=>{
   $("station-search").value=label;setOrigin({lat,lon},label);if(mobile())setPane("results");
   const next=mobile()?$("view-results"):prompt;next.tabIndex=0;next.focus({preventScroll:true});
  };
  host.replaceChildren(close,el("h3",label),el("p",lines),set);
 }
 function setPane(name){
  const wrap=$("campus-layout");const changed=wrap.dataset.pane!==name;wrap.dataset.pane=name;
  $("view-map").setAttribute("aria-pressed",String(name==="map"));$("view-results").setAttribute("aria-pressed",String(name==="results"));
  if(changed&&name==="map"&&data)requestAnimationFrame(()=>{
   if(box){setBox(viewAt(box.x+box.w/2,box.y+box.h/2,box.w,0));showPins();}
   else apply(true);
  });
 }
 let choosingStation=false;
 function stationQuery(){
  const field=$("station-search"), q=norm(field.value).replace(/駅$/,""), box=$("station-results"), note=$("station-note");
  box.replaceChildren();note.textContent="";
  if(!choosingStation||!q)return;
  if(!stations){note.textContent=loadingStations?"駅を読み込み中…":"駅データを取得できませんでした。";return;}
  const matches=stations.filter(v=>norm(v[0]).includes(q)).sort((a,b)=>{
    const rank=x=>norm(x[0])===q?0:norm(x[0]).startsWith(q)?1:2;
    return rank(a)-rank(b)||a[0].localeCompare(b[0],"ja");
  });
  if(!matches.length)note.textContent="一致する駅がありません。漢字表記を変えて試してください。";
  for(const [name,detail,lat,lon] of matches.slice(0,8)){
   const label=nearby.stationName(name),b=el("button",label);b.type="button";b.append(el("span",detail));b.onclick=()=>{
    choosingStation=false;const display=label+"（"+detail.split("／")[0]+"）";field.value=label;
    setOrigin({lat,lon},display);stationQuery();if(matchMedia("(max-width:800px)").matches)setPane("results");
    const next=matchMedia("(max-width:800px)").matches?$("view-results"):$("origin-status");next.tabIndex=0;next.focus({preventScroll:true});
   };box.append(b);
  }
 }
 function loadStations(){
  if(stations||loadingStations)return;
  loadingStations=true;stationError=false;
  fetchJson("/universities/stations.json").then(x=>{
   if(x.schema!==1||!Array.isArray(x.stations)||x.stations.length<8000||x.stations.some(r=>!nearby.validStation(r)))throw Error("Missing station data");
   stations=x.stations;
  }).catch(()=>{stationError=true;}).finally(()=>{loadingStations=false;stationQuery();fillStationInfo();queueStations();});
 }
 function install(){
  const field=$("station-search");
  const opening=()=>{choosingStation=true;loadStations();stationQuery();};
  for(const b of layerButtons)b.onclick=()=>setLayer(b.dataset.mapLayer);
  pinSelected.onclick=()=>togglePin(pinSelected.dataset.manualPin);
  clearPins.onclick=()=>{
   if(!pinned.size)return;
   const n=pinned.size;pinned.clear();persistPins();updatePinControls();showPins();
   $("map-pin-status").textContent="立てたピンを"+n+"件削除しました。";
   (pinSelected.disabled?$("map-national"):pinSelected).focus({preventScroll:true});
  };
  $("campus-near-clear").onclick=()=>{resetComparison();apply(false);$("campus-results-heading").tabIndex=-1;$("campus-results-heading").focus({preventScroll:true});};
  mapWindow.dataset.layer=mode;mapWindow.dataset.rasterReady="false";syncLayerLock();
  svg.addEventListener("wheel",wheel,{passive:false});
  field.onfocus=opening;field.oninput=opening;
  field.addEventListener("keydown",e=>{
   if(e.key==="Escape"){choosingStation=false;stationQuery();return;}
   const first=$("station-results").querySelector("button");if(first&&(e.key==="ArrowDown"||e.key==="Enter")){e.preventDefault();e.key==="Enter"?first.click():first.focus();}
  });
  if(pageParams.get("station")){field.value=pageParams.get("station").slice(0,50);opening();field.focus({preventScroll:true});}
  document.addEventListener("click",e=>{if(choosingStation&&!$("station-ui").contains(e.target)){choosingStation=false;stationQuery();}});
  $("edit-trip-origin").onclick=()=>{setPane("map");const menu=$("map-origin-settings");menu.open=true;menu.querySelector("summary").focus({preventScroll:false});};
  $("edit-origin").onclick=()=>{const open=$("edit-origin").getAttribute("aria-expanded")==="true";compactSearch(open);};
  $("view-map").onclick=()=>setPane("map");$("view-results").onclick=()=>setPane("results");
  for(const p of PREFS)select.append(el("option",p));
  if(PREFS.includes(pageParams.get("prefecture")))select.value=pageParams.get("prefecture");
  if(master.has(pageParams.get("school"))){querySchool=pageParams.get("school");key.value=master.get(querySchool).name;}
  if(querySchool&&pageParams.get("campus"))queryCampus=pageParams.get("campus").slice(0,80);
  select.onchange=()=>{querySchool="";queryCampus="";apply(true);};
  key.oninput=()=>{resetComparison();querySchool="";queryCampus="";apply(true);if(key.value.trim()&&matchMedia("(max-width:800px)").matches)setPane("results");};
  kind.onchange=()=>apply(false);radius.onchange=()=>{brief();apply(true);};more.onclick=()=>{limit+=24;showRows();};
  $("map-plus").onclick=()=>zoom(.65);$("map-minus").onclick=()=>zoom(1/.65);
  $("map-national").onclick=()=>{setBox(bounds(nationalPoints,.08));showPins();};
  $("map-reset").onclick=()=>{select.value="";key.value="";querySchool="";queryCampus="";resetComparison();cleanOrigin();};
  pick.onclick=()=>{const target=!picking;if(target){setPane("map");$("pick-origin").closest("details").open=false;}setPick(target);if(!target)prompt.textContent=origin?"出発地点から近い順。位置は保存・送信しません。":"";};
  clear.onclick=cleanOrigin;
  $("geo-origin").disabled=false;
  $("geo-origin").onclick=()=>{
    if(originLabel==="現在地"&&origin){centerOrigin();return;}
    if(!navigator.geolocation){geoMessage("現在地を使えません。出発地点のメニューから地図で選べます。");return;}
    const b=$("geo-origin");b.disabled=true;geoMessage("現在地を確認中…");
    rasterLocked=true;syncLayerLock();
    navigator.geolocation.getCurrentPosition(({coords})=>{
      b.disabled=false;
      if(coords.latitude<20||coords.latitude>46||coords.longitude<122||coords.longitude>155){rasterLocked=false;syncLayerLock();geoMessage("現在地が日本の範囲外です。地図で出発地点を選べます。");return;}
      rasterLocked=false;setPane("map");setOrigin({lat:coords.latitude,lon:coords.longitude},"現在地");centerOrigin();
      geoMessage("現在地を紫のピンで表示しました。位置は保存・送信しません。");
    },()=>{b.disabled=false;rasterLocked=false;syncLayerLock();geoMessage("現在地を取得できませんでした。出発地点のメニューから地図で選べます。");},{enableHighAccuracy:false,timeout:7000,maximumAge:0});
  };
  // 指1本で移動、2本でつまんで拡大縮小、すばやく2回タップで拡大
  const touches=new Map();let pinch=null,lastTap=null;
  const pinchStart=()=>{const [a,b]=[...touches.values()];const mid=world((a.x+b.x)/2,(a.y+b.y)/2);pinch={d:Math.hypot(a.x-b.x,a.y-b.y)||1,b:{...box},mid,scale:svg.getScreenCTM().a};pointer=null;ignoreClick=true;};
  svg.addEventListener("pointerdown",e=>{
   if(e.button!==0||!box)return;const pt=world(e.clientX,e.clientY);if(!pt)return;
   touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(touches.size===2){stopGlide();pinchStart();try{svg.setPointerCapture(e.pointerId);}catch{}return;}
   if(touches.size>2)return;
   stopGlide();ignoreClick=false;pointer={id:e.pointerId,x:e.clientX,y:e.clientY,b:{...box},scale:svg.getScreenCTM().a,moved:false};
  });
  svg.addEventListener("pointermove",e=>{
   if(touches.has(e.pointerId))touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
   if(pinch&&touches.size===2){
    const [a,b]=[...touches.values()],dist=Math.hypot(a.x-b.x,a.y-b.y)||1,f=pinch.d/dist;
    let next=camera.zoomAt(pinch.b,f,pinch.mid.x,pinch.mid.y);
    const r=svg.getBoundingClientRect(),cx=((a.x+b.x)/2-r.left)/r.width,cy=((a.y+b.y)/2-r.top)/r.height;
    next={...next,x:pinch.mid.x-cx*next.w,y:pinch.mid.y-cy*next.h};
    setBox(next);return;
   }
   if(!pointer||pointer.id!==e.pointerId)return;const dx=e.clientX-pointer.x,dy=e.clientY-pointer.y;
   if(!pointer.moved&&Math.hypot(dx,dy)<6)return;
   if(!pointer.moved){pointer.moved=true;svg.setPointerCapture(e.pointerId);}
   const b=pointer.b;setBox({...b,x:b.x-dx/pointer.scale,y:b.y-dy/pointer.scale});
  });
  const release=e=>{
   touches.delete(e.pointerId);
   if(pinch){if(touches.size<2){pinch=null;showPins();}if(!touches.size){pointer=null;}return;}
   const moved=Boolean(pointer?.moved);ignoreClick=moved;pointer=null;if(moved){showPins();return;}
   if(e.type==="pointerup"&&e.pointerType!=="mouse"&&!picking){
    const now=performance.now();
    if(lastTap&&now-lastTap.t<320&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<28){
     lastTap=null;const p=world(e.clientX,e.clientY);if(p&&!e.target.closest(".campus-marker")){glideTo(camera.zoomAt(box,.5,p.x,p.y));}
    }else lastTap={t:now,x:e.clientX,y:e.clientY};
   }
  };
  svg.addEventListener("pointerup",release);
  svg.addEventListener("pointercancel",e=>{touches.delete(e.pointerId);pinch=null;ignoreClick=true;pointer=null;});
  svg.addEventListener("click",e=>{if(!picking||ignoreClick)return;const p=world(e.clientX,e.clientY);if(p){setOrigin(lonlat(p.x,p.y),"選んだ地点");if(matchMedia("(max-width:800px)").matches)setPane("results");}});
  svg.addEventListener("keydown",e=>{
    if(e.key==="Enter"&&picking){e.preventDefault();setOrigin(lonlat(box.x+box.w/2,box.y+box.h/2),"選んだ地点");return;}
    if(e.key==="Escape"&&picking){pick.click();return;}
    if(e.key==="+"||e.key==="="){e.preventDefault();zoom(.65);return;}if(e.key==="-"){e.preventDefault();zoom(1/.65);return;}
    const d={ArrowLeft:[-.12,0],ArrowRight:[.12,0],ArrowUp:[0,-.12],ArrowDown:[0,.12]}[e.key];if(d){e.preventDefault();setBox({...box,x:box.x+d[0]*box.w,y:box.y+d[1]*box.h});showPins();}
  });
  addEventListener("resize",()=>{
  if(box&&svg.clientWidth){setBox(viewAt(box.x+box.w/2,box.y+box.h/2,box.w,0));showPins();}
 },{passive:true});
 }
 const fetchJson=p=>fetch(p).then(r=>{if(!r.ok)throw Error(p);return r.json();});
 Promise.all([fetchJson("/university-master.json"),fetchJson("/universities/campuses.json"),fetchJson("/universities/japan-prefectures.json"),fetchJson("/admissions-reviewed.json")]).then(([a,b,c,d])=>{
  master=new Map(a.schools.map(s=>[s.code,s]));data=b;
  $('geo-coverage').textContent='所在地あり '+(master.size-b.unmapped.length).toLocaleString('ja-JP')+'校・'+b.points.length.toLocaleString('ja-JP')+'地点｜通学ピンなし '+b.unmapped.length+'校';
  verified=new Set(d.records.filter(r=>r.entryYear===2027&&r.entryMonths.includes(4)).map(r=>r.schoolCode));
  readPins();drawGround(c.features);install();apply(true);
 }).catch(()=>{stats.textContent="地図を読み込めませんでした。大学一覧から探せます。";list.replaceChildren(el("li"));list.firstChild.append(link("大学一覧へ","/universities/index.html"));});
})();
