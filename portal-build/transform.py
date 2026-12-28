"""Turn the university DB's built pages (dist) into the LIGHTHOUSE pages at lp.p-quest.com/universities."""
import json,re,html,pathlib
import remap

SITE="https://lp.p-quest.com"
GA=('<!-- Google tag (gtag.js) -->\n<script async src="https://www.googletagmanager.com/gtag/js?id=G-HVVFXMQ1XS"></script>\n'
    "<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-HVVFXMQ1XS');</script>\n")
FONTS=('<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
       '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Shippori+Mincho+B1:wght@600;700&family=Zen+Kaku+Gothic+New:wght@400;500;700&display=swap">')
MOBILE_CSS='<link rel="stylesheet" href="/universities/mobile.css?v=20261218b">'
MOBILE_JS='<script src="/universities/mobile.js?v=20261218b" defer></script>'
ICONS='<link rel="icon" href="/universities/icon.svg?v=20261218a" type="image/svg+xml" sizes="any"><link rel="apple-touch-icon" href="/universities/apple-touch-icon.png?v=20261218a">'
OG_IMAGE=SITE+"/universities/og.png?v=20261218a"
OG_ALT="LIGHTHOUSEの灯台マークと「大学を探す」の文字"
BRAND='<a class="global-brand" href="/" aria-label="LIGHTHOUSE トップ"><img src="/assets/card/lighthouse.svg" alt="" width="28" height="28"><span>LIGHTHOUSE</span></a>'
CAL_LI='<li><a href="/universities/calendar.html">受験カレンダー</a></li>'
DEADLINE_LI='<li><a href="/universities/calendar.html#deadlines">今月・来月の締切</a></li>'

OPERATOR='<br>運営：<a href="https://p-quest.com/">株式会社PIVOT&amp;QUEST</a></div></footer>'

class Fail(Exception): pass

def once(text,old,new,what):
    n=text.count(old)
    if n!=1: raise Fail(f"{what}: expected 1 match, found {n}")
    return text.replace(old,new)

def attr(v): return html.escape(v,quote=True)

def url_of(rel):
    p=rel[:-5] if rel.endswith('.html') else rel
    if p=='universities/index': p='universities'
    return SITE+'/'+p

def school_info(text,code,records):
    name=re.search(r'<h1>([^<]*)</h1>',text).group(1)
    meta=re.search(r'<p class="meta">([^<]*)</p>',text).group(1)
    routes=[]
    for r in records.get(code,[]):
        if r["route"] not in routes: routes.append(r["route"])
    return html.unescape(name),html.unescape(meta),routes

def school_desc(name,meta,routes):
    if not routes: return f"{name}（{meta}）のキャンパスの所在地をまとめています。"
    r="、".join(routes[:3])+("など" if len(routes)>3 else "")
    return f"{name}（{meta}）の入試方式（{r}）の公式募集要項と、キャンパスの所在地をまとめています。"

def school_jsonld(code,title,desc,name,meta,point,url,date):
    about={"@type":"CollegeOrUniversity","name":name}
    about["address"]={"@type":"PostalAddress","addressRegion":meta.split("・")[0],"addressCountry":"JP"}
    if point:
        about["address"]["streetAddress"]=point["address"]
        about["geo"]={"@type":"GeoCoordinates","latitude":point["lat"],"longitude":point["lon"]}
    g=[{"@type":"WebPage","name":title,"url":url,"description":desc,"inLanguage":"ja","about":about,"dateModified":date},
       {"@type":"BreadcrumbList","itemListElement":[
           {"@type":"ListItem","position":1,"name":"LIGHTHOUSE","item":SITE+"/"},
           {"@type":"ListItem","position":2,"name":"大学を探す","item":SITE+"/universities"},
           {"@type":"ListItem","position":3,"name":name,"item":url}]}]
    return '<script type="application/ld+json">'+json.dumps({"@context":"https://schema.org","@graph":g},ensure_ascii=False,separators=(',',':'))+'</script>'

def set_head(text,title,desc,url,robots):
    text=re.sub(r'<meta name="robots" content="[^"]*">',f'<meta name="robots" content="{robots}">',text,count=1)
    text=re.sub(r'<title>[^<]*</title>',f'<title>{attr(title)}</title><meta name="description" content="{attr(desc)}"><link rel="canonical" href="{url}">',text,count=1)
    text=re.sub(r'<meta property="og:title" content="[^"]*">',f'<meta property="og:title" content="{attr(title)}">',text,count=1)
    text=re.sub(r'<meta property="og:description" content="[^"]*">',f'<meta property="og:description" content="{attr(desc)}">',text,count=1)
    text=re.sub(r'<meta property="og:url" content="[^"]*">',f'<meta property="og:url" content="{url}">',text,count=1)
    return text

