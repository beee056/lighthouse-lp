import re,json,colorsys,sys,pathlib
HERE=pathlib.Path(__file__).parent
KNOWN={k:v for k,v in json.load(open(HERE/'colormap.json')).items() if k!=v}
PAT=re.compile(r'#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b|rgba?\([^)]*\)')
fallback_used=set()
def _rgb(s):
    if s.startswith('#'):
        h=s[1:]; h=''.join(c*2 for c in h) if len(h)==3 else h
        return [int(h[i:i+2],16) for i in (0,2,4)],None
    n=re.findall(r'[\d.]+%?',s)
    if len(n)<3 or any(x.endswith('%') for x in n[:3]): return None,None
    return [int(float(x)) for x in n[:3]],(n[3] if len(n)>3 else None)
def _fallback(tok):
    rgb,alpha=_rgb(tok)
    if rgb is None: return tok
    h,l,s=colorsys.rgb_to_hls(*[x/255 for x in rgb])
    if not (138<=h*360<=225 and s>=0.05): return tok
    r,g,b=[round(x*255) for x in colorsys.hls_to_rgb(272/360,l,min(max(s,0.35),0.75))]
    fallback_used.add(tok)
    if tok.startswith('#'): return '#%02x%02x%02x'%(r,g,b)
    return ('rgba(%d,%d,%d,%s)'%(r,g,b,alpha)) if alpha is not None else 'rgb(%d,%d,%d)'%(r,g,b)
def sub(text):
    def f(m):
        t=m.group(0); k=t.lower()
        if k in KNOWN:
            v=KNOWN[k]
            return v.upper() if t.isupper() and t!=k else v
        return _fallback(t)
    return PAT.sub(f,text)
