// 今月・来月の締切：日程を確認済みの方式（calendar-data.json）から
const host=document.getElementById('deadlines');
const el=(n,t,c)=>{const e=document.createElement(n);if(t!==undefined)e.textContent=t;if(c)e.className=c;return e};
const wd='日月火水木金土';
const fmt=d=>(d.getMonth()+1)+'月'+d.getDate()+'日（'+wd[d.getDay()]+'）';
const day=s=>{const [y,m,d]=s.slice(0,10).split('-').map(Number);return new Date(y,m-1,d)};
if(host){
  fetch('/universities/calendar-data.json').then(r=>{if(!r.ok)throw Error();return r.json()}).then(data=>{
    const now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate()),end=new Date(now.getFullYear(),now.getMonth()+2,0);
    const seen=new Set(),all=[];
    for(const s of data.schedules)for(const e of s.events){
      if(!/締切|期限/.test(e.label))continue;
      const key=e.when.slice(0,10)+s.id+e.label;if(seen.has(key))continue;seen.add(key);
      const d=day(e.when);if(d<today)continue;
      all.push({d,when:e.when,s,e});
    }
    all.sort((a,b)=>a.d-b.d||a.s.school.localeCompare(b.s.school,'ja'));
    let list=all.filter(x=>x.d<=end),note='';
    if(!list.length){list=all.slice(0,5);note=list.length?'今月・来月の締切はありません。この先の締切を表示しています。':'';}
    const schools=new Set(data.schedules.map(s=>s.school)).size;
    host.append(el('h2','今月・来月の締切'),el('p','日程を確認済みの'+schools+'大学の方式から表示しています。出願前は大学の公式要項をご確認ください。','cal-muted'));
    if(note)host.append(el('p',note,'cal-muted'));
    if(!list.length){host.append(el('p','表示できる締切はありません。','cal-muted'));return}
    const months=new Map();
    for(const x of list){const k=x.d.getFullYear()+'-'+x.d.getMonth();if(!months.has(k))months.set(k,[]);months.get(k).push(x);}
    let first=true;
    for(const items of months.values()){
      const box=el('details','','dl-month');if((first&&(items.length<=8||!matchMedia('(max-width:700px)').matches))||location.hash==='#deadlines')box.open=true;first=false;
      const sum=el('summary',(items[0].d.getMonth()+1)+'月');sum.append(el('small',items.length+'件'));box.append(sum);
      const ul=el('ul','','dl-list');let last='';
      for(const x of items){
        const date=fmt(x.d);
        const li=el('li','','dl-item');
        li.append(el('span',date===last?'':date,'dl-date'));last=date;
        const body=el('div','','dl-body');
        body.append(el('strong',x.s.school+' '+x.s.route),el('span',x.s.scope+'｜'+x.e.label+(x.when.length>10?' '+x.when.slice(11,16)+'まで':''),'dl-meta'));
        const links=el('div','','dl-links');
        const add=el('a','カレンダーに追加');add.href='/universities/calendar.html?route='+encodeURIComponent(x.s.id);
        links.append(add);
        if(/^https:\/\//.test(x.e.source||'')){const src=el('a','公式要項');src.href=x.e.source;src.target='_blank';src.rel='noopener noreferrer';links.append(src)}
        body.append(links);li.append(body);ul.append(li);
      }
      box.append(ul);host.append(box);
    }
  }).catch(()=>{host.append(el('p','締切を読み込めませんでした。','cal-muted'))});
}
