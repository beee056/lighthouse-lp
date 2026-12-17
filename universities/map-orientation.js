"use strict";
((root)=>{
 const extent=ring=>{
  let x=Infinity,y=Infinity,r=-Infinity,b=-Infinity;
  for(const [u,v] of ring){x=Math.min(x,u);y=Math.min(y,v);r=Math.max(r,u);b=Math.max(b,v);}
  return {x,y,r,b};
 };
 const intersects=(a,b)=>a.x<=b.r&&a.r>=b.x&&a.y<=b.b&&a.b>=b.y;
 const contains=(a,x,y)=>x>=a.x&&x<=a.r&&y>=a.y&&y<=a.b;
 function inRing(r,x,y){
  let inside=false;
  for(let i=0,j=r.length-1;i<r.length;j=i++){
   const [xi,yi]=r[i],[xj,yj]=r[j];
   if((yi>y)!==(yj>y) && x<(xj-xi)*(y-yi)/(yj-yi)+xi)inside=!inside;
  }
  return inside;
 }
 const inPoly=(p,x,y)=>contains(p.bounds,x,y)&&inRing(p.rings[0],x,y)&&!p.rings.slice(1).some(r=>inRing(r,x,y));
 function signedArea(ring){
  let z=0;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++)z+=ring[j][0]*ring[i][1]-ring[i][0]*ring[j][1];
  return z/2;
 }
 function anchor(p){
  const {x,y,r,b}=p.bounds, mx=(x+r)/2,my=(y+b)/2;
  // Choose the middle of an interior segment rather than a bounding-box center in the sea.
  for(const yy of [my,y+(b-y)*.36,y+(b-y)*.64,y+(b-y)*.2,y+(b-y)*.8]){
   const cuts=[];
   for(const ring of p.rings)for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,u]=ring[i],[c,v]=ring[j];if((u>yy)!==(v>yy))cuts.push(a+(c-a)*(yy-u)/(v-u));
   }
   cuts.sort((a,b)=>a-b);
   let best=-1,pos=mx;
   for(let i=0;i+1<cuts.length;i+=2)if(cuts[i+1]-cuts[i]>best){best=cuts[i+1]-cuts[i];pos=(cuts[i]+cuts[i+1])/2;}
   if(best>0&&inPoly(p,pos,yy))return [pos,yy];
  }
  return p.rings[0][0];
 }
 const path=rings=>rings.map(r=>"M"+r.map(([x,y])=>x.toFixed(3)+","+y.toFixed(3)).join("L")+"Z").join(" ");
 function area(name,pref,id,rings){
  const polys=rings.filter(p=>p[0]?.length>=4).map(p=>({rings:p,bounds:extent(p[0]),size:Math.abs(signedArea(p[0]))}));
  polys.sort((a,b)=>b.size-a.size);
  if(!polys.length)return null;
  return {name,pref,id,polys,size:polys.reduce((v,p)=>v+p.size,0),anchor:anchor(polys[0])};
 }
 const unpack=s=>{
  if(typeof s!=="string")return s;
  const bytes=atob(s),out=[];
  for(let i=0;i<bytes.length;){
   let v=0,shift=0,b;do{b=bytes.charCodeAt(i++);v|=(b&127)<<shift;shift+=7;}while(b&128&&i<bytes.length);
   out.push((v>>>1)^-(v&1));
  }
  return out;
 };
 function decode(rows,xy){
  return rows.map(([id,pref,name,ward,ps])=>area(name+ward,pref,id,ps.map(p=>p.map(r=>{
   let x=0,y=0;const ring=[],nums=unpack(r);
   for(let k=0;k<nums.length;k+=2){x+=nums[k];y+=nums[k+1];ring.push(xy(x/100000,y/100000));}
   return ring;
  })))).filter(Boolean);
 }
 const opened=(a,x,y)=>a.polys.some(p=>inPoly(p,x,y));
 function containing(areas,x,y){return areas.find(a=>opened(a,x,y))??null;}
 const flatPaths=a=>a.polys.map(p=>path(p.rings)).join(" ");
 function labels(areas,b,svgWidth,{minArea=0,n=24,avoid=[],minSize=58}={}){
  const px=svgWidth/(b.r-b.x), h=(b.b-b.y)*px;
  if(!Number.isFinite(px)||px<=0)return [];
  const taken=[...avoid],out=[];
  const overlap=(k,j)=>k.l<j.r&&k.r>j.l&&k.t<j.b&&k.b>j.t;
  for(const a of [...areas].sort((x,y)=>y.size-x.size)){
   if(a.size*px*px<minArea)continue;
   const [u,v]=a.anchor;const x=(u-b.x)*px,y=(v-b.y)*px;
   const w=Math.max(minSize,a.name.length*15+12);
   const r={l:x-w/2,r:x+w/2,t:y-10,b:y+10};
   if(r.l<5||r.r>svgWidth-5||r.t<5||r.b>h-5||taken.some(t=>overlap(t,r)))continue;
   taken.push(r);out.push(a);if(out.length>=n)break;
  }
  return out;
 }
 function scale(kmPerPx){
  if(!(kmPerPx>0))return null;
  const target=kmPerPx*90,order=10**Math.floor(Math.log10(target)),m=target/order;
  const km=order*(m>=5?5:m>=2?2:1);
  return {px:km/kmPerPx,label:km>=1?Number(km.toPrecision(3))+" km":Math.round(km*1000)+" m"};
 }
 const api={extent,intersects,contains,inRing,inPoly,area,path,decode,containing,flatPaths,labels,scale};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 else root.MapOrientation=api;
})(typeof globalThis==="object"?globalThis:this);
