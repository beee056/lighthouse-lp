"""見出しや短いラベルに、文節の切れ目の <wbr> を入れる (2026-12-27 スマホ表示の直し).

iPhone の Safari は word-break:auto-phrase を使えないため、見出しが語の途中で
折れていた。ここで文節の切れ目に <wbr> を入れ、CSS で word-break:keep-all を
かけると、Safari でも Chrome でも文節の切れ目だけで折り返す。

文節の判定は BudouX (Google, Apache License 2.0) の日本語モデル
budoux-ja.json をそのまま使い、計算式も BudouX と同じ (結果を本家と照合済み)。
外部ライブラリは不要。

使い方:
  from phrase_wrap import wrap_html
  html = wrap_html(html)              # 既定の対象 (見出し・ラベル類)
  python3 phrase_wrap.py file.html …  # ファイルを書き換える
すでに <wbr> を含む要素は手で調整済みとみなして触らない (何度かけても同じ結果)。
対象要素の中の日本語の文字のかたまりは <span class="pw"> で包む。CSS はこの span に
keep-all をかける (要素全体にかけると、JavaScript で後から入る切れ目のない文まで
句読点の前で折れてしまうため)。span 1つにまとめるので flex の項目も分かれない。
"""
import json
import os
import re
import sys

_MODEL = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),
                                     "budoux-ja.json"), encoding="utf-8"))
_BASE = -sum(sum(v.values()) for v in _MODEL.values()) * 0.5


def _g(k, key):
    return _MODEL[k].get(key, 0) if key else 0


def parse(s):
    """文を文節のリストに分ける (BudouX と同じ結果)."""
    if not s:
        return []
    n = len(s)

    def ch(j):
        return s[j] if 0 <= j < n else ""

    def sl(a, b):
        return s[a:b] if a >= 0 and b <= n else ""

    out = [s[0]]
    for i in range(1, n):
        sc = _BASE
        sc += (_g("UW1", ch(i - 3)) + _g("UW2", ch(i - 2)) + _g("UW3", ch(i - 1))
               + _g("UW4", ch(i)) + _g("UW5", ch(i + 1)) + _g("UW6", ch(i + 2)))
        sc += _g("BW1", sl(i - 2, i)) + _g("BW2", sl(i - 1, i + 1)) + _g("BW3", sl(i, i + 2))
        sc += (_g("TW1", sl(i - 3, i)) + _g("TW2", sl(i - 2, i + 1))
               + _g("TW3", sl(i - 1, i + 2)) + _g("TW4", sl(i, i + 3)))
        if sc > 0:
            out.append("")
        out[-1] += s[i]
    return out


_CJK = re.compile(r"[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff\uff66-\uff9f]")
_ALNUM = re.compile(r"[0-9A-Za-z０-９Ａ-Ｚａ-ｚ]")
# 行頭に来てはいけない文字の前には切れ目を入れない
_NO_START = set("、。，．・：；？！ー‐-〜～」』）】〕〉》”’ゝゞぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ%％,.)]}")
_CLOSE = set("」』）】〕〉》”’)")
_NO_END = set("「『（【〔〈《“‘([{")


_ENT = re.compile(r"&[#\w]+;")


def _boundaries(s):
    """文字列 s の中で <wbr> を入れてよい位置 (文字の前) の集合."""
    res = set()
    for m in re.finditer(r"\S+", s):
        seg = m.group(0)
        if not _CJK.search(seg):
            continue
        pos = m.start()
        ph = parse(seg)
        # 末尾の1文字だけの文節 (「…作りたい|子」「…併用も|可」) は前とつなげ、
        # 最後の行に1文字だけ残らないようにする
        while len(ph) > 1 and len(ph[-1].rstrip("。、！？」』）.!?)")) <= 1:
            ph[-2:] = [ph[-2] + ph[-1]]
        for k in range(1, len(ph)):
            pos += len(ph[k - 1])
            a, b = s[pos - 1], s[pos]
            if (b in _NO_START or a in _NO_END
                    or (_ALNUM.match(a) and _ALNUM.match(b))):
                continue
            res.add(pos)
    return res


