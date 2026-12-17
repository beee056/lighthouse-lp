"use strict";
(() => {
 function decode(data){
  const scale=data.tier==="overview"?200:1000,arcs=[],grid=data.tier==="detail"?new Map():null,step=24;
  for(const row of data.arcs){
   let [,x,y]=row,minX=x,minY=y,maxX=x,maxY=y;const c=v=>(v/scale).toString();
   let d="M"+c(x)+" "+c(y);
   for(let i=3;i<row.length;i+=2){
    x+=row[i];y+=row[i+1];d+="L"+c(x)+" "+c(y);
    minX=Math.min(x,minX);maxX=Math.max(x,maxX);minY=Math.min(y,minY);maxY=Math.max(y,maxY);
   }
   const a={kind:row[0],d,x:minX/scale,y:minY/scale,r:maxX/scale,b:maxY/scale};
   arcs.push(a);
   if(grid)for(let i=Math.floor(a.x/step);i<=Math.floor(a.r/step);i++)
    for(let j=Math.floor(a.y/step);j<=Math.floor(a.b/step);j++){
     const k=i+":"+j;if(!grid.has(k))grid.set(k,[]);grid.get(k).push(a);
    }
  }
  const paths=[0,1].map(k=>arcs.filter(a=>a.kind===k).map(a=>a.d).join(""));
  return {arcs,paths,grid,step};
 }
 function region(decoded,box){
  if(!decoded.grid)return decoded.paths;
  const e=box.w*.28,x=box.x-e,y=box.y-e,r=box.x+box.w+e,b=box.y+box.h+e;
  const S=decoded.step,found=new Set();
  for(let i=Math.floor(x/S);i<=Math.floor(r/S);i++)
   for(let j=Math.floor(y/S);j<=Math.floor(b/S);j++)
    for(const a of decoded.grid.get(i+":"+j)||[])if(a.x<=r&&a.r>=x&&a.y<=b&&a.b>=y)found.add(a);
  const paths=[[],[]];for(const a of found)paths[a.kind].push(a.d);
  return paths.map(p=>p.join(""));
 }
 const api={decode,region};
 if(typeof module!=="undefined"&&module.exports)module.exports=api;
 if(typeof window!=="undefined")window.MapRail=api;
})();
