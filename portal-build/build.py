"""大学DBの書き出し(dist)から lp.p-quest.com/universities を作り直す。

使い方:
  python3 portal-build/build.py --dist <distフォルダ> [--date YYYY-MM-DD] [--check]

- dist は大学DBの静的書き出し(universities/index.html などを含むフォルダ)。
- LIGHTHOUSE 向けの変更(色・書体・ロゴ・計測・検索向けの title/description/構造化データ・
  スマホ用の部品・LINE相談)をすべて機械的にかけ直し、リポジトリへ書き込む。
- --check は書き込まず、変わるファイル数だけ表示する(終了コード 0=変化なし, 3=変化あり)。
- 想定外の形のページがあれば止まり、何も書き込まない。
"""
import argparse, datetime, json, pathlib, re, sys

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent
sys.path.insert(0, str(HERE))
import remap, transform  # noqa: E402

SKIP = {"index.html", "favicon.ico", "favicon.svg", "apple-touch-icon.png"}
TEXT = {".css", ".js", ".mjs", ".html"}
SCHOOL = re.compile(r"^universities/F\d+\.html$")
MIN_SCHOOLS = 700


def load_edits():
    return json.loads((HERE / "edits.json").read_text(encoding="utf-8"))


def apply_edits(text, edits, rel):
    cur = 0
    for e in edits:
        rest = text[cur:]
        if rest.count(e["find"]) != 1:
            raise transform.Fail(f"{rel}: LIGHTHOUSE向けの変更をかける場所が見つかりません: {e['find'][:60]!r}")
        i = cur + rest.index(e["find"])
        text = text[:i] + e["replace"] + text[i + len(e["find"]):]
        cur = i + len(e["replace"])
    return text


def old_date(path):
    if not path.exists():
        return None
    m = re.search(r'"dateModified":"(\d{4}-\d{2}-\d{2})"', path.read_text(encoding="utf-8"))
    return m.group(1) if m else None


def build(dist, today):
    dist = pathlib.Path(dist)
    files = sorted(p.relative_to(dist).as_posix() for p in dist.rglob("*") if p.is_file())
    files = [f for f in files if f not in SKIP]
    schools = [f for f in files if SCHOOL.match(f)]
    for need in ("universities/index.html", "universities/campuses.json", "admissions-reviewed.json"):
        if need not in files:
            raise transform.Fail(f"dist に {need} がありません")
    if len(schools) < MIN_SCHOOLS:
        raise transform.Fail(f"大学ページが {len(schools)} 枚しかありません(最低 {MIN_SCHOOLS})")

    points = {}
    for p in json.loads((dist / "universities/campuses.json").read_text(encoding="utf-8"))["points"]:
        points.setdefault(p["school"], p)
    records = {}
    for r in json.loads((dist / "admissions-reviewed.json").read_text(encoding="utf-8"))["records"]:
        records.setdefault(r["schoolCode"], []).append(r)
    edits = load_edits()

    out, pages = {}, {}
    for rel in files:
        src = dist / rel
        if SCHOOL.match(rel):
            text = src.read_text(encoding="utf-8")
            keep = old_date(ROOT / rel) or today
            body, info = transform.school_page(rel, text, points, records, keep)
            if keep != today and (ROOT / rel).read_text(encoding="utf-8") != body:
                body, info = transform.school_page(rel, text, points, records, today)
            out[rel] = body.encode("utf-8")
            pages[rel] = info
        elif rel in transform.SPECIAL:
            body, info = transform.special_page(rel, src.read_text(encoding="utf-8"))
            out[rel] = apply_edits(body, edits.get(rel, []), rel).encode("utf-8")
            pages[rel] = info
        elif pathlib.PurePosixPath(rel).suffix in TEXT:
            body = remap.sub(src.read_text(encoding="utf-8"))
            out[rel] = apply_edits(body, edits.get(rel, []), rel).encode("utf-8")
        else:
            out[rel] = src.read_bytes()
    missing = set(edits) - set(out)
    if missing:
        raise transform.Fail("dist に見当たらないファイル: " + ", ".join(sorted(missing)))
    return out, pages


def sitemap(pages, changed, today):
    path = ROOT / "sitemap.xml"
    text = path.read_text(encoding="utf-8")
    old = dict(re.findall(r"<loc>https://lp\.p-quest\.com/universities/(F\d+)</loc><lastmod>([^<]+)</lastmod>", text))
    lines = [l for l in text.splitlines() if "/universities/F" not in l]
    end = lines.index("</urlset>")
    school = []
    for rel in sorted(pages):
        if not SCHOOL.match(rel) or not pages[rel]["index"]:
            continue
        code = rel[len("universities/"):-5]
        last = today if (rel in changed or code not in old) else old[code]
        school.append(f"  <url><loc>https://lp.p-quest.com/universities/{code}</loc><lastmod>{last}</lastmod>"
                      "<changefreq>monthly</changefreq><priority>0.5</priority></url>")
    new = "\n".join(lines[:end] + school + lines[end:])
    if text.endswith("\n"):
        new += "\n"
    return new


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dist", required=True)
    ap.add_argument("--date", default=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=9))).strftime("%Y-%m-%d"))
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    try:
        out, pages = build(a.dist, a.date)
    except transform.Fail as e:
        print(f"止めました(何も書き込んでいません): {e}", file=sys.stderr)
        sys.exit(2)

    managed = set((HERE / "managed.txt").read_text(encoding="utf-8").split())
    changed = [rel for rel, data in out.items() if not (ROOT / rel).exists() or (ROOT / rel).read_bytes() != data]
    removed = sorted(rel for rel in managed - set(out) if (ROOT / rel).exists())
    new_sitemap = sitemap(pages, set(changed), a.date)
    sitemap_changed = new_sitemap != (ROOT / "sitemap.xml").read_text(encoding="utf-8")
    added_schools = sorted(r for r in changed if SCHOOL.match(r) and not (ROOT / r).exists())
    summary = {"changed": len(changed), "removed": len(removed), "sitemap": sitemap_changed,
               "schools": sum(1 for r in pages if SCHOOL.match(r)),
               "indexed": sum(1 for r, i in pages.items() if SCHOOL.match(r) and i["index"]),
               "new_schools": len(added_schools), "removed_schools": sum(1 for r in removed if SCHOOL.match(r))}
    print(json.dumps(summary, ensure_ascii=False))
    before = sum(1 for r in managed if SCHOOL.match(r))
    if summary["removed_schools"] > max(5, before * 0.05):
        print(f"止めました(何も書き込んでいません): 大学ページが {summary['removed_schools']} 枚消える内容です。控えを確かめてください。", file=sys.stderr)
        sys.exit(2)
    for rel in changed[:40]:
        print("  変更:", rel)
    for rel in removed[:40]:
        print("  削除:", rel)
    if a.check:
        sys.exit(3 if (changed or removed or sitemap_changed) else 0)

    for rel in changed:
        p = ROOT / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(out[rel])
    for rel in removed:
        (ROOT / rel).unlink()
    if sitemap_changed:
        (ROOT / "sitemap.xml").write_text(new_sitemap, encoding="utf-8")
    (HERE / "managed.txt").write_text("\n".join(sorted(out)) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
