export const LIMIT=5;
export const KINDS={application:'出願',exam:'試験',result:'合格発表',payment:'支払い',enrollment:'入学手続'};
export function validatePicks(picks, data) {
  if (!Array.isArray(picks)||picks.length<1||picks.length>LIMIT) throw new Error('1〜5方式を選んでください。');
  const byId=new Map(data.schedules.map(r=>[r.id,r])), seen=new Set();
  return picks.map(p=>{
    const r=p&&typeof p.id==='string'&&byId.get(p.id);
    if(!r || !Array.isArray(p.days) || seen.has(r.id) || !p.days.every(d=>typeof d==='string')) throw new Error('選んだ方式をもう一度確認してください。');
    seen.add(r.id);
    const days=[...new Set(p.days)].sort();
    if(days.length!==p.days.length || days.some(d=>!r.options.includes(d)) || (r.options.length&&!days.length)) throw new Error('受験する日を選んでください。');
    return {id:r.id,days};
  });
}
export function makePlan(picks,data) {
  picks=validatePicks(picks,data);
  const byId=new Map(data.schedules.map(r=>[r.id,r])), groups=new Map(), coverage=[];
  for(const p of picks){
    const r=byId.get(p.id);
    coverage.push({school:r.school,scope:r.scope,route:r.route,guidelines:r.guidelines,missing:r.missing});
    for(const e of r.events){
      if(e.option&&!p.days.includes(e.option))continue;
      const key=JSON.stringify([r.code,e.kind,e.label,e.when,e.source,e.note]);
      if(!groups.has(key))groups.set(key,{id:r.id+'-'+r.events.indexOf(e),school:r.school,code:r.code,kind:e.kind,label:e.label,when:e.when,source:e.source,note:e.note,scopes:[]});
      groups.get(key).scopes.push(r.scope+' '+r.route);
    }
  }
  const events=[...groups.values()].sort((a,b)=>a.when.localeCompare(b.when)||a.kind.localeCompare(b.kind)||a.school.localeCompare(b.school,'ja'));
  const byExamDay=new Map();
  for(const e of events.filter(e=>e.kind==='exam')){
    const d=e.when.slice(0,10);
    if(!byExamDay.has(d))byExamDay.set(d,new Set());
    byExamDay.get(d).add(e.school);
  }
  const overlaps=[...byExamDay].filter(([,v])=>v.size>1).map(([day,schools])=>({day,schools:[...schools]}));
  return {year:data.entryYear,checkedOn:data.checkedOn,picks,events,coverage,overlaps};
}
export function visibleDate(when) {
  const [y,m,d]=when.slice(0,10).split('-').map(Number), week='日月火水木金土'[new Date(Date.UTC(y,m-1,d)).getUTCDay()];
  return `${m}月${d}日（${week}）`+(when.length>10?' '+when.slice(11):'');
}
const utc=d=>d.toISOString().slice(0,19).replace(/[-:]/g,'')+'Z';
function icsTimes(when){
  if(when.length===10){
    const end=new Date(when+'T00:00:00Z');end.setUTCDate(end.getUTCDate()+1);
    return {start:when.replace(/-/g,''),end:end.toISOString().slice(0,10).replace(/-/g,''),allDay:true};
  }
  const time=new Date(when+':00+09:00');
  // A known time is a deadline/start, not an invented duration.
  return {start:utc(time),end:utc(time),allDay:false};
}
const title=e=>e.school+'｜'+e.label;
const notes=e=>[...new Set(e.scopes),e.note,'公式資料：'+e.source].filter(Boolean).join('\n');
const esc=s=>s.replace(/\\/g,'\\\\').replace(/\r\n|[\n\r]/g,'\\n').replace(/;/g,'\\;').replace(/,/g,'\\,');
const enc=new TextEncoder();
function fold(text){
  let out='',width=0;
  for(const c of text){
    const w=enc.encode(c).length;
    if(width+w>75){out+='\r\n ';width=1;}
    out+=c;width+=w;
  }
  return out;
}
export function toIcs(plan){
  const stamp=utc(new Date(plan.createdAt));
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//PnQ//Admissions Calendar//JA','CALSCALE:GREGORIAN',
    ...plan.events.flatMap(e=>{
      const t=icsTimes(e.when), tag=t.allDay?';VALUE=DATE':'';
      return ['BEGIN:VEVENT','UID:'+e.id+'@university-schedule.p-quest.com','DTSTAMP:'+stamp,'DTSTART'+tag+':'+t.start,
        ...(t.allDay?['DTEND'+tag+':'+t.end]:[]),'SUMMARY:'+esc(title(e)),'DESCRIPTION:'+esc(notes(e)),
        'URL:'+e.source,'TRANSP:TRANSPARENT','CLASS:PRIVATE','END:VEVENT'];
    }), 'END:VCALENDAR'].map(fold).join('\r\n')+'\r\n';
}
export function toGoogle(e){
  const t=icsTimes(e.when);
  return 'https://calendar.google.com/calendar/render?'+new URLSearchParams({action:'TEMPLATE',text:title(e),dates:t.start+'/'+t.end,details:notes(e),ctz:'Asia/Tokyo'});
}
export async function calendarRevision(data){
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(data))))].map(x=>x.toString(16).padStart(2,'0')).join('');
}