def common(text):
    text=once(text,'<meta charset="utf-8">','<meta charset="utf-8">'+GA,'charset')
    m=re.search(r'<link rel="stylesheet" href="/site-type.css[^"]*">',text)
    if not m: raise Fail('site-type.css link')
    text=text[:m.start()]+FONTS+m.group(0)+MOBILE_CSS+text[m.end():]
    m=re.search(r'<script src="/shortlist.js[^"]*" defer></script>',text)
    if not m: raise Fail('shortlist.js script')
    text=text[:m.end()]+MOBILE_JS+text[m.end():]
    text=re.sub(r'<link rel="icon" href="/favicon.ico" sizes="any"><link rel="icon" href="/favicon.svg" type="image/svg\+xml" sizes="any"><link rel="apple-touch-icon" href="/apple-touch-icon.png">',ICONS,text,count=1)
    text=re.sub(r'<meta property="og:image" content="[^"]*">',f'<meta property="og:image" content="{OG_IMAGE}">',text,count=1)
    text=re.sub(r'<meta property="og:image:alt" content="[^"]*">',f'<meta property="og:image:alt" content="{OG_ALT}">',text,count=1)
    text=once(text,'<div class="global-frame">','<div class="global-frame">'+BRAND,'global-frame')
    text=once(text,CAL_LI,CAL_LI+DEADLINE_LI,'calendar menu item')
    # 運営会社へのリンク (2026-12-28 SEO: p-quest.com への入口を増やす)
    text=once(text,'</div></footer>',OPERATOR,'footer end')
    return text

def move_admissions(text):
    i=text.find('<section class="section admissions-section"')
    if i<0: return text
    j=text.index('</section>',i)+len('</section>')
    sec=text[i:j]; text=text[:i]+text[j:]
    k=text.index('<div class="campus-head">')
    # end of campus-head block: </div></div></div> closing title+head
    e=text.index('</div></div></div>',k)+len('</div></div></div>')
    return text[:e]+sec+text[e:]

def line_block(name):
    from urllib.parse import quote
    return ('<div class="consult-line"><a class="consult-line-btn" data-line-consult href="https://line.me/R/oaMessage/@331bezuy/?'
            +quote(name+"について相談したいです。",safe="")+'" target="_blank" rel="noopener noreferrer">LINEで無料受験相談</a></div>')

def school_page(rel,text,points,records,date):
    code=pathlib.Path(rel).stem
    name,meta,routes=school_info(text,code,records)
    title=f"{name}の入試方式・公式募集要項・キャンパス｜LIGHTHOUSE"
    desc=school_desc(name,meta,routes); url=url_of(rel)
    robots="index,follow" if routes else "noindex,follow"
    text=common(text)
    text=set_head(text,title,desc,url,robots)
    text=once(text,'<!-- /lighthouse-share-meta -->','<!-- /lighthouse-share-meta -->'+school_jsonld(code,title,desc,name,meta,points.get(code),url,date),'share-meta end')
    text=move_admissions(text)
    text=once(text,'</main>',line_block(name)+'</main>','main end')
    return remap.sub(text),{"url":url,"index":bool(routes)}

SPECIAL={
 "universities/index.html":("CollectionPage","大学を探す｜入試方式・公式要項・キャンパス地図｜LIGHTHOUSE","条件や地域から大学を絞り、入試方式・学び・進路を比べられます。","index,follow"),
 "universities/all.html":("CollectionPage","全大学の一覧｜LIGHTHOUSE","大学の入試情報とキャンパスの所在地を確認できます。","index,follow"),
 "universities/calendar.html":("WebPage","受験カレンダー｜出願から入学手続までの日程｜LIGHTHOUSE","受ける方式を選ぶと、出願から入学手続までの日程がひとつにまとまります。","index,follow"),
 "universities/learning.html":("WebPage","学びの図から大学を探す｜LIGHTHOUSE","大学の入試情報とキャンパスの所在地を確認できます。","index,follow"),
 "universities/map.html":("WebPage","地図で大学を探す｜最寄り駅から通える大学｜LIGHTHOUSE","大学や駅、線路を地図で確認し、選んだキャンパスから近い順に比べられます。","index,follow"),
 "universities/match.html":("WebPage","入試と学びの相性を調べる｜LIGHTHOUSE","公式募集要項と学部の方針を照らし合わせ、候補を探せます。","index,follow"),
 "universities/saved.html":("WebPage","保存した大学｜LIGHTHOUSE","保存した大学を一覧で比較できます。","noindex,follow"),
}

CRUMB={"universities/learning.html":"学びの図","universities/map.html":"地図で探す","universities/match.html":"入試・学びの診断"}

def special_jsonld(kind,title,desc,url,crumb=None):
    crumbs=[{"@type":"ListItem","position":1,"name":"LIGHTHOUSE","item":SITE+"/"},
            {"@type":"ListItem","position":2,"name":"大学を探す","item":SITE+"/universities"}]
    if url!=SITE+"/universities": crumbs.append({"@type":"ListItem","position":3,"name":crumb or title.split("｜")[0],"item":url})
    g=[{"@type":kind,"name":title,"url":url,"description":desc,"inLanguage":"ja","isPartOf":{"@type":"WebSite","name":"LIGHTHOUSE","url":SITE+"/"}},
       {"@type":"BreadcrumbList","itemListElement":crumbs}]
    return '<script type="application/ld+json">'+json.dumps({"@context":"https://schema.org","@graph":g},ensure_ascii=False,separators=(',',':'))+'</script>'

def special_page(rel,text):
    kind,title,desc,robots=SPECIAL[rel]; url=url_of(rel)
    text=common(text)
    text=set_head(text,title,desc,url,robots)
    anchor='<!-- /lighthouse-share-meta -->' if '<!-- /lighthouse-share-meta -->' in text else '</head>'
    ld=special_jsonld(kind,title,desc,url,CRUMB.get(rel))
    text=once(text,anchor,anchor+ld if anchor!='</head>' else ld+anchor,'jsonld anchor')
    return remap.sub(text),{"url":url,"index":robots.startswith("index")}
