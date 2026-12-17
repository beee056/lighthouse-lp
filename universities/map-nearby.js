"use strict";
(() => {
 const validStation=r=>Array.isArray(r)&&r.length===4&&r[0]&&r[1]&&Number.isFinite(r[2])&&Number.isFinite(r[3]);
 const stationName=n=>n.endsWith("駅")?n:n+"駅";
 const fmt=km=>km<.995?Math.round(km*1000/10)*10+" m":(km<10?km.toFixed(1):Math.round(km))+" km";
 function nearest(rows,point,distance,limit=2,max=15){
  return rows.map(s=>({s,km:distance(point,{lat:s[2],lon:s[3]})})).filter(e=>e.km<=max).sort((a,b)=>a.km-b.km).slice(0,limit);
 }
 function order(rows,reference,dist,name){
  return (reference?rows.map(p=>({...p,dist:dist(reference,p)})):rows.slice()).sort((a,b)=>
   (reference?Number(b.id===reference.id)-Number(a.id===reference.id)||a.dist-b.dist:0)||name(a).localeCompare(name(b),"ja")||a.id.localeCompare(b.id));
 }
 function screenStations(rows,box,pixels,xy,anchor=null,occupied=[]){
  if(!box||!(pixels>0))return [];
  const scale=pixels/box.w, overview=box.w>19, wantLabels=box.w<=11, used=occupied.map(([x,y])=>[x-13,y-27,x+13,y+5]), drawn=[];
  const visible=rows.map((s,i)=>({s,i})).filter(({s})=>{
   const [x,y]=xy(s[3],s[2]);return x>box.x+9/scale&&x<box.x+box.w-9/scale&&y>box.y+9/scale&&y<box.y+box.h-9/scale;
  }).map(o=>{const [x,y]=xy(o.s[3],o.s[2]);return {...o,x:(x-box.x)*scale,y:(y-box.y)*scale,px:x,py:y};});
  const ax=anchor?(anchor[0]-box.x)*scale:pixels/2,ay=anchor?(anchor[1]-box.y)*scale:box.h*scale/2;
  if(overview){
   const byCell=new Map(), step=box.w>180?36:23, weight=o=>o.s[1].split("／").length+(/新幹線/.test(o.s[1])?2:0);
   for(const o of visible){
    if(used.some(r=>o.x>=r[0]-3&&o.x<=r[2]+3&&o.y>=r[1]-3&&o.y<=r[3]+3))continue;
    const key=Math.floor(o.x/step)+":"+Math.floor(o.y/step), prev=byCell.get(key);
    if(!prev||weight(o)>weight(prev))byCell.set(key,o);
   }
   return [...byCell.values()].map(o=>({...o,label:false,overview:true}));
  }
  visible.sort((a,b)=>((a.x-ax)**2+(a.y-ay)**2)-((b.x-ax)**2+(b.y-ay)**2)||a.i-b.i);
  const intersects=(a,b,pad)=>a[0]<b[2]+pad&&a[2]+pad>b[0]&&a[1]<b[3]+pad&&a[3]+pad>b[1];
  for(const o of visible){
   const {x,y,s}=o,icon=[x-10,y-10,x+10,y+10];
   if(used.some(a=>intersects(icon,a,3)))continue;
   const width=Array.from(stationName(s[0])).length*12+6,b=[x+12,y-8,x+12+width,y+8];
   const label=wantLabels&&b[2]<=pixels-5&&!used.some(a=>intersects(b,a,4));
   used.push(icon);if(label)used.push(b);
   drawn.push({...o,label});
   if(drawn.length>=(wantLabels?90:60))break;
  }
  return drawn;
 }
 const api={validStation,stationName,fmt,nearest,order,screenStations};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(typeof window!=="undefined")window.MapNearby=api;
})();