def _wrap_tokens(texts):
    """要素内の文字トークン (タグで区切られた断片) の並びに、要素全体の文脈で <wbr> を入れる."""
    # エンティティは1文字として数える
    plain, maps = [], []
    for t in texts:
        units = []
        i = 0
        while i < len(t):
            m = _ENT.match(t, i)
            if m:
                units.append(m.group(0)); i = m.end()
            else:
                units.append(t[i]); i += 1
        maps.append(units)
        plain.append("".join(u if len(u) == 1 else "\uFFFC" for u in units))
    whole = "".join(plain)
    bnd = _boundaries(whole)
    out, off = [], 0
    for units in maps:
        # 文節の区切り (この断片の中での位置)。端も区切りとみなす
        cuts = [0] + [j for j in range(1, len(units)) if (off + j) in bnd] + [len(units)]
        pieces = []
        for a, b in zip(cuts, cuts[1:]):
            ph = "".join(units[a:b])
            core = [u for u in units[a:b - 1]]
            # 文節の途中に閉じかっこがあると、ブラウザはそのあとで折ってしまう
            # (「学び方」|を知る)。そういう文節はまとめて折らないようにする
            if b - a <= 16 and any(c in _CLOSE for c in core) and ph.strip():
                lead = ph[:len(ph) - len(ph.lstrip())]
                trail = ph[len(ph.rstrip()):]
                ph = lead + '<span class="pw-n">' + ph.strip() + "</span>" + trail
            pieces.append(ph)
        out.append("<wbr>".join(pieces))
        off += len(units)
    return out


def wrap_text(text):
    """プレーンテキスト (エンティティを含みうる) に <wbr> を入れる."""
    return _wrap_tokens([text])[0]


DEFAULT_TAGS = {"h1", "h2", "h3", "h4", "h5", "h6", "dt", "th", "summary",
                "figcaption", "button", "label", "legend", "caption"}
_SKIP = {"script", "style", "svg", "code", "pre", "textarea", "title", "noscript"}
_RAW = re.compile(r"<(script|style|textarea|pre|svg)\b.*?</\1\s*>", re.S | re.I)
_TOKEN = re.compile(r"(<!--.*?-->|<[^>]+>)", re.S)
_TAG = re.compile(r"<\s*(/?)\s*([a-zA-Z][\w-]*)([^>]*)>", re.S)
_CLASS = re.compile(r"""class\s*=\s*(?:"([^"]*)"|'([^']*)')""")


def _is_target(name, attrs, tags, classes):
    if name in tags:
        return True
    if classes:
        m = _CLASS.search(attrs)
        if m:
            cl = (m.group(1) or m.group(2) or "").split()
            return any(c in classes for c in cl)
    return False


def wrap_html(html, tags=DEFAULT_TAGS, classes=()):
    """対象要素の中の文字だけに <wbr> を入れて返す. 対象外の部分は1文字も変えない."""
    classes = set(classes)
    raws = []

    def _keep(m):
        raws.append(m.group(0))
        return "\x00%d\x00" % (len(raws) - 1)
    html = _RAW.sub(_keep, html)
    toks = _TOKEN.split(html)
    # 1回目: 対象要素の範囲を見つける
    i = 0
    n = len(toks)
    skip_until = None
    while i < n:
        t = toks[i]
        if i % 2 == 1:  # タグ
            m = _TAG.match(t)
            if m and skip_until is None:
                close, name, attrs = m.group(1), m.group(2).lower(), m.group(3)
                if not close and name in _SKIP and not attrs.rstrip().endswith("/"):
                    skip_until = name
                elif not close and _is_target(name, attrs, tags, classes) \
                        and not attrs.rstrip().endswith("/"):
                    # 範囲の終わりを探す
                    depth, j, skip2 = 1, i + 1, None
                    while j < n and depth:
                        if j % 2 == 1:
                            mm = _TAG.match(toks[j])
                            if mm:
                                c2, nm2, at2 = mm.group(1), mm.group(2).lower(), mm.group(3)
                                if nm2 == name and not at2.rstrip().endswith("/"):
                                    depth += -1 if c2 else 1
                        j += 1
                    end = j - 1  # 閉じタグの位置
                    inner = toks[i + 1:end]
                    if not any(_TAG.match(x) and (_TAG.match(x).group(2).lower() == "wbr"
                                                  or 'class="pw' in x)
                               for x in inner[1::2]):
                        sk = None
                        idx = []
                        for k in range(i + 1, end):
                            if k % 2 == 1:
                                mm = _TAG.match(toks[k])
                                if mm:
                                    nm = mm.group(2).lower()
                                    if sk is None and not mm.group(1) and nm in _SKIP:
                                        sk = nm
                                    elif sk == nm and mm.group(1):
                                        sk = None
                                    elif nm == "br" and sk is None:
                                        idx.append(None)
                            elif sk is None:
                                idx.append(k)
                        # <br> で文脈を区切る
                        group = []
                        for k in idx + [None]:
                            if k is None:
                                if group:
                                    for kk, val in zip(group, _wrap_tokens([toks[x] for x in group])):
                                        if val != toks[kk] or _CJK.search(toks[kk]):
                                            # <wbr> は要素なので、flex の中ではそこで項目が分かれてしまう。
                                            # 1つの文字のかたまりを span で包み、項目の数を元のままにする
                                            val = '<span class="pw">' + val + "</span>"
                                        toks[kk] = val
                                group = []
                            else:
                                group.append(k)
                    i = end
            elif m and skip_until and m.group(1) and m.group(2).lower() == skip_until:
                skip_until = None
        i += 1
    out = "".join(toks)
    return re.sub(r"\x00(\d+)\x00", lambda m: raws[int(m.group(1))], out)


