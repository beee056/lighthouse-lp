"""大学DBの控えリポジトリから、ページ一式(dist)を含むいちばん新しい控えを取り出す。

使い方: python3 portal-build/fetch_dist.py --repo <university-db-backup のフォルダ> --out <展開先>
見つかった dist のパスを最後の行に出す。ページ一式を含む控えがなければ終了コード 4。
"""
import argparse, base64, io, pathlib, re, sys, zipfile


def archives(repo):
    for p in repo.rglob("*"):
        if ".git" in p.parts or not p.is_file():
            continue
        if p.name.endswith(".zip") or p.name.endswith(".zip.b64"):
            rel = p.relative_to(repo).as_posix()
            m = re.search(r"(\d{4}-\d{2}-\d{2})", rel)
            v = re.search(r"v(\d+)", rel)
            yield (m.group(1) if m else "0000-00-00", int(v.group(1)) if v else 0, rel, p)


def open_zip(p):
    data = p.read_bytes()
    if p.name.endswith(".b64"):
        data = base64.b64decode(data)
    return zipfile.ZipFile(io.BytesIO(data))


def dist_prefix(z):
    for n in z.namelist():
        if n.endswith("universities/index.html"):
            pre = n[: -len("universities/index.html")]
            if pre + "universities/campuses.json" in z.namelist() and pre + "admissions-reviewed.json" in z.namelist():
                return pre
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    repo, out = pathlib.Path(a.repo), pathlib.Path(a.out).resolve()
    skipped = []
    for date, ver, rel, p in sorted(archives(repo), reverse=True):
        z = open_zip(p)
        pre = dist_prefix(z)
        if pre is None:
            skipped.append(rel)
            continue
        for n in z.namelist():
            if not n.startswith(pre) or n.endswith("/"):
                continue
            target = (out / n[len(pre):]).resolve()
            if out not in target.parents:
                sys.exit(f"不正なパス: {n}")
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(z.read(n))
        for s in skipped:
            print(f"::warning::{s} にはページ一式(dist)が入っていないので使いませんでした")
        print(f"使う控え: {rel}")
        print(out)
        return
    for s in skipped:
        print(f"::warning::{s} にはページ一式(dist)が入っていません")
    sys.exit(4)


if __name__ == "__main__":
    main()
