"use strict";
((root)=>{
 const WORLD=40*360, X0=40*(-180-135), Y0=-WORLD/2, MIN=.35, MAX=2400;
 const SERVER="https://cyberjapandata.gsi.go.jp";
 const bound=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 function zoomAt(b,f,x=b.x+b.w/2,y=b.y+b.h/2) {
   const w=bound(b.w*f,MIN,MAX), k=w/b.w;
   return {x:x-(x-b.x)*k,y:y-(y-b.y)*k,w,h:b.h*k};
 }
 function wheelFactor(y, mode, viewport) {
   const pixels=y*(mode===1?18:mode===2?Math.max(180,viewport):1);
   return Math.exp(bound(pixels,-240,240)*.0022);
 }
 function coverage(mode,b,pixels,dpr=1) {
   if(!["street","photo"].includes(mode)||!(b.w>0&&b.h>0&&pixels>0))return {tiles:[]};
   // Use the logical map scale, not device zoom, for the provider's symbol sizes. One higher level
   // at modestly cropped viewports is fine, but never let high-DPI enlarge the request grid.
   const z=bound(Math.round(Math.log2(WORLD*pixels/b.w/256)),2,18);
   const family=mode==="street"?"std":z<=8?"modis":z<=13?"lndst":"seamlessphoto";
   const ext=family==="seamlessphoto"?"jpg":"png", count=2**z, step=WORLD/count;
   const fromX=Math.max(0,Math.floor((b.x-X0)/step)), toX=Math.min(count-1,Math.ceil((b.x+b.w-X0)/step)-1);
   const fromY=Math.max(0,Math.floor((b.y-Y0)/step)), toY=Math.min(count-1,Math.ceil((b.y+b.h-Y0)/step)-1);
   const tiles=[];
   for(let j=fromY;j<=toY;j++)for(let i=fromX;i<=toX;i++){
    tiles.push({id:[family,z,i,j].join("/"),x:X0+i*step,y:Y0+j*step,size:step,z,i,j,url:SERVER+"/xyz/"+[family,z,i,j].join("/")+"."+ext});
   }
   // Edges outside Mercator simply have no tiles. Cap total DOM and network work.
   if(tiles.length>72)return {family,z,tiles:[]};
   return {family,z,tiles};
 }
 const api={zoomAt,wheelFactor,coverage,MIN,MAX};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 else root.MapBasemap=api;
})(typeof globalThis==="object"?globalThis:this);