if __name__ == "__main__":
    extra = []
    files = []
    for a in sys.argv[1:]:
        if a.startswith("--class="):
            extra += a[len("--class="):].split(",")
        else:
            files.append(a)
    for f in files:
        s = open(f, encoding="utf-8").read()
        t = wrap_html(s, classes=extra)
        if t != s:
            open(f, "w", encoding="utf-8").write(t)
            print("updated", f)


# 数字と単位 (「12|年」「34,100|円」) が行をまたいで分かれないようにする
_NUM_UNIT = re.compile(
    r"(?<![0-9A-Za-z])(\d[\d,，.]*(?:[〜～~\-－]\d[\d,，.]*)?"
    r"(?:ヶ月|か月|カ月|時間|年度|年生|周年|講座|教科|科目|万円|億円|"
    r"[円名年月日校回分秒人件点%％万億歳位割倍冊期週コマ台本枚社])(?:[／/](?:回|月|年|人|時間|日|週))?)")


def bind_numbers(html, skip_classes=(), classes=(), tags=("p",)):
    """<p> (と classes の要素) の中の「数字+単位」を <span class="pw-n"> (white-space:nowrap) で包む.

    flex の箱の中に span を足すと並びが崩れるので、対象は段落 (<p>) と、
    呼び出し側が段落とわかっている class の要素の中だけにする。skip_classes の p は外す。"""
    raws = []

    def _keep(m):
        raws.append(m.group(0))
        return "\x00%d\x00" % (len(raws) - 1)
    b = html.find("<body")
    if b < 0:
        return html
    head, body = html[:b], html[b:]
    body = _RAW.sub(_keep, body)
    toks = _TOKEN.split(body)
    stack = []  # (タグ名, 入れ子の深さ, 対象か)
    for k in range(len(toks)):
        t = toks[k]
        if k % 2 == 1:
            m = _TAG.match(t)
            if not m or m.group(3).rstrip().endswith("/"):
                continue
            nm = m.group(2).lower()
            if m.group(1):
                if stack and stack[-1][0] == nm:
                    if stack[-1][1] > 1:
                        stack[-1][1] -= 1
                    else:
                        stack.pop()
                continue
            if stack and stack[-1][0] == nm:
                stack[-1][1] += 1
                continue
            cm = _CLASS.search(m.group(3))
            cl = (cm.group(1) or cm.group(2) or "").split() if cm else []
            if nm in tags and not any(c in skip_classes for c in cl):
                stack.append([nm, 1, True])
            elif cl and any(c in classes for c in cl):
                stack.append([nm, 1, True])
            elif nm in tags:
                stack.append([nm, 1, False])
            continue
        if not t or not stack or not stack[-1][2]:
            continue
        if k > 0 and toks[k - 1] == '<span class="pw-n">':
            continue  # すでに包んである (2回目以降)
        parts = re.split(r"(\x00\d+\x00|&[#\w]+;)", t)
        for i in range(0, len(parts), 2):
            parts[i] = _NUM_UNIT.sub(r'<span class="pw-n">\1</span>', parts[i])
        toks[k] = "".join(parts)
    out = "".join(toks)
    return head + re.sub(r"\x00(\d+)\x00", lambda m: raws[int(m.group(1))], out)
