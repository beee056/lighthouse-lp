'use strict';
(function(root){
 const feed='/university-index.json';
 const text=(v,max)=>typeof v==='string'?v.trim().slice(0,max):'';
 function entries(data){
  if(!Array.isArray(data)||!data.length||data.length>50000)throw Error('University directory is not a nonempty list');
  const rows=[],seen=new Set();
  for(const r of data){
   if(!r||typeof r!=='object')continue;
   const u=text(r.university,120),f=text(r.faculty,180).replace(/^\d{3}\s+/,''),c=text(r.category,80),p=text(r.prefecture,40);
   if(!u||!f||!c)continue;
   const key=[u,f,c,p].join('|');if(seen.has(key))continue;seen.add(key);
   rows.push({university:u,faculty:f,category:c,prefecture:p});
  }
  if(rows.length<Math.ceil(data.length*0.6))throw Error('University directory schema changed');
  return rows;
 }
 const norm=s=>s.normalize('NFKC').toLowerCase().replace(/\s/g,'');
 function lesson(r){
  const u=norm(r.university),f=norm(r.faculty),c=norm(r.category);
  if(c!=='総合型選抜')return '';
  if(u==='慶應義塾大学'&&/総合政策|環境情報/.test(f)&&/ao/.test(f))return 'capstone';
  if(u==='国際基督教大学'&&/教養/.test(f)&&/英語外部試験利用|理数探究利用|ib認定校対象|ibdp利用/.test(f))return 'icu';
  if(u==='早稲田大学'&&/社会科学/.test(f)&&/全国自己推薦/.test(f))return 'waseda';
  return '';
 }
 function match(rows,q){
  const aliases=new Map([['icu','国際基督教'],['sfc','慶應義塾'],['慶応','慶應']]);
  const terms=q.normalize('NFKC').trim().toLowerCase().split(/\s+/).filter(Boolean).map(k=>aliases.get(k)||k);
  if(!terms.length)return {rows:[],total:0};
  const found=rows.filter(r=>{const field=norm(r.university+' '+r.faculty);return terms.every(k=>field.includes(k));});
  return {rows:found.slice(0,16),total:found.length};
 }
 function schoolCount(rows){return new Set(rows.map(r=>r.university)).size;}
 function snapshot(data){
  if(!data||data.schema!==1||typeof data.asOf!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(data.asOf))throw Error('University directory version metadata is invalid');
  const day=new Date(data.asOf+'T00:00:00Z');
  if(!Number.isFinite(day.getTime())||day.toISOString().slice(0,10)!==data.asOf)throw Error('University directory date is invalid');
  return {schema:1,asOf:data.asOf,rows:entries(data.rows)};
 }
 async function load(fetcher=fetch){
  const ac=new AbortController();const timer=setTimeout(()=>ac.abort(),9000);
  try{
   const r=await fetcher(feed,{method:'GET',mode:'same-origin',redirect:'error',credentials:'same-origin',referrerPolicy:'no-referrer',cache:'no-cache',signal:ac.signal});
   if(!r.ok)throw Error('University directory unavailable');
   return snapshot(await r.json());
  }finally{clearTimeout(timer);}
 }
 const api={load,entries,match,lesson,schoolCount,snapshot};
 if(typeof module!=='undefined'&&module.exports)module.exports=api;
 else root.lhCatalog=api;
})(typeof window==='undefined'?null:window);
